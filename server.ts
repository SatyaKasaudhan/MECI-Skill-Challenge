import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import JSZip from 'jszip';
import {
  db,
  initializeDatabase,
  istNow,
  istDateOnly,
  sanitizeSpreadsheetCell,
  sha256,
  randomToken,
  hashPasswordScrypt,
  verifyPasswordScrypt,
  maskStudentName,
  calculatePerformanceCategory,
  logActivity,
  getAllSettings,
  getPublicSettings,
  recomputeEventRanks,
  issueCertificateRecord,
  generateNextStudentId,
  seedDemoData,
  clearDemoData,
  DEMO_EVENT_IDS,
} from './server/db.ts';
import { getGasProjectFiles, buildQuestionBankCsv } from './server/gasTemplates.ts';
import { parseQuestionsCsv } from './server/csvQuestionParser.ts';

initializeDatabase();

// Also materialize the complete MECI-Skill-Challenge/ Google Apps Script project folder in workspace on boot
function writeGasProjectToWorkspace() {
  try {
    const outDir = path.resolve(process.cwd(), 'MECI-Skill-Challenge');
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }
    const files = getGasProjectFiles();
    for (const [filename, content] of Object.entries(files)) {
      const target = path.resolve(outDir, filename);
      if (!target.startsWith(outDir + path.sep)) continue;
      if (!fs.existsSync(target) || filename.endsWith('.gs') || filename.endsWith('.html') || filename.endsWith('.md')) {
        fs.writeFileSync(target, content, 'utf8');
      }
    }
  } catch (err) {
    console.error('Failed to materialize MECI-Skill-Challenge folder:', err);
  }
}
writeGasProjectToWorkspace();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// Baseline HTTP security headers (iframe-compatible)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Simple sliding-window in-memory rate limiter with periodic pruning
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets.entries()) {
    if (now > b.resetAt) rateBuckets.delete(k);
  }
}, 5 * 60_000).unref();

function rateLimit(keyPrefix: string, maxReq: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxReq) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    bucket.count += 1;
    return next();
  };
}

function isAllowedHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedImageAsset(rawVal: string): boolean {
  const val = rawVal.trim();
  if (!val) return true;
  if (val.startsWith('/assets/') && !val.includes('..')) return true;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
}

// Strict SSRF-safe optional Google Apps Script CRUD webhook bridge
function isAllowedGasWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'script.google.com' || host === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

function getGasWebhookConfig(overrideUrl?: string, overrideSecret?: string) {
  const urlRow = db
    .prepare("SELECT setting_value FROM settings WHERE setting_key = 'gasWebhookUrl'")
    .get() as { setting_value: string } | undefined;
  const secretRow = db
    .prepare("SELECT setting_value FROM settings WHERE setting_key = 'gasWebhookSecret'")
    .get() as { setting_value: string } | undefined;

  const webhookUrl = String(overrideUrl ?? (process.env.GAS_WEBHOOK_URL || urlRow?.setting_value || '')).trim();
  const webhookSecret = String(
    overrideSecret !== undefined && overrideSecret !== ''
      ? overrideSecret
      : process.env.GAS_WEBHOOK_SECRET || secretRow?.setting_value || ''
  ).trim();
  return { webhookUrl, webhookSecret };
}

async function callGasWebhook<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
  options: { timeoutMs?: number; overrideUrl?: string; overrideSecret?: string } = {}
): Promise<T> {
  const { webhookUrl, webhookSecret } = getGasWebhookConfig(options.overrideUrl, options.overrideSecret);
  if (!webhookUrl) {
    throw new Error('Google Apps Script Web App URL is not configured.');
  }
  if (!isAllowedGasWebhookUrl(webhookUrl)) {
    throw new Error('Google Apps Script URL must start with https://script.google.com/ or https://script.googleusercontent.com/.');
  }

  const bodyPayload = webhookSecret ? { ...payload, secret: webhookSecret } : payload;
  const res = await fetch(webhookUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
  });
  const text = await res.text();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('Apps Script did not return valid JSON. Ensure the Web App is deployed with "Anyone" access and uses the latest Code.gs.');
  }
  if (!res.ok || parsed.ok === false) {
    throw new Error(String(parsed.error || `Apps Script sync error (${res.status})`));
  }
  return parsed as T;
}

async function syncUpsertToGas(sheetName: string, keyColumn: string, keyValue: string, row: unknown[]): Promise<void> {
  const { webhookUrl } = getGasWebhookConfig();
  if (!webhookUrl || !isAllowedGasWebhookUrl(webhookUrl)) return;
  try {
    await callGasWebhook(
      {
        action: 'UPSERT_ROW',
        sheetName,
        keyColumn,
        keyValue,
        row: row.map(sanitizeSpreadsheetCell),
      },
      { timeoutMs: 15000 }
    );
  } catch {
    // Non-blocking background sync; SQLite remains authoritative
  }
}

async function syncDeleteFromGas(sheetName: string, keyColumn: string, keyValue: string): Promise<void> {
  const { webhookUrl } = getGasWebhookConfig();
  if (!webhookUrl || !isAllowedGasWebhookUrl(webhookUrl)) return;
  try {
    await callGasWebhook(
      {
        action: 'DELETE_ROW',
        sheetName,
        keyColumn,
        keyValue,
      },
      { timeoutMs: 15000 }
    );
  } catch {
    // Non-blocking background sync; SQLite remains authoritative
  }
}

async function mirrorRowToGoogleSheets(sheetName: string, row: unknown[]): Promise<void> {
  const keyColMap: Record<string, string> = {
    Events: 'EventID',
    Students: 'StudentID',
    Questions: 'QuestionID',
    QuizSubmissions: 'SubmissionID',
    Certificates: 'CertificateID',
    AdmissionLeads: 'LeadID',
    LivePolls: 'PollID',
  };
  const keyCol = keyColMap[sheetName] || '';
  const keyVal = keyCol ? String(row[0] ?? '') : '';
  return syncUpsertToGas(sheetName, keyCol, keyVal, row);
}

async function waitUpTo(promise: Promise<unknown>, ms = 3500): Promise<void> {
  await Promise.race([
    promise.catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ]);
}

function syncStudentRecordToGas(studentId: string): Promise<void> {
  const s = db.prepare('SELECT * FROM students WHERE student_id = ?').get(studentId) as Record<string, unknown> | undefined;
  if (!s) return Promise.resolve();
  return syncUpsertToGas('Students', 'StudentID', String(s.student_id), [
    s.student_id, s.event_id, s.full_name, s.mobile_number, s.email, s.institution,
    s.course, s.semester, s.city, s.interested_course, s.knowledge_level,
    s.registration_time, s.privacy_consent ? 'YES' : 'NO', s.marketing_consent ? 'YES' : 'NO',
  ]);
}

function syncQuizResultRecordToGas(submissionId: string): Promise<void> {
  const q = db.prepare('SELECT * FROM quiz_submissions WHERE submission_id = ?').get(submissionId) as Record<string, unknown> | undefined;
  if (!q) return Promise.resolve();
  return syncUpsertToGas('QuizSubmissions', 'SubmissionID', String(q.submission_id), [
    q.submission_id, q.student_id, q.event_id, q.total_questions, q.attempted, q.correct,
    q.incorrect, q.unattempted, q.obtained_marks, q.total_marks, q.percentage, q.start_time,
    q.submission_time, q.time_taken_seconds, q.rank_num ?? '', q.performance,
  ]);
}

function syncCertificateRecordToGas(certificateId: string): Promise<void> {
  const c = db.prepare('SELECT * FROM certificates WHERE certificate_id = ?').get(certificateId) as Record<string, unknown> | undefined;
  if (!c) return Promise.resolve();
  return syncUpsertToGas('Certificates', 'CertificateID', String(c.certificate_id), [
    c.certificate_id, c.student_id, c.event_id, c.student_name, c.certificate_type,
    c.issue_date, c.verification_token, c.pdf_file_id, c.download_request_count,
    c.last_download_request, c.certificate_status,
  ]);
}

function syncLeadRecordToGas(leadId: string): Promise<void> {
  const l = db.prepare('SELECT * FROM admission_leads WHERE lead_id = ?').get(leadId) as Record<string, unknown> | undefined;
  if (!l) return Promise.resolve();
  return syncUpsertToGas('AdmissionLeads', 'LeadID', String(l.lead_id), [
    l.lead_id, l.student_id, l.event_id, l.student_name, l.mobile, l.interested_course,
    l.demo_class_date, l.consent_status, l.lead_status, l.follow_up_date, l.remarks,
  ]);
}

function buildAllSheetsSnapshot(): Record<string, string[][]> {
  const safe = (rows: unknown[][]) => rows.map((r) => r.map(sanitizeSpreadsheetCell));

  const events = db.prepare('SELECT * FROM events ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  const students = db.prepare('SELECT * FROM students ORDER BY registration_time DESC').all() as Array<Record<string, unknown>>;
  const questions = db.prepare('SELECT * FROM questions ORDER BY question_id ASC').all() as Array<Record<string, unknown>>;
  const eventQuestions = db.prepare('SELECT * FROM event_questions ORDER BY event_id, display_order ASC').all() as Array<Record<string, unknown>>;
  const submissions = db.prepare('SELECT * FROM quiz_submissions ORDER BY submission_time DESC').all() as Array<Record<string, unknown>>;
  const answers = db.prepare('SELECT * FROM student_answers ORDER BY id DESC LIMIT 2000').all() as Array<Record<string, unknown>>;
  const certs = db.prepare('SELECT * FROM certificates ORDER BY issue_date DESC').all() as Array<Record<string, unknown>>;
  const leads = db.prepare('SELECT * FROM admission_leads ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  const polls = db.prepare('SELECT * FROM live_polls ORDER BY start_time DESC').all() as Array<Record<string, unknown>>;
  const pollResponses = db.prepare('SELECT * FROM poll_responses ORDER BY response_time DESC').all() as Array<Record<string, unknown>>;
  const settingsObj = getAllSettings();
  const logs = db.prepare('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 500').all() as Array<Record<string, unknown>>;

  return {
    Events: [
      ['EventID','EventName','InstitutionName','EventDate','Duration','Instructor','RegistrationStatus','WorkshopStatus','QuizStatus','CertificateStatus','CreatedAt'],
      ...safe(events.map((e) => [e.event_id, e.event_name, e.institution_name, e.event_date, e.duration, e.instructor, e.registration_status, e.workshop_status, e.quiz_status, e.certificate_status, e.created_at])),
    ],
    Students: [
      ['StudentID','EventID','FullName','MobileNumber','Email','Institution','Course','Semester','City','InterestedCourse','KnowledgeLevel','RegistrationTime','PrivacyConsent','MarketingConsent'],
      ...safe(students.map((s) => [s.student_id, s.event_id, s.full_name, s.mobile_number, s.email, s.institution, s.course, s.semester, s.city, s.interested_course, s.knowledge_level, s.registration_time, s.privacy_consent ? 'YES' : 'NO', s.marketing_consent ? 'YES' : 'NO'])),
    ],
    Questions: [
      ['QuestionID','Category','QuestionEnglish','QuestionHindi','OptionAEnglish','OptionAHindi','OptionBEnglish','OptionBHindi','OptionCEnglish','OptionCHindi','OptionDEnglish','OptionDHindi','CorrectOption','ExplanationEnglish','ExplanationHindi','Difficulty','Marks','Status'],
      ...safe(questions.map((q) => [q.question_id, q.category, q.question_en, q.question_hi, q.option_a_en, q.option_a_hi, q.option_b_en, q.option_b_hi, q.option_c_en, q.option_c_hi, q.option_d_en, q.option_d_hi, q.correct_option, q.explanation_en, q.explanation_hi, q.difficulty, q.marks, q.status])),
    ],
    EventQuestions: [
      ['EventID','QuestionID','DisplayOrder','TimeLimit','ReleaseStatus'],
      ...safe(eventQuestions.map((eq) => [eq.event_id, eq.question_id, eq.display_order, eq.time_limit, eq.release_status])),
    ],
    QuizSubmissions: [
      ['SubmissionID','StudentID','EventID','TotalQuestions','Attempted','Correct','Incorrect','Unattempted','ObtainedMarks','TotalMarks','Percentage','StartTime','SubmissionTime','TimeTaken','Rank','Performance'],
      ...safe(submissions.map((q) => [q.submission_id, q.student_id, q.event_id, q.total_questions, q.attempted, q.correct, q.incorrect, q.unattempted, q.obtained_marks, q.total_marks, q.percentage, q.start_time, q.submission_time, q.time_taken_seconds, q.rank_num ?? '', q.performance])),
    ],
    StudentAnswers: [
      ['SubmissionID','StudentID','EventID','QuestionID','SelectedOption','CorrectOption','IsCorrect','MarksAwarded'],
      ...safe(answers.map((a) => [a.submission_id, a.student_id, a.event_id, a.question_id, a.selected_option, a.correct_option, a.is_correct ? 'TRUE' : 'FALSE', a.marks_awarded])),
    ],
    Certificates: [
      ['CertificateID','StudentID','EventID','StudentName','CertificateType','IssueDate','VerificationToken','PDFFileID','DownloadRequestCount','LastDownloadRequest','CertificateStatus'],
      ...safe(certs.map((c) => [c.certificate_id, c.student_id, c.event_id, c.student_name, c.certificate_type, c.issue_date, c.verification_token, c.pdf_file_id, c.download_request_count, c.last_download_request, c.certificate_status])),
    ],
    AdmissionLeads: [
      ['LeadID','StudentID','EventID','StudentName','Mobile','InterestedCourse','DemoClassDate','ConsentStatus','LeadStatus','FollowUpDate','Remarks'],
      ...safe(leads.map((l) => [l.lead_id, l.student_id, l.event_id, l.student_name, l.mobile, l.interested_course, l.demo_class_date, l.consent_status, l.lead_status, l.follow_up_date, l.remarks])),
    ],
    LivePolls: [
      ['PollID','EventID','PollQuestion','Options','Status','StartTime','EndTime'],
      ...safe(polls.map((p) => [p.poll_id, p.event_id, p.poll_question, p.options_json, p.status, p.start_time, p.end_time])),
    ],
    PollResponses: [
      ['PollID','StudentID','SelectedOption','ResponseTime'],
      ...safe(pollResponses.map((pr) => [pr.poll_id, pr.student_id, pr.selected_option, pr.response_time])),
    ],
    Settings: [
      ['SettingKey','SettingValue'],
      ...safe(Object.entries(settingsObj).filter(([k]) => !k.endsWith('DataUrl') && k !== 'gasWebhookSecretConfigured').map(([k, v]) => [k, v])),
    ],
    ActivityLogs: [
      ['LogID','EventID','Action','ActorID','Timestamp','Details'],
      ...safe(logs.map((l) => [l.log_id, l.event_id, l.action, l.actor_id, l.timestamp, l.details])),
    ],
  };
}

const ALL_SYNCABLE_TABS = [
  'Events',
  'Questions',
  'Students',
  'QuizSubmissions',
  'Certificates',
  'AdmissionLeads',
  'LivePolls',
  'Settings',
] as const;

function importSheetRowsIntoDb(sheetName: string, rows: unknown[][]): { ok: true; imported: number } | { ok: false; error: string } {
  if (!Array.isArray(rows) || rows.length < 2) {
    return { ok: true, imported: 0 };
  }
  let imported = 0;

  if (sheetName === 'Events') {
    const ins = db.prepare(`
      INSERT INTO events (
        event_id, event_name, institution_name, event_date, duration, instructor,
        registration_status, workshop_status, quiz_status, certificate_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(event_id) DO UPDATE SET
        event_name = excluded.event_name,
        institution_name = excluded.institution_name,
        event_date = excluded.event_date,
        duration = excluded.duration,
        instructor = excluded.instructor,
        registration_status = excluded.registration_status,
        workshop_status = excluded.workshop_status,
        quiz_status = excluded.quiz_status,
        certificate_status = excluded.certificate_status
    `);
    const now = istNow();
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        const eventId = c[0].toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (!eventId || !c[1] || !c[2]) continue;
        const regStatus = c[6]?.toUpperCase() === 'CLOSED' ? 'CLOSED' : 'OPEN';
        const wsStatus = ['UPCOMING', 'LIVE', 'PAUSED', 'ENDED'].includes((c[7] || '').toUpperCase())
          ? c[7].toUpperCase()
          : 'UPCOMING';
        const qStatus = ['LOCKED', 'ACTIVE', 'CLOSED'].includes((c[8] || '').toUpperCase())
          ? c[8].toUpperCase()
          : 'LOCKED';
        const certStatus = ['AUTO', 'RELEASED', 'HOLD'].includes((c[9] || '').toUpperCase())
          ? c[9].toUpperCase()
          : 'AUTO';
        const existed = Boolean(db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(eventId));
        ins.run(
          eventId, c[1], c[2], c[3] || istDateOnly(), c[4] || '', c[5] || 'Satya Kasaudhan',
          regStatus, wsStatus, qStatus, certStatus, c[10] || now
        );
        if (!existed) {
          const defaultQs = db.prepare("SELECT question_id FROM questions WHERE status = 'ACTIVE' LIMIT 15").all() as Array<{ question_id: string }>;
          const insEQ = db.prepare("INSERT OR IGNORE INTO event_questions (event_id, question_id, display_order, time_limit, release_status) VALUES (?, ?, ?, 45, 'LOCKED')");
          defaultQs.forEach((q, idx) => insEQ.run(eventId, q.question_id, idx + 1));
        }
        imported++;
      }
    });
    tx();
  } else if (sheetName === 'Students') {
    const defaultEv = (db.prepare('SELECT event_id FROM events ORDER BY created_at DESC LIMIT 1').get() as { event_id: string } | undefined)?.event_id || '';
    const validEvents = new Set(
      (db.prepare('SELECT event_id FROM events').all() as Array<{ event_id: string }>).map((e) => e.event_id)
    );
    const ins = db.prepare(`
      INSERT INTO students (
        student_id, event_id, full_name, mobile_number, email, institution,
        course, semester, city, interested_course, career_interest, knowledge_level,
        registration_time, privacy_consent, marketing_consent, guardian_consent,
        guardian_name, recovery_code_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, 0, '', ?)
      ON CONFLICT(student_id) DO UPDATE SET
        full_name = excluded.full_name,
        mobile_number = excluded.mobile_number,
        email = excluded.email,
        institution = excluded.institution,
        course = excluded.course,
        semester = excluded.semester,
        city = excluded.city,
        interested_course = excluded.interested_course,
        knowledge_level = excluded.knowledge_level
    `);
    const now = istNow();
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        const mob = validateIndianMobile(c[3]);
        const fullName = c[2];
        if (!fullName || !mob) continue;
        const evId = validEvents.has(c[1]) ? c[1] : defaultEv;
        if (!evId) continue;
        const sid = c[0] || `MECI-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}${i}`;
        const existingByMobile = db
          .prepare('SELECT student_id FROM students WHERE event_id = ? AND mobile_number = ? AND student_id != ?')
          .get(evId, mob, sid);
        if (existingByMobile) continue;
        ins.run(
          sid, evId, fullName, mob, c[4] || '', c[5] || 'Workshop Institution',
          c[6] || 'Student', c[7] || 'Current', c[8] || '', c[9] || 'Not Decided',
          c[10] || 'Beginner', c[11] || now,
          c[12]?.toUpperCase() === 'NO' ? 0 : 1,
          c[13]?.toUpperCase() === 'YES' ? 1 : 0,
          sha256(`${sid}:${crypto.randomInt(100000, 999999)}`)
        );
        db.prepare('UPDATE certificates SET student_name = ? WHERE student_id = ?').run(fullName, sid);
        imported++;
      }
    });
    tx();
  } else if (sheetName === 'QuizSubmissions') {
    const validEvents = new Set(
      (db.prepare('SELECT event_id FROM events').all() as Array<{ event_id: string }>).map((e) => e.event_id)
    );
    const validStudents = new Set(
      (db.prepare('SELECT student_id FROM students').all() as Array<{ student_id: string }>).map((s) => s.student_id)
    );
    const ins = db.prepare(`
      INSERT INTO quiz_submissions (
        submission_id, student_id, event_id, total_questions, attempted, correct, incorrect, unattempted,
        obtained_marks, total_marks, percentage, start_time, submission_time, time_taken_seconds,
        submitted_at_ms, rank_num, performance
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(submission_id) DO UPDATE SET
        total_questions = excluded.total_questions,
        attempted = excluded.attempted,
        correct = excluded.correct,
        incorrect = excluded.incorrect,
        unattempted = excluded.unattempted,
        obtained_marks = excluded.obtained_marks,
        total_marks = excluded.total_marks,
        percentage = excluded.percentage,
        time_taken_seconds = excluded.time_taken_seconds,
        performance = excluded.performance
    `);
    const touchedEvents = new Set<string>();
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        const subId = c[0];
        const sid = c[1];
        const evId = c[2];
        if (!subId || !sid || !evId || !validEvents.has(evId) || !validStudents.has(sid)) continue;
        const totalQ = Number(c[3] || 15);
        const attempted = Number(c[4] || 0);
        const correct = Number(c[5] || 0);
        const incorrect = Number(c[6] || 0);
        const unattempted = Number(c[7] || Math.max(0, totalQ - attempted));
        const obtained = Number(c[8] || 0);
        const totalMarks = Number(c[9] || totalQ);
        const pct = Number(c[10] || (totalMarks > 0 ? Math.round((obtained / totalMarks) * 10000) / 100 : 0));
        const timeSec = Number(c[13] || 0);
        const rankNum = c[14] ? Number(c[14]) : null;
        const perf = c[15] || calculatePerformanceCategory(pct);
        ins.run(
          subId, sid, evId, totalQ, attempted, correct, incorrect, unattempted,
          obtained, totalMarks, pct, c[11] || istNow(), c[12] || istNow(), timeSec,
          Date.now() + i, Number.isFinite(rankNum as number) ? rankNum : null, perf
        );
        touchedEvents.add(evId);
        imported++;
      }
    });
    tx();
    touchedEvents.forEach((evId) => recomputeEventRanks(evId));
  } else if (sheetName === 'Certificates') {
    const validEvents = new Set(
      (db.prepare('SELECT event_id FROM events').all() as Array<{ event_id: string }>).map((e) => e.event_id)
    );
    const validStudents = new Set(
      (db.prepare('SELECT student_id FROM students').all() as Array<{ student_id: string }>).map((s) => s.student_id)
    );
    const ins = db.prepare(`
      INSERT INTO certificates (
        certificate_id, student_id, event_id, student_name, certificate_type,
        issue_date, verification_token, pdf_file_id, download_request_count,
        last_download_request, certificate_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(certificate_id) DO UPDATE SET
        student_name = excluded.student_name,
        certificate_type = excluded.certificate_type,
        certificate_status = excluded.certificate_status
    `);
    const updOnly = db.prepare(`
      UPDATE certificates
      SET student_name = ?, certificate_type = ?, certificate_status = ?
      WHERE certificate_id = ?
    `);
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        if (!c[0] || !c[3]) continue;
        const status = c[10]?.toUpperCase() === 'REVOKED' ? 'REVOKED' : 'VALID';
        const certType = c[4] || 'Certificate of Participation';
        if (validStudents.has(c[1]) && validEvents.has(c[2])) {
          ins.run(
            c[0], c[1], c[2], c[3], certType, c[5] || istDateOnly(),
            c[6] || randomToken(24), c[7] || '', Number(c[8] || 0), c[9] || '', status
          );
          imported++;
        } else {
          const info = updOnly.run(c[3], certType, status, c[0]);
          if (info.changes > 0) imported++;
        }
      }
    });
    tx();
  } else if (sheetName === 'Questions') {
    const ins = db.prepare(`
      INSERT INTO questions (
        question_id, category, question_en, question_hi,
        option_a_en, option_a_hi, option_b_en, option_b_hi,
        option_c_en, option_c_hi, option_d_en, option_d_hi,
        correct_option, explanation_en, explanation_hi, difficulty, marks, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(question_id) DO UPDATE SET
        category = excluded.category, question_en = excluded.question_en, question_hi = excluded.question_hi,
        option_a_en = excluded.option_a_en, option_a_hi = excluded.option_a_hi,
        option_b_en = excluded.option_b_en, option_b_hi = excluded.option_b_hi,
        option_c_en = excluded.option_c_en, option_c_hi = excluded.option_c_hi,
        option_d_en = excluded.option_d_en, option_d_hi = excluded.option_d_hi,
        correct_option = excluded.correct_option, explanation_en = excluded.explanation_en,
        explanation_hi = excluded.explanation_hi, difficulty = excluded.difficulty,
        marks = excluded.marks, status = excluded.status
    `);
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        if (c.length < 13 || !['A', 'B', 'C', 'D'].includes(c[12].toUpperCase())) continue;
        ins.run(
          c[0] || `QSH-${Date.now()}-${i}`, c[1] || 'General', c[2], c[3] || c[2],
          c[4], c[5] || c[4], c[6], c[7] || c[6],
          c[8], c[9] || c[8], c[10], c[11] || c[10],
          c[12].toUpperCase(), c[13] || '', c[14] || c[13] || '',
          c[15] || 'Easy', Number(c[16] || 1), c[17] || 'ACTIVE'
        );
        imported++;
      }
    });
    tx();
  } else if (sheetName === 'AdmissionLeads') {
    const ins = db.prepare(`
      INSERT OR REPLACE INTO admission_leads (
        lead_id, student_id, event_id, student_name, mobile, interested_course,
        demo_class_date, consent_status, lead_status, follow_up_date, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = istNow();
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        const mob = validateIndianMobile(c[4]);
        if (!c[3] || !mob) continue;
        ins.run(
          c[0] || `LEAD-SH-${Date.now()}-${i}`, c[1] || '', c[2] || '', c[3], mob,
          c[5] || 'ADCA', c[6] || '', c[7] || 'SHEET_IMPORT', c[8] || 'NEW',
          c[9] || '', c[10] || '', now
        );
        imported++;
      }
    });
    tx();
  } else if (sheetName === 'LivePolls') {
    const validEvents = new Set(
      (db.prepare('SELECT event_id FROM events').all() as Array<{ event_id: string }>).map((e) => e.event_id)
    );
    const ins = db.prepare(`
      INSERT INTO live_polls (poll_id, event_id, poll_question, options_json, status, start_time, end_time)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(poll_id) DO UPDATE SET
        poll_question = excluded.poll_question,
        options_json = excluded.options_json,
        status = excluded.status,
        end_time = excluded.end_time
    `);
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        if (!c[0] || !c[1] || !c[2] || !validEvents.has(c[1])) continue;
        let optionsJson = c[3] || '[]';
        try {
          const parsed = JSON.parse(optionsJson);
          if (!Array.isArray(parsed)) optionsJson = JSON.stringify([String(parsed)]);
        } catch {
          optionsJson = JSON.stringify(optionsJson.split('|').map((s) => s.trim()).filter(Boolean));
        }
        const status = c[4]?.toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED';
        ins.run(c[0], c[1], c[2], optionsJson, status, c[5] || istNow(), c[6] || '');
        imported++;
      }
    });
    tx();
  } else if (sheetName === 'Settings') {
    const safeKeys = new Set([
      'instituteName', 'instituteShortName', 'tagline', 'location', 'directorName', 'directorTitle',
      'phone', 'whatsapp', 'websiteUrl', 'mapsUrl', 'privacyNotice', 'dataRetentionDays',
      'defaultEventId', 'featuredCourseName', 'featuredCourseOneTimeFee', 'featuredCourseMonthlyFee',
      'featuredCourseMonths', 'featuredCourseBenefitsJson', 'coursesCatalogJson',
    ]);
    const upsert = db.prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)');
    const tx = db.transaction(() => {
      for (let i = 1; i < rows.length; i++) {
        const c = (rows[i] || []).map((x: unknown) => String(x ?? '').trim());
        const key = c[0];
        const val = c[1] ?? '';
        if (!key) continue;
        const lower = key.toLowerCase();
        if (lower === 'adminpassword' || lower === 'admin_password' || lower === 'password') {
          if (val.length >= 4) {
            upsert.run('adminPasswordHash', hashPasswordScrypt(val));
            imported++;
          }
          continue;
        }
        if (safeKeys.has(key)) {
          upsert.run(key, val);
          imported++;
        }
      }
    });
    tx();
  } else {
    return {
      ok: false,
      error: `Sheet import supports: ${ALL_SYNCABLE_TABS.join(', ')}.`,
    };
  }

  return { ok: true, imported };
}

async function pullAllTabsFromGas(): Promise<{
  importedCounts: Record<string, number>;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  fetchedAt: string;
}> {
  let sheetsMap: Record<string, string[][]> = {};
  let spreadsheetId: string | undefined;
  let spreadsheetUrl: string | undefined;

  try {
    const res = await callGasWebhook<{
      ok: boolean;
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      sheets?: Record<string, string[][]>;
      fetchedAt?: string;
    }>({ action: 'READ_ALL', sheetNames: [...ALL_SYNCABLE_TABS] }, { timeoutMs: 20000 });
    sheetsMap = res.sheets || {};
    spreadsheetId = res.spreadsheetId;
    spreadsheetUrl = res.spreadsheetUrl;
  } catch {
    // Fallback for older deployed Code.gs without READ_ALL action
    for (const tab of ALL_SYNCABLE_TABS) {
      try {
        const res = await callGasWebhook<{ ok: boolean; rows?: string[][] }>(
          { action: 'READ_SHEET', sheetName: tab },
          { timeoutMs: 8000 }
        );
        if (Array.isArray(res.rows)) sheetsMap[tab] = res.rows;
      } catch {
        // Ignore unavailable tab
      }
    }
  }

  const importedCounts: Record<string, number> = {};
  for (const tab of ALL_SYNCABLE_TABS) {
    const rows = sheetsMap[tab];
    if (Array.isArray(rows) && rows.length >= 2) {
      const result = importSheetRowsIntoDb(tab, rows);
      importedCounts[tab] = result.ok ? result.imported : 0;
    } else {
      importedCounts[tab] = 0;
    }
  }

  return { importedCounts, spreadsheetId, spreadsheetUrl, fetchedAt: istNow() };
}

let lastAutoGasPullMs = 0;
let autoGasPullPromise: Promise<unknown> | null = null;

async function awaitFreshGasPullIfNeeded(maxWaitMs = 3500): Promise<void> {
  const { webhookUrl } = getGasWebhookConfig();
  if (!webhookUrl || !isAllowedGasWebhookUrl(webhookUrl)) return;
  const autoFlag = (
    db.prepare("SELECT setting_value FROM settings WHERE setting_key = 'googleSheetsAutoPull'").get() as
      | { setting_value: string }
      | undefined
  )?.setting_value;
  if (autoFlag === '0') return;

  if (!autoGasPullPromise) {
    const now = Date.now();
    if (now - lastAutoGasPullMs < 4_500) return;
    lastAutoGasPullMs = now;
    autoGasPullPromise = pullAllTabsFromGas()
      .catch(() => undefined)
      .finally(() => {
        autoGasPullPromise = null;
      });
  }
  if (maxWaitMs > 0 && autoGasPullPromise) {
    await waitUpTo(autoGasPullPromise, maxWaitMs);
  }
}

function triggerBackgroundGasAutoPull() {
  void awaitFreshGasPullIfNeeded(0);
}

function getBearerToken(req: Request): string {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return '';
  return auth.slice(7).trim();
}

interface SessionRow {
  token_hash: string;
  role: string;
  actor_id: string;
  event_id: string;
  expires_at_ms: number;
}

function getValidSession(rawToken: string, role?: 'STUDENT' | 'ADMIN'): SessionRow | null {
  if (!rawToken) return null;
  const hash = sha256(rawToken);
  const row = db
    .prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at_ms > ?')
    .get(hash, Date.now()) as SessionRow | undefined;
  if (!row) return null;
  if (role && row.role !== role) return null;
  return row;
}

function createSessionToken(role: 'STUDENT' | 'ADMIN', actorId: string, eventId = '', ttlHours = 16): string {
  const raw = randomToken(32);
  db.prepare(
    'INSERT INTO sessions (token_hash, role, actor_id, event_id, expires_at_ms, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(sha256(raw), role, actorId, eventId, Date.now() + ttlHours * 3600 * 1000, istNow());
  return raw;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const session = getValidSession(getBearerToken(req), 'ADMIN');
  if (!session) {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }
  (req as Request & { adminActor?: string }).adminActor = session.actor_id;
  return next();
}

function requireStudent(req: Request, res: Response, next: NextFunction) {
  const session = getValidSession(getBearerToken(req), 'STUDENT');
  if (!session) {
    return res.status(401).json({ error: 'Student session expired or invalid. Please resume participation.' });
  }
  (req as Request & { studentSession?: SessionRow }).studentSession = session;
  return next();
}

function validateIndianMobile(raw: string): string | null {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return digits;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildCsvString(headers: string[], rows: unknown[][]): string {
  const esc = (v: unknown) => {
    const s = sanitizeSpreadsheetCell(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

// ============================================================
// PUBLIC ENDPOINTS
// ============================================================

app.get('/api/health', (_req, res) => {
  try {
    db.prepare('SELECT 1').get();
    res.json({ ok: true, status: 'healthy', timestamp: istNow() });
  } catch {
    res.status(503).json({ ok: false, status: 'unhealthy' });
  }
});

app.get('/api/public/bootstrap', async (req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const settings = getPublicSettings();
  const requestedEventId = typeof req.query.eventId === 'string' ? req.query.eventId.trim() : '';
  const defaultEventId = settings.defaultEventId || '';

  let event = requestedEventId
    ? (db.prepare('SELECT * FROM events WHERE event_id = ?').get(requestedEventId) as Record<string, unknown> | undefined)
    : undefined;
  if (!event) {
    event = db.prepare('SELECT * FROM events WHERE event_id = ? AND is_archived = 0').get(defaultEventId) as
      | Record<string, unknown>
      | undefined;
  }
  if (!event) {
    event = db
      .prepare("SELECT * FROM events WHERE workshop_status = 'LIVE' AND is_archived = 0 ORDER BY created_at DESC LIMIT 1")
      .get() as Record<string, unknown> | undefined;
  }
  if (!event) {
    event = db.prepare('SELECT * FROM events WHERE is_archived = 0 ORDER BY created_at DESC LIMIT 1').get() as
      | Record<string, unknown>
      | undefined;
  }

  const activeEvents = db
    .prepare('SELECT event_id, event_name, institution_name, event_date, workshop_status, registration_status FROM events WHERE is_archived = 0 ORDER BY created_at DESC')
    .all();

  let registeredCount = 0;
  if (event) {
    registeredCount = (
      db.prepare('SELECT COUNT(*) as c FROM students WHERE event_id = ?').get(event.event_id) as { c: number }
    ).c;
  }

  res.json({
    settings,
    event: event ? { ...event, registered_count: registeredCount } : null,
    activeEvents,
  });
});

app.post('/api/public/register', rateLimit('register', 25, 60_000), async (req, res) => {
  await awaitFreshGasPullIfNeeded(2500);
  const b = req.body || {};
  const eventId = String(b.eventId || '').trim();
  const fullName = String(b.fullName || '').trim().replace(/\s+/g, ' ');
  const mobile = validateIndianMobile(b.mobileNumber);
  const email = String(b.email || '').trim().slice(0, 120);
  const institution = String(b.institution || '').trim().slice(0, 160);
  const course = String(b.course || '').trim().slice(0, 100);
  const semester = String(b.semester || '').trim().slice(0, 60);
  const city = String(b.city || '').trim().slice(0, 100);
  const interestedCourse = String(b.interestedCourse || 'Not Decided').trim().slice(0, 80);
  const careerInterest = String(b.careerInterest || '').trim().slice(0, 120);
  const knowledgeLevel = String(b.knowledgeLevel || 'Beginner').trim().slice(0, 40);
  const privacyConsent = Boolean(b.privacyConsent);
  const marketingConsent = Boolean(b.marketingConsent);
  const guardianConsent = Boolean(b.guardianConsent);
  const guardianName = String(b.guardianName || '').trim().slice(0, 120);

  if (!eventId) return res.status(400).json({ error: 'Workshop event is required.' });
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId) as Record<string, unknown> | undefined;
  if (!event) return res.status(404).json({ error: 'Workshop event not found.' });
  if (event.registration_status !== 'OPEN') {
    return res.status(403).json({ error: 'Registration is currently closed for this workshop.' });
  }
  if (fullName.length < 2 || fullName.length > 100) {
    return res.status(400).json({ error: 'Please enter a valid full name (2–100 characters).' });
  }
  if (!mobile) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number (starting with 6–9).' });
  }
  if (!institution || !course || !semester) {
    return res.status(400).json({ error: 'Institution, Class/Course, and Year/Semester are required.' });
  }
  if (!privacyConsent) {
    return res.status(400).json({ error: 'Please acknowledge the workshop privacy notice to participate.' });
  }
  if (Number(event.minor_consent_required) === 1 && (!guardianConsent || guardianName.length < 2)) {
    return res.status(400).json({ error: 'Parent/Guardian name and consent are required for this school event.' });
  }

  const duplicate = db
    .prepare('SELECT student_id FROM students WHERE event_id = ? AND mobile_number = ?')
    .get(eventId, mobile) as { student_id: string } | undefined;
  if (duplicate) {
    return res.status(409).json({
      error: 'This mobile number is already registered for this workshop. Use "Resume Participation" to continue.',
      code: 'DUPLICATE_REGISTRATION',
      studentIdHint: duplicate.student_id,
    });
  }

  const studentId = generateNextStudentId();
  const recoveryCode = String(crypto.randomInt(100000, 999999));
  const regTime = istNow();

  db.prepare(`
    INSERT INTO students (
      student_id, event_id, full_name, mobile_number, email, institution,
      course, semester, city, interested_course, career_interest, knowledge_level,
      registration_time, privacy_consent, marketing_consent, guardian_consent,
      guardian_name, recovery_code_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    studentId, eventId, fullName, mobile, email, institution,
    course, semester, city, interestedCourse, careerInterest, knowledgeLevel,
    regTime, 1, marketingConsent ? 1 : 0, guardianConsent ? 1 : 0,
    guardianName, sha256(`${studentId}:${recoveryCode}`)
  );

  const token = createSessionToken('STUDENT', studentId, eventId, 24);
  logActivity(eventId, 'STUDENT_REGISTERED', studentId, fullName);

  const mirrorPromise = mirrorRowToGoogleSheets('Students', [
    studentId, eventId, fullName, mobile, email, institution,
    course, semester, city, interestedCourse, knowledgeLevel,
    regTime, 'YES', marketingConsent ? 'YES' : 'NO',
  ]);
  await waitUpTo(mirrorPromise, 3500);

  res.status(201).json({
    studentId,
    eventId,
    fullName,
    recoveryCode,
    token,
    registrationTime: regTime,
  });
});

// Secure recovery mechanism (requires Participant ID + Mobile + Recovery Code OR Participant ID + Mobile + Exact First Name)
app.post('/api/public/recover', rateLimit('recover', 12, 60_000), async (req, res) => {
  await awaitFreshGasPullIfNeeded(2500);
  const b = req.body || {};
  const studentId = String(b.studentId || '').trim().toUpperCase();
  const mobile = validateIndianMobile(b.mobileNumber);
  const recoveryCode = String(b.recoveryCode || '').trim();
  const fullNameConfirm = String(b.fullName || '').trim().toLowerCase();

  if (!studentId || !mobile) {
    return res.status(400).json({ error: 'Participant ID and 10-digit mobile number are required.' });
  }

  const student = db
    .prepare('SELECT * FROM students WHERE student_id = ? AND mobile_number = ?')
    .get(studentId, mobile) as Record<string, unknown> | undefined;

  if (!student) {
    return res.status(404).json({ error: 'No matching registration found. Please verify your Participant ID and details.' });
  }

  const codeMatches = recoveryCode.length === 6 && sha256(`${studentId}:${recoveryCode}`) === student.recovery_code_hash;
  const nameMatches = fullNameConfirm.length >= 2 && String(student.full_name).trim().toLowerCase() === fullNameConfirm;

  if (!codeMatches && !nameMatches) {
    return res.status(403).json({
      error: 'Verification failed. Enter your 6-digit recovery code OR your exact registered full name.',
    });
  }

  const token = createSessionToken('STUDENT', studentId, String(student.event_id), 24);
  logActivity(String(student.event_id), 'SESSION_RECOVERED', studentId, 'Participant resumed session');

  res.json({
    studentId,
    eventId: student.event_id,
    fullName: student.full_name,
    token,
  });
});

app.get('/api/public/leaderboard', async (_req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const rows = db
    .prepare(
      `SELECT q.student_id, q.event_id, s.full_name, e.institution_name, e.event_name,
              q.obtained_marks, q.total_marks, q.percentage, q.time_taken_seconds,
              q.submission_time, q.performance
       FROM quiz_submissions q
       JOIN students s ON s.student_id = q.student_id
       JOIN events e ON e.event_id = q.event_id
       WHERE e.is_archived = 0
       ORDER BY q.percentage DESC, q.obtained_marks DESC, q.time_taken_seconds ASC, q.submitted_at_ms ASC
       LIMIT 25`
    )
    .all() as Array<Record<string, unknown>>;

  const totalParticipants = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM students s
         JOIN events e ON e.event_id = s.event_id
         WHERE e.is_archived = 0`
      )
      .get() as { c: number }
  ).c;

  const agg = db
    .prepare(
      `SELECT COUNT(*) as totalSubmissions,
              COALESCE(AVG(q.percentage), 0) as avgPct,
              COALESCE(MAX(q.percentage), 0) as maxPct,
              COALESCE(MIN(q.time_taken_seconds), 0) as fastestSec
       FROM quiz_submissions q
       JOIN events e ON e.event_id = q.event_id
       WHERE e.is_archived = 0`
    )
    .get() as { totalSubmissions: number; avgPct: number; maxPct: number; fastestSec: number };

  const entries = rows.map((r, i) => ({
    rank: i + 1,
    alias: maskStudentName(String(r.full_name)),
    participantCode: String(r.student_id).slice(-5),
    eventId: String(r.event_id),
    eventName: String(r.event_name),
    institutionName: String(r.institution_name),
    score: Number(r.obtained_marks),
    totalMarks: Number(r.total_marks),
    percentage: Number(r.percentage),
    timeTakenSeconds: Number(r.time_taken_seconds),
    performance: String(r.performance),
    submissionTime: String(r.submission_time || ''),
  }));

  res.json({
    scope: 'ALL',
    eventId: 'ALL',
    eventName: 'All Active MECI Skill Challenge Workshops',
    institutionName: 'All Participating Institutions',
    leaderboardFinalized: false,
    totalParticipants,
    totalSubmissions: agg.totalSubmissions,
    averagePercentage: Math.round(agg.avgPct * 10) / 10,
    highestPercentage: Math.round(agg.maxPct * 10) / 10,
    fastestTimeSeconds: agg.totalSubmissions > 0 ? agg.fastestSec : null,
    updatedAt: istNow(),
    top10: entries.slice(0, 10),
    entries,
  });
});

app.get('/api/public/leaderboard/:eventId', async (req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const eventId = req.params.eventId;
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId) as Record<string, unknown> | undefined;
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const rows = db
    .prepare(
      `SELECT q.student_id, s.full_name, s.institution, q.obtained_marks, q.total_marks,
              q.percentage, q.time_taken_seconds, q.submission_time, q.performance
       FROM quiz_submissions q
       JOIN students s ON s.student_id = q.student_id
       WHERE q.event_id = ?
       ORDER BY q.obtained_marks DESC, q.time_taken_seconds ASC, q.submitted_at_ms ASC
       LIMIT 25`
    )
    .all(eventId) as Array<Record<string, unknown>>;

  const totalParticipants = (
    db.prepare('SELECT COUNT(*) as c FROM students WHERE event_id = ?').get(eventId) as { c: number }
  ).c;

  const agg = db
    .prepare(
      `SELECT COUNT(*) as totalSubmissions,
              COALESCE(AVG(percentage), 0) as avgPct,
              COALESCE(MAX(percentage), 0) as maxPct,
              COALESCE(MIN(time_taken_seconds), 0) as fastestSec
       FROM quiz_submissions
       WHERE event_id = ?`
    )
    .get(eventId) as { totalSubmissions: number; avgPct: number; maxPct: number; fastestSec: number };

  const entries = rows.map((r, i) => ({
    rank: i + 1,
    alias: maskStudentName(String(r.full_name)),
    participantCode: String(r.student_id).slice(-5),
    eventId,
    eventName: String(event.event_name),
    institutionName: String(event.institution_name),
    score: Number(r.obtained_marks),
    totalMarks: Number(r.total_marks),
    percentage: Number(r.percentage),
    timeTakenSeconds: Number(r.time_taken_seconds),
    performance: String(r.performance),
    submissionTime: String(r.submission_time || ''),
  }));

  res.json({
    scope: 'EVENT',
    eventId,
    eventName: event.event_name,
    institutionName: event.institution_name,
    eventDate: event.event_date,
    workshopStatus: event.workshop_status,
    quizStatus: event.quiz_status,
    leaderboardFinalized: Number(event.leaderboard_finalized) === 1,
    totalParticipants,
    totalSubmissions: agg.totalSubmissions,
    averagePercentage: Math.round(agg.avgPct * 10) / 10,
    highestPercentage: Math.round(agg.maxPct * 10) / 10,
    fastestTimeSeconds: agg.totalSubmissions > 0 ? agg.fastestSec : null,
    updatedAt: istNow(),
    top10: entries.slice(0, 10),
    entries,
  });
});

app.get('/api/public/verify', rateLimit('verify', 40, 60_000), async (req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token || token.length < 6) {
    return res.json({ status: 'INVALID', message: 'Invalid verification token format.' });
  }
  const cert = db
    .prepare(
      `SELECT c.certificate_id, c.student_name, c.certificate_type, c.issue_date,
              c.certificate_status, c.event_id, e.event_name, e.institution_name, e.event_date, e.duration
       FROM certificates c
       JOIN events e ON e.event_id = c.event_id
       WHERE c.verification_token = ? OR UPPER(c.certificate_id) = UPPER(?)`
    )
    .get(token, token) as Record<string, unknown> | undefined;

  if (!cert) {
    return res.json({ status: 'NOT_FOUND', message: 'No certificate record matches this verification token.' });
  }

  const settings = getPublicSettings();
  res.json({
    status: cert.certificate_status, // VALID or REVOKED
    certificateId: cert.certificate_id,
    studentName: cert.student_name,
    certificateType: cert.certificate_type,
    workshopName: cert.event_name,
    institutionName: cert.institution_name,
    eventDate: cert.event_date,
    duration: cert.duration,
    issueDate: cert.issue_date,
    issuingInstitute: settings.instituteName || 'Marvellous Education Computer Institute (MECI)',
    location: settings.location || 'Birdpur, Siddharthnagar, Uttar Pradesh, India',
  });
});

// Public Projector Mode Endpoint — strictly NO admin controls, NO private PII
app.get('/api/public/presenter/:eventId', async (req, res) => {
  await awaitFreshGasPullIfNeeded(3000);
  const eventId = req.params.eventId;
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId) as Record<string, unknown> | undefined;
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const settings = getPublicSettings();
  const registeredCount = (
    db.prepare('SELECT COUNT(*) as c FROM students WHERE event_id = ?').get(eventId) as { c: number }
  ).c;
  const submittedCount = (
    db.prepare('SELECT COUNT(*) as c FROM quiz_submissions WHERE event_id = ?').get(eventId) as { c: number }
  ).c;

  // Active poll
  const activePoll = db
    .prepare("SELECT * FROM live_polls WHERE event_id = ? ORDER BY start_time DESC LIMIT 1")
    .get(eventId) as Record<string, unknown> | undefined;

  let pollPayload: Record<string, unknown> | null = null;
  if (activePoll) {
    const options: string[] = JSON.parse(String(activePoll.options_json || '[]'));
    const counts = db
      .prepare('SELECT selected_option, COUNT(*) as c FROM poll_responses WHERE poll_id = ? GROUP BY selected_option')
      .all(activePoll.poll_id) as Array<{ selected_option: string; c: number }>;
    const countMap: Record<string, number> = {};
    counts.forEach((r) => { countMap[r.selected_option] = r.c; });
    pollPayload = {
      pollId: activePoll.poll_id,
      question: activePoll.poll_question,
      status: activePoll.status,
      options: options.map((opt) => ({ label: opt, count: countMap[opt] || 0 })),
      totalVotes: counts.reduce((acc, r) => acc + r.c, 0),
    };
  }

  // Active Instructor-Controlled Live Question (Mode 1)
  let liveQuestion: Record<string, unknown> | null = null;
  const activeOrder = Number(event.active_question_order || 0);
  if (activeOrder > 0) {
    const qRow = db
      .prepare(
        `SELECT eq.display_order, eq.time_limit, q.*
         FROM event_questions eq
         JOIN questions q ON q.question_id = eq.question_id
         WHERE eq.event_id = ? AND eq.display_order = ?`
      )
      .get(eventId, activeOrder) as Record<string, unknown> | undefined;
    if (qRow) {
      const dist = db
        .prepare(
          'SELECT selected_option, COUNT(*) as c FROM live_question_responses WHERE event_id = ? AND question_id = ? GROUP BY selected_option'
        )
        .all(eventId, qRow.question_id) as Array<{ selected_option: string; c: number }>;
      const stats: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
      dist.forEach((d) => { stats[d.selected_option] = d.c; });
      const revealed = Number(event.reveal_active_answer) === 1;
      liveQuestion = {
        questionId: qRow.question_id,
        displayOrder: qRow.display_order,
        category: qRow.category,
        questionEn: qRow.question_en,
        questionHi: qRow.question_hi,
        options: {
          A: { en: qRow.option_a_en, hi: qRow.option_a_hi },
          B: { en: qRow.option_b_en, hi: qRow.option_b_hi },
          C: { en: qRow.option_c_en, hi: qRow.option_c_hi },
          D: { en: qRow.option_d_en, hi: qRow.option_d_hi },
        },
        stats,
        totalResponses: stats.A + stats.B + stats.C + stats.D,
        revealed,
        correctOption: revealed ? qRow.correct_option : null,
        explanationEn: revealed ? qRow.explanation_en : null,
        explanationHi: revealed ? qRow.explanation_hi : null,
      };
    }
  }

  // Top 10 masked leaderboard
  const lbRows = db
    .prepare(
      `SELECT q.student_id, s.full_name, q.obtained_marks, q.total_marks, q.percentage, q.time_taken_seconds
       FROM quiz_submissions q
       JOIN students s ON s.student_id = q.student_id
       WHERE q.event_id = ?
       ORDER BY q.obtained_marks DESC, q.time_taken_seconds ASC, q.submitted_at_ms ASC
       LIMIT 10`
    )
    .all(eventId) as Array<Record<string, unknown>>;

  res.json({
    settings,
    event: {
      eventId: event.event_id,
      eventName: event.event_name,
      institutionName: event.institution_name,
      eventDate: event.event_date,
      duration: event.duration,
      instructor: event.instructor,
      workshopStatus: event.workshop_status,
      quizStatus: event.quiz_status,
      quizMode: event.quiz_mode,
      presenterSlide: event.presenter_slide,
      countdownEndIso: event.countdown_end_iso,
      leaderboardFinalized: Number(event.leaderboard_finalized) === 1,
    },
    counts: { registeredCount, submittedCount },
    poll: pollPayload,
    liveQuestion,
    leaderboard: lbRows.map((r, i) => ({
      rank: i + 1,
      alias: maskStudentName(String(r.full_name)),
      score: Number(r.obtained_marks),
      totalMarks: Number(r.total_marks),
      percentage: Number(r.percentage),
      timeTakenSeconds: Number(r.time_taken_seconds),
    })),
  });
});

app.post('/api/public/lead', rateLimit('lead', 15, 60_000), async (req, res) => {
  const b = req.body || {};
  const studentName = String(b.studentName || '').trim().slice(0, 100);
  const mobile = validateIndianMobile(b.mobile);
  const interestedCourse = String(b.interestedCourse || 'ADCA').trim().slice(0, 80);
  const demoClassDate = String(b.demoClassDate || '').trim().slice(0, 40);
  const remarks = String(b.remarks || '').trim().slice(0, 300);
  const studentId = String(b.studentId || '').trim().slice(0, 40);
  const eventId = String(b.eventId || '').trim().slice(0, 40);

  if (studentName.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
  if (!mobile) return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });

  const leadId = `LEAD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const now = istNow();

  db.prepare(`
    INSERT INTO admission_leads (
      lead_id, student_id, event_id, student_name, mobile, interested_course,
      demo_class_date, consent_status, lead_status, follow_up_date, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'EXPLICIT_ENQUIRY', 'NEW', '', ?, ?)
  `).run(leadId, studentId, eventId, studentName, mobile, interestedCourse, demoClassDate, remarks, now);

  logActivity(eventId, 'ADMISSION_LEAD_SUBMITTED', studentId || mobile, `${interestedCourse} (${demoClassDate || 'Enquiry'})`);
  await waitUpTo(
    mirrorRowToGoogleSheets('AdmissionLeads', [
      leadId, studentId, eventId, studentName, mobile, interestedCourse,
      demoClassDate, 'EXPLICIT_ENQUIRY', 'NEW', '', remarks,
    ]),
    3500
  );

  res.status(201).json({ leadId, message: 'Thank you! Your demo class / admission enquiry has been recorded.' });
});

// ============================================================
// PARTICIPANT AUTHENTICATED ENDPOINTS
// ============================================================

app.get('/api/student/dashboard', requireStudent, async (req, res) => {
  await awaitFreshGasPullIfNeeded(2500);
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const student = db.prepare('SELECT * FROM students WHERE student_id = ?').get(session.actor_id) as Record<string, unknown> | undefined;
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(session.event_id) as Record<string, unknown> | undefined;
  if (!student || !event) return res.status(404).json({ error: 'Registration not found' });

  const submission = db
    .prepare('SELECT * FROM quiz_submissions WHERE student_id = ? AND event_id = ?')
    .get(session.actor_id, session.event_id) as Record<string, unknown> | undefined;

  const certificates = db
    .prepare('SELECT * FROM certificates WHERE student_id = ? AND event_id = ? ORDER BY issue_date DESC')
    .all(session.actor_id, session.event_id) as Array<Record<string, unknown>>;

  // Active live poll
  const openPoll = db
    .prepare("SELECT * FROM live_polls WHERE event_id = ? AND status = 'OPEN' ORDER BY start_time DESC LIMIT 1")
    .get(session.event_id) as Record<string, unknown> | undefined;
  let activePoll: Record<string, unknown> | null = null;
  if (openPoll) {
    const myVote = db
      .prepare('SELECT selected_option FROM poll_responses WHERE poll_id = ? AND student_id = ?')
      .get(openPoll.poll_id, session.actor_id) as { selected_option: string } | undefined;
    activePoll = {
      pollId: openPoll.poll_id,
      question: openPoll.poll_question,
      options: JSON.parse(String(openPoll.options_json || '[]')),
      myVote: myVote?.selected_option || null,
    };
  }

  // Active instructor-controlled question (Mode 1)
  let liveQuestion: Record<string, unknown> | null = null;
  if (event.quiz_mode === 'INSTRUCTOR' && Number(event.active_question_order) > 0) {
    const qRow = db
      .prepare(
        `SELECT eq.display_order, eq.time_limit, q.*
         FROM event_questions eq
         JOIN questions q ON q.question_id = eq.question_id
         WHERE eq.event_id = ? AND eq.display_order = ?`
      )
      .get(session.event_id, Number(event.active_question_order)) as Record<string, unknown> | undefined;
    if (qRow) {
      const myAns = db
        .prepare('SELECT selected_option FROM live_question_responses WHERE event_id = ? AND student_id = ? AND question_id = ?')
        .get(session.event_id, session.actor_id, qRow.question_id) as { selected_option: string } | undefined;
      const revealed = Number(event.reveal_active_answer) === 1;
      liveQuestion = {
        questionId: qRow.question_id,
        displayOrder: qRow.display_order,
        category: qRow.category,
        questionEn: qRow.question_en,
        questionHi: qRow.question_hi,
        options: {
          A: { en: qRow.option_a_en, hi: qRow.option_a_hi },
          B: { en: qRow.option_b_en, hi: qRow.option_b_hi },
          C: { en: qRow.option_c_en, hi: qRow.option_c_hi },
          D: { en: qRow.option_d_en, hi: qRow.option_d_hi },
        },
        mySelectedOption: myAns?.selected_option || null,
        revealed,
        correctOption: revealed ? qRow.correct_option : null,
        explanationEn: revealed ? qRow.explanation_en : null,
        explanationHi: revealed ? qRow.explanation_hi : null,
      };
    }
  }

  const registeredCount = (
    db.prepare('SELECT COUNT(*) as c FROM students WHERE event_id = ?').get(session.event_id) as { c: number }
  ).c;

  res.json({
    student: {
      studentId: student.student_id,
      fullName: student.full_name,
      institution: student.institution,
      course: student.course,
      semester: student.semester,
      mobileNumber: student.mobile_number,
      interestedCourse: student.interested_course,
      registrationTime: student.registration_time,
    },
    event: {
      eventId: event.event_id,
      eventName: event.event_name,
      institutionName: event.institution_name,
      eventDate: event.event_date,
      duration: event.duration,
      instructor: event.instructor,
      workshopStatus: event.workshop_status,
      quizStatus: event.quiz_status,
      quizMode: event.quiz_mode,
      certificateStatus: event.certificate_status,
      totalQuestions: event.total_questions,
      quizDurationMinutes: event.quiz_duration_minutes,
      reviewReleased: Number(event.review_released) === 1,
      leaderboardFinalized: Number(event.leaderboard_finalized) === 1,
      registeredCount,
    },
    hasSubmitted: Boolean(submission),
    submission: submission || null,
    certificates,
    activePoll,
    liveQuestion,
    settings: getPublicSettings(),
  });
});

app.post('/api/student/poll-vote', requireStudent, (req, res) => {
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const { pollId, selectedOption } = req.body || {};
  const poll = db.prepare("SELECT * FROM live_polls WHERE poll_id = ? AND event_id = ? AND status = 'OPEN'").get(pollId, session.event_id) as Record<string, unknown> | undefined;
  if (!poll) return res.status(400).json({ error: 'This live poll is no longer open.' });

  const options: string[] = JSON.parse(String(poll.options_json || '[]'));
  if (!options.includes(selectedOption)) return res.status(400).json({ error: 'Invalid poll option.' });

  db.prepare(
    'INSERT OR REPLACE INTO poll_responses (poll_id, student_id, selected_option, response_time) VALUES (?, ?, ?, ?)'
  ).run(pollId, session.actor_id, selectedOption, istNow());

  void mirrorRowToGoogleSheets('PollResponses', [pollId, session.actor_id, selectedOption, istNow()]);
  res.json({ ok: true, selectedOption });
});

app.post('/api/student/live-answer', requireStudent, (req, res) => {
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const { questionId, selectedOption } = req.body || {};
  if (!['A', 'B', 'C', 'D'].includes(selectedOption)) {
    return res.status(400).json({ error: 'Invalid option.' });
  }
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(session.event_id) as Record<string, unknown> | undefined;
  if (!event || event.quiz_mode !== 'INSTRUCTOR' || event.quiz_status !== 'ACTIVE') {
    return res.status(403).json({ error: 'Live question answering is not active right now.' });
  }
  if (Number(event.reveal_active_answer) === 1) {
    return res.status(403).json({ error: 'The answer for this question has already been revealed.' });
  }
  db.prepare(
    'INSERT OR REPLACE INTO live_question_responses (event_id, student_id, question_id, selected_option, responded_at) VALUES (?, ?, ?, ?, ?)'
  ).run(session.event_id, session.actor_id, questionId, selectedOption, istNow());

  res.json({ ok: true, selectedOption });
});

// Mode 2 Independent Quiz: Start or Resume with server-authoritative deadline & shuffled order
app.post('/api/student/quiz/start', requireStudent, (req, res) => {
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(session.event_id) as Record<string, unknown> | undefined;
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (event.quiz_status !== 'ACTIVE') {
    return res.status(403).json({ error: 'Quiz is currently locked. Please wait for the instructor to start it.' });
  }

  const existingSub = db
    .prepare('SELECT submission_id FROM quiz_submissions WHERE student_id = ? AND event_id = ?')
    .get(session.actor_id, session.event_id);
  if (existingSub) {
    return res.status(409).json({ error: 'You have already submitted the quiz for this workshop.', alreadySubmitted: true });
  }

  let attempt = db
    .prepare('SELECT * FROM quiz_attempts WHERE student_id = ? AND event_id = ?')
    .get(session.actor_id, session.event_id) as Record<string, unknown> | undefined;

  if (!attempt) {
    // Load linked event questions; fallback to active question bank up to total_questions
    let linked = db
      .prepare(
        `SELECT q.question_id FROM event_questions eq
         JOIN questions q ON q.question_id = eq.question_id
         WHERE eq.event_id = ? AND q.status = 'ACTIVE'
         ORDER BY eq.display_order ASC`
      )
      .all(session.event_id) as Array<{ question_id: string }>;

    const targetTotal = Math.max(1, Number(event.total_questions || 15));
    if (linked.length < targetTotal) {
      const existingIds = new Set(linked.map((x) => x.question_id));
      const extras = db
        .prepare("SELECT question_id FROM questions WHERE status = 'ACTIVE'")
        .all() as Array<{ question_id: string }>;
      for (const ex of shuffleArray(extras)) {
        if (!existingIds.has(ex.question_id)) {
          linked.push(ex);
          existingIds.add(ex.question_id);
        }
        if (linked.length >= targetTotal) break;
      }
    }

    const qIds = shuffleArray(linked.slice(0, targetTotal).map((x) => x.question_id));
    const optionOrders: Record<string, string[]> = {};
    for (const qid of qIds) {
      optionOrders[qid] = shuffleArray(['A', 'B', 'C', 'D']);
    }

    const startedAt = Date.now();
    const durationMs = Number(event.quiz_duration_minutes || 10) * 60 * 1000;
    const deadlineAt = startedAt + durationMs;
    const attemptId = `ATT-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    db.prepare(`
      INSERT INTO quiz_attempts (
        attempt_id, student_id, event_id, question_order_json, option_orders_json,
        saved_answers_json, marked_review_json, started_at_ms, deadline_at_ms, status
      ) VALUES (?, ?, ?, ?, ?, '{}', '[]', ?, ?, 'IN_PROGRESS')
    `).run(attemptId, session.actor_id, session.event_id, JSON.stringify(qIds), JSON.stringify(optionOrders), startedAt, deadlineAt);

    attempt = db.prepare('SELECT * FROM quiz_attempts WHERE attempt_id = ?').get(attemptId) as Record<string, unknown>;
    logActivity(session.event_id, 'QUIZ_STARTED', session.actor_id, attemptId);
  }

  const qOrder: string[] = JSON.parse(String(attempt.question_order_json));
  const optionOrders: Record<string, string[]> = JSON.parse(String(attempt.option_orders_json));
  const savedAnswers: Record<string, string> = JSON.parse(String(attempt.saved_answers_json || '{}'));
  const markedReview: string[] = JSON.parse(String(attempt.marked_review_json || '[]'));

  // Fetch questions WITHOUT correct_option or explanations!
  const placeholders = qOrder.map(() => '?').join(',');
  const qRows = db
    .prepare(
      `SELECT question_id, category, question_en, question_hi,
              option_a_en, option_a_hi, option_b_en, option_b_hi,
              option_c_en, option_c_hi, option_d_en, option_d_hi,
              difficulty, marks
       FROM questions WHERE question_id IN (${placeholders})`
    )
    .all(...qOrder) as Array<Record<string, unknown>>;

  const qMap = new Map(qRows.map((r) => [String(r.question_id), r]));
  const orderedQuestions = qOrder
    .map((qid) => {
      const q = qMap.get(qid);
      if (!q) return null;
      const optMap: Record<string, { key: string; en: string; hi: string }> = {
        A: { key: 'A', en: String(q.option_a_en), hi: String(q.option_a_hi) },
        B: { key: 'B', en: String(q.option_b_en), hi: String(q.option_b_hi) },
        C: { key: 'C', en: String(q.option_c_en), hi: String(q.option_c_hi) },
        D: { key: 'D', en: String(q.option_d_en), hi: String(q.option_d_hi) },
      };
      const optOrder = optionOrders[qid] || ['A', 'B', 'C', 'D'];
      return {
        questionId: q.question_id,
        category: q.category,
        questionEn: q.question_en,
        questionHi: q.question_hi,
        difficulty: q.difficulty,
        marks: Number(event.marks_per_question || q.marks || 1),
        options: optOrder.map((k) => optMap[k]),
      };
    })
    .filter(Boolean);

  res.json({
    attemptId: attempt.attempt_id,
    serverNowMs: Date.now(),
    startedAtMs: Number(attempt.started_at_ms),
    deadlineAtMs: Number(attempt.deadline_at_ms),
    questionTimerSeconds: Number(event.question_timer_seconds || 45),
    negativeMarking: Number(event.negative_marking || 0),
    questions: orderedQuestions,
    savedAnswers,
    markedReview,
  });
});

app.post('/api/student/quiz/save', requireStudent, (req, res) => {
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const { answers, markedReview } = req.body || {};
  const attempt = db
    .prepare("SELECT * FROM quiz_attempts WHERE student_id = ? AND event_id = ? AND status = 'IN_PROGRESS'")
    .get(session.actor_id, session.event_id) as Record<string, unknown> | undefined;
  if (!attempt) return res.status(404).json({ error: 'No active quiz attempt found.' });

  const cleanAnswers: Record<string, string> = {};
  if (answers && typeof answers === 'object') {
    for (const [k, v] of Object.entries(answers)) {
      if (['A', 'B', 'C', 'D'].includes(String(v))) {
        cleanAnswers[String(k)] = String(v);
      }
    }
  }
  const cleanReview = Array.isArray(markedReview) ? markedReview.map(String).slice(0, 100) : [];

  db.prepare('UPDATE quiz_attempts SET saved_answers_json = ?, marked_review_json = ? WHERE attempt_id = ?').run(
    JSON.stringify(cleanAnswers),
    JSON.stringify(cleanReview),
    attempt.attempt_id
  );
  res.json({ ok: true, serverNowMs: Date.now() });
});

app.post('/api/student/quiz/submit', requireStudent, async (req, res) => {
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const { answers: submittedAnswers, idempotencyKey } = req.body || {};

  // Idempotent / duplicate submission guard
  const existingSub = db
    .prepare('SELECT * FROM quiz_submissions WHERE student_id = ? AND event_id = ?')
    .get(session.actor_id, session.event_id) as Record<string, unknown> | undefined;
  if (existingSub) {
    const existingCerts = db
      .prepare('SELECT * FROM certificates WHERE student_id = ? AND event_id = ?')
      .all(session.actor_id, session.event_id);
    return res.json({ alreadySubmitted: true, submission: existingSub, certificates: existingCerts });
  }

  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(session.event_id) as Record<string, unknown> | undefined;
  const student = db.prepare('SELECT * FROM students WHERE student_id = ?').get(session.actor_id) as Record<string, unknown> | undefined;
  const attempt = db
    .prepare('SELECT * FROM quiz_attempts WHERE student_id = ? AND event_id = ?')
    .get(session.actor_id, session.event_id) as Record<string, unknown> | undefined;

  if (!event || !student) return res.status(404).json({ error: 'Participant or event not found.' });

  // Support submitting Mode 1 (instructor-controlled) OR Mode 2 (independent)
  let qOrder: string[] = [];
  let answersMap: Record<string, string> = {};
  let startedAtMs = Date.now() - 60_000;
  let deadlineAtMs = Date.now() + 60_000;

  if (attempt) {
    qOrder = JSON.parse(String(attempt.question_order_json));
    const saved = JSON.parse(String(attempt.saved_answers_json || '{}'));
    answersMap = { ...saved, ...(submittedAnswers && typeof submittedAnswers === 'object' ? submittedAnswers : {}) };
    startedAtMs = Number(attempt.started_at_ms);
    deadlineAtMs = Number(attempt.deadline_at_ms);
  } else {
    // Mode 1 instructor-controlled submission compiled from live_question_responses
    const eqRows = db
      .prepare('SELECT question_id FROM event_questions WHERE event_id = ? ORDER BY display_order ASC')
      .all(session.event_id) as Array<{ question_id: string }>;
    qOrder = eqRows.map((r) => r.question_id);
    const liveAns = db
      .prepare('SELECT question_id, selected_option FROM live_question_responses WHERE event_id = ? AND student_id = ?')
      .all(session.event_id, session.actor_id) as Array<{ question_id: string; selected_option: string }>;
    liveAns.forEach((a) => { answersMap[a.question_id] = a.selected_option; });
  }

  if (qOrder.length === 0) return res.status(400).json({ error: 'No questions configured for this workshop.' });

  const nowMs = Date.now();
  // Server-authoritative elapsed time capped at quiz duration + 15s network grace
  const maxDurationSec = Number(event.quiz_duration_minutes || 10) * 60;
  const rawElapsedSec = Math.max(1, Math.round((Math.min(nowMs, deadlineAtMs + 15_000) - startedAtMs) / 1000));
  const timeTakenSec = Math.min(rawElapsedSec, maxDurationSec);

  const placeholders = qOrder.map(() => '?').join(',');
  const qRows = db
    .prepare(`SELECT question_id, correct_option, marks FROM questions WHERE question_id IN (${placeholders})`)
    .all(...qOrder) as Array<{ question_id: string; correct_option: string; marks: number }>;
  const qMap = new Map(qRows.map((q) => [q.question_id, q]));

  const marksPerQ = Number(event.marks_per_question || 1);
  const negMark = Number(event.negative_marking || 0);

  let attempted = 0;
  let correct = 0;
  let incorrect = 0;
  let obtainedMarks = 0;
  const totalMarks = qOrder.length * marksPerQ;

  const subId = `SUB-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const subTime = istNow();
  const startTimeFormatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(new Date(startedAtMs));

  const answerInserts: Array<[string, string, string, string, string, string, number, number]> = [];

  for (const qid of qOrder) {
    const q = qMap.get(qid);
    if (!q) continue;
    const rawSel = String(answersMap[qid] || '');
    const selected = ['A', 'B', 'C', 'D'].includes(rawSel) ? rawSel : '';
    let isCorrect = 0;
    let awarded = 0;
    if (selected) {
      attempted += 1;
      if (selected === q.correct_option) {
        isCorrect = 1;
        correct += 1;
        awarded = marksPerQ;
      } else {
        incorrect += 1;
        awarded = negMark > 0 ? -negMark : 0;
      }
      obtainedMarks += awarded;
    }
    answerInserts.push([subId, session.actor_id, session.event_id, qid, selected, q.correct_option, isCorrect, awarded]);
  }

  obtainedMarks = Math.max(0, Math.round(obtainedMarks * 100) / 100);
  const unattempted = qOrder.length - attempted;
  const percentage = totalMarks > 0 ? Math.round((obtainedMarks / totalMarks) * 10000) / 100 : 0;
  const perf = calculatePerformanceCategory(percentage);

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO quiz_submissions (
        submission_id, student_id, event_id, total_questions, attempted, correct,
        incorrect, unattempted, obtained_marks, total_marks, percentage, start_time,
        submission_time, submitted_at_ms, time_taken_seconds, rank_num, performance, idempotency_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `).run(
      subId, session.actor_id, session.event_id, qOrder.length, attempted, correct,
      incorrect, unattempted, obtainedMarks, totalMarks, percentage, startTimeFormatted,
      subTime, nowMs, timeTakenSec, perf.label, String(idempotencyKey || '')
    );

    const insAns = db.prepare(`
      INSERT INTO student_answers (
        submission_id, student_id, event_id, question_id, selected_option,
        correct_option, is_correct, marks_awarded
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const row of answerInserts) {
      insAns.run(...row);
    }

    if (attempt) {
      db.prepare("UPDATE quiz_attempts SET status = 'SUBMITTED' WHERE attempt_id = ?").run(attempt.attempt_id);
    }
  });
  tx();

  recomputeEventRanks(session.event_id);

  // Automatic server-side certificate eligibility issuance
  const issuedCerts: Record<string, unknown>[] = [];
  if (event.certificate_status !== 'HOLD') {
    issuedCerts.push(
      issueCertificateRecord(session.actor_id, session.event_id, String(student.full_name), 'Certificate of Participation')
    );
    const excellenceThreshold = Number(event.excellence_threshold || 80);
    if (percentage >= excellenceThreshold) {
      issuedCerts.push(
        issueCertificateRecord(session.actor_id, session.event_id, String(student.full_name), 'Certificate of Excellence')
      );
    }
  }

  logActivity(session.event_id, 'QUIZ_SUBMITTED', session.actor_id, `${obtainedMarks}/${totalMarks} (${percentage}%)`);
  const syncTasks: Promise<unknown>[] = [syncQuizResultRecordToGas(subId)];
  for (const cert of issuedCerts) {
    if (cert?.certificate_id) syncTasks.push(syncCertificateRecordToGas(String(cert.certificate_id)));
  }
  await waitUpTo(Promise.all(syncTasks), 3500);

  const finalSub = db.prepare('SELECT * FROM quiz_submissions WHERE submission_id = ?').get(subId);
  res.status(201).json({ submission: finalSub, certificates: issuedCerts });
});

app.get('/api/student/result', requireStudent, (req, res) => {
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const student = db.prepare('SELECT * FROM students WHERE student_id = ?').get(session.actor_id) as Record<string, unknown> | undefined;
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(session.event_id) as Record<string, unknown> | undefined;
  const submission = db
    .prepare('SELECT * FROM quiz_submissions WHERE student_id = ? AND event_id = ?')
    .get(session.actor_id, session.event_id) as Record<string, unknown> | undefined;

  if (!student || !event || !submission) {
    return res.status(404).json({ error: 'Quiz result not available yet.' });
  }

  // Server-side eligibility check for Top 3 Certificate of Achievement (only when leaderboard finalized)
  const leaderboardFinalized = Number(event.leaderboard_finalized) === 1;
  const rankNum = Number(submission.rank_num || 0);
  if (leaderboardFinalized && rankNum >= 1 && rankNum <= 3 && event.certificate_status !== 'HOLD') {
    issueCertificateRecord(session.actor_id, session.event_id, String(student.full_name), 'Certificate of Achievement');
  }
  if (event.certificate_status !== 'HOLD') {
    issueCertificateRecord(session.actor_id, session.event_id, String(student.full_name), 'Certificate of Participation');
    if (Number(submission.percentage) >= Number(event.excellence_threshold || 80)) {
      issueCertificateRecord(session.actor_id, session.event_id, String(student.full_name), 'Certificate of Excellence');
    }
  }

  const certificates = db
    .prepare('SELECT * FROM certificates WHERE student_id = ? AND event_id = ?')
    .all(session.actor_id, session.event_id) as Array<Record<string, unknown>>;

  const reviewReleased = Number(event.review_released) === 1;
  let answerReview: Array<Record<string, unknown>> = [];
  if (reviewReleased) {
    answerReview = db
      .prepare(
        `SELECT sa.question_id, sa.selected_option, sa.correct_option, sa.is_correct, sa.marks_awarded,
                q.category, q.question_en, q.question_hi,
                q.option_a_en, q.option_a_hi, q.option_b_en, q.option_b_hi,
                q.option_c_en, q.option_c_hi, q.option_d_en, q.option_d_hi,
                q.explanation_en, q.explanation_hi
         FROM student_answers sa
         JOIN questions q ON q.question_id = sa.question_id
         WHERE sa.submission_id = ?`
      )
      .all(submission.submission_id) as Array<Record<string, unknown>>;
  }

  const perfMeta = calculatePerformanceCategory(Number(submission.percentage));

  res.json({
    student: {
      studentId: student.student_id,
      fullName: student.full_name,
      institution: student.institution,
      mobileNumber: student.mobile_number,
      interestedCourse: student.interested_course,
    },
    event: {
      eventId: event.event_id,
      eventName: event.event_name,
      institutionName: event.institution_name,
      eventDate: event.event_date,
      duration: event.duration,
      instructor: event.instructor,
      leaderboardFinalized,
      reviewReleased,
      certificateStatus: event.certificate_status,
    },
    submission: {
      ...submission,
      rankDisplay: leaderboardFinalized ? rankNum : null,
      performanceLabelHi: perfMeta.labelHi,
      feedbackEn: perfMeta.feedbackEn,
      feedbackHi: perfMeta.feedbackHi,
    },
    certificates,
    answerReview,
    settings: getPublicSettings(),
  });
});

app.post('/api/student/certificate/download-log', requireStudent, (req, res) => {
  const session = (req as Request & { studentSession: SessionRow }).studentSession;
  const { certificateId } = req.body || {};
  const cert = db
    .prepare('SELECT * FROM certificates WHERE certificate_id = ? AND student_id = ?')
    .get(certificateId, session.actor_id) as Record<string, unknown> | undefined;
  if (!cert) return res.status(404).json({ error: 'Certificate not found.' });
  if (cert.certificate_status !== 'VALID') {
    return res.status(403).json({ error: 'This certificate has been revoked and cannot be downloaded.' });
  }

  const now = istNow();
  db.prepare(
    'UPDATE certificates SET download_request_count = download_request_count + 1, last_download_request = ? WHERE certificate_id = ?'
  ).run(now, certificateId);
  logActivity(session.event_id, 'CERTIFICATE_DOWNLOAD_REQUESTED', session.actor_id, String(certificateId));

  const updated = db.prepare('SELECT * FROM certificates WHERE certificate_id = ?').get(certificateId);
  syncCertificateRecordToGas(String(certificateId));
  res.json({ ok: true, certificate: updated });
});

// ============================================================
// ADMIN AUTHENTICATION (First-Run Claim or process.env.ADMIN_PASSWORD)
// ============================================================

function getAdminAuthConfig() {
  const envPass = (process.env.ADMIN_PASSWORD || '').trim();
  const dbRow = db
    .prepare("SELECT setting_value FROM settings WHERE setting_key = 'adminPasswordHash'")
    .get() as { setting_value: string } | undefined;
  return {
    hasEnvPassword: envPass.length > 0,
    envPass,
    dbHash: dbRow?.setting_value || '',
    isConfigured: envPass.length > 0 || Boolean(dbRow?.setting_value),
  };
}

function timingSafeStringEqual(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function verifyPasswordAgainstGoogleSheets(
  password: string,
  overrideUrl?: string
): Promise<{ checked: boolean; hasSheetPassword: boolean; valid: boolean; error?: string }> {
  const { webhookUrl } = getGasWebhookConfig(overrideUrl);
  if (!webhookUrl || !isAllowedGasWebhookUrl(webhookUrl)) {
    return { checked: false, hasSheetPassword: false, valid: false };
  }
  try {
    const res = await callGasWebhook<{
      ok: boolean;
      valid?: boolean;
      hasSheetPassword?: boolean;
    }>({ action: 'VERIFY_ADMIN_SHEET_PASSWORD', password }, { timeoutMs: 10000, overrideUrl });
    return {
      checked: true,
      hasSheetPassword: Boolean(res.hasSheetPassword),
      valid: Boolean(res.valid),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    // Backwards compatibility with older deployed Code.gs that only has READ_SHEET
    if (/unsupported action|unknown action/i.test(msg)) {
      try {
        const sheetRes = await callGasWebhook<{ ok: boolean; rows?: string[][] }>(
          { action: 'READ_SHEET', sheetName: 'Settings' },
          { timeoutMs: 10000, overrideUrl }
        );
        const rows = Array.isArray(sheetRes.rows) ? sheetRes.rows : [];
        for (let i = 1; i < rows.length; i++) {
          const key = String(rows[i]?.[0] || '').trim().toLowerCase();
          if (key === 'adminpassword' || key === 'admin_password' || key === 'password') {
            const sheetVal = String(rows[i]?.[1] || '').trim();
            if (sheetVal) {
              return {
                checked: true,
                hasSheetPassword: true,
                valid: timingSafeStringEqual(password, sheetVal),
              };
            }
          }
        }
        return { checked: true, hasSheetPassword: false, valid: false };
      } catch (readErr) {
        return {
          checked: false,
          hasSheetPassword: false,
          valid: false,
          error: readErr instanceof Error ? readErr.message : 'Unable to read Settings tab from Google Sheets.',
        };
      }
    }
    return { checked: false, hasSheetPassword: false, valid: false, error: msg };
  }
}

app.get('/api/admin/auth/status', (_req, res) => {
  const cfg = getAdminAuthConfig();
  const { webhookUrl } = getGasWebhookConfig();
  const googleSheetsConnected = Boolean(webhookUrl && isAllowedGasWebhookUrl(webhookUrl));
  res.json({
    isConfigured: cfg.isConfigured || googleSheetsConnected,
    usingEnvSecret: cfg.hasEnvPassword,
    googleSheetsConnected,
  });
});

// One-time bootstrap route when ADMIN_PASSWORD is unset and no admin hash exists yet
app.post('/api/admin/auth/setup', rateLimit('admin-setup', 8, 60_000), (req, res) => {
  const cfg = getAdminAuthConfig();
  if (cfg.isConfigured) {
    return res.status(409).json({ error: 'Admin password is already configured. Please sign in.' });
  }
  const password = String(req.body?.password || '');
  if (password.length < 8) {
    return res.status(400).json({ error: 'Please choose an admin password of at least 8 characters.' });
  }
  const hash = hashPasswordScrypt(password);
  const result = db
    .prepare("INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES ('adminPasswordHash', ?)")
    .run(hash);
  if (result.changes === 0) {
    return res.status(409).json({ error: 'Admin password was already claimed.' });
  }
  const token = createSessionToken('ADMIN', 'ADMIN', '', 12);
  logActivity('', 'ADMIN_PASSWORD_CLAIMED', 'ADMIN', 'First-run admin setup completed');
  res.status(201).json({ token });
});

app.post('/api/admin/auth/login', rateLimit('admin-login', 10, 60_000), async (req, res) => {
  const cfg = getAdminAuthConfig();
  const password = String(req.body?.password || '');
  const suppliedGasUrl = String(req.body?.gasWebhookUrl || '').trim();

  if (suppliedGasUrl && !isAllowedGasWebhookUrl(suppliedGasUrl)) {
    return res.status(400).json({
      error: 'Google Apps Script URL must start with https://script.google.com/ or https://script.googleusercontent.com/.',
    });
  }

  const { webhookUrl } = getGasWebhookConfig(suppliedGasUrl || undefined);
  const hasGas = Boolean(webhookUrl && isAllowedGasWebhookUrl(webhookUrl));

  if (!cfg.isConfigured && !hasGas) {
    return res.status(400).json({
      error: 'Please complete first-run admin password setup or enter your Google Apps Script URL to verify from Google Sheets.',
    });
  }

  // 1. Primary: Fetch & verify admin password directly from connected Google Sheet (Settings -> AdminPassword)
  if (hasGas) {
    const sheetCheck = await verifyPasswordAgainstGoogleSheets(password, suppliedGasUrl || undefined);
    if (sheetCheck.checked && sheetCheck.hasSheetPassword) {
      if (!sheetCheck.valid) {
        return res.status(401).json({
          error: 'Invalid admin password. Please enter the AdminPassword saved in your Google Sheet Settings tab.',
        });
      }
      // Cache verified password hash locally & persist supplied GAS URL if newly connected
      db.prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)').run(
        'adminPasswordHash',
        hashPasswordScrypt(password)
      );
      if (suppliedGasUrl) {
        db.prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)').run(
          'gasWebhookUrl',
          suppliedGasUrl
        );
      }
      const token = createSessionToken('ADMIN', 'ADMIN', '', 12);
      logActivity('', 'ADMIN_LOGIN', 'ADMIN', 'Admin signed in via Google Sheets password');
      return res.json({ token, authSource: 'google_sheets' });
    }
    if (suppliedGasUrl && sheetCheck.error) {
      return res.status(400).json({
        error: `Could not reach Google Sheets to verify password: ${sheetCheck.error}`,
      });
    }
    if (suppliedGasUrl && sheetCheck.checked && !sheetCheck.hasSheetPassword && !cfg.isConfigured) {
      return res.status(400).json({
        error: 'No "AdminPassword" row was found in your Google Sheet Settings tab. Add a row with SettingKey = AdminPassword and SettingValue = your password, then try again.',
      });
    }
  }

  // 2. Fallback: Server env secret or locally stored scrypt hash
  let valid = false;
  if (cfg.hasEnvPassword) {
    valid = timingSafeStringEqual(password, cfg.envPass);
  } else if (cfg.dbHash) {
    valid = verifyPasswordScrypt(password, cfg.dbHash);
  }
  if (!valid) {
    return res.status(401).json({ error: 'Invalid admin password.' });
  }
  const token = createSessionToken('ADMIN', 'ADMIN', '', 12);
  logActivity('', 'ADMIN_LOGIN', 'ADMIN', 'Admin signed in');
  res.json({ token, authSource: 'local' });
});

app.post('/api/admin/auth/logout', requireAdmin, (req, res) => {
  const hash = sha256(getBearerToken(req));
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash);
  res.json({ ok: true });
});

// ============================================================
// ADMIN PROTECTED ENDPOINTS
// ============================================================

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const totalEvents = (db.prepare('SELECT COUNT(*) as c FROM events').get() as { c: number }).c;
  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const activeParticipants = (
    db.prepare("SELECT COUNT(*) as c FROM sessions WHERE role = 'STUDENT' AND expires_at_ms > ?").get(Date.now()) as { c: number }
  ).c;
  const quizSubmissions = (db.prepare('SELECT COUNT(*) as c FROM quiz_submissions').get() as { c: number }).c;
  const certificatesIssued = (db.prepare('SELECT COUNT(*) as c FROM certificates').get() as { c: number }).c;
  const certDownloads = (
    db.prepare('SELECT COALESCE(SUM(download_request_count), 0) as c FROM certificates').get() as { c: number }
  ).c;
  const scoreAgg = db
    .prepare('SELECT COALESCE(AVG(percentage), 0) as avgPct, COALESCE(MAX(percentage), 0) as maxPct FROM quiz_submissions')
    .get() as { avgPct: number; maxPct: number };
  const admissionEnquiries = (db.prepare('SELECT COUNT(*) as c FROM admission_leads').get() as { c: number }).c;
  const demoBookings = (
    db.prepare("SELECT COUNT(*) as c FROM admission_leads WHERE demo_class_date != ''").get() as { c: number }
  ).c;
  const admissionConversions = (
    db.prepare("SELECT COUNT(*) as c FROM admission_leads WHERE lead_status = 'CONVERTED'").get() as { c: number }
  ).c;

  // Analytics datasets for all 6 requested Chart.js charts
  const eventParticipation = db
    .prepare(
      `SELECT e.event_id, e.event_name, e.institution_name,
              (SELECT COUNT(*) FROM students s WHERE s.event_id = e.event_id) as students,
              (SELECT COUNT(*) FROM quiz_submissions q WHERE q.event_id = e.event_id) as submissions
       FROM events e ORDER BY e.created_at DESC`
    )
    .all();

  const courseInterest = db
    .prepare(
      `SELECT interested_course as course, COUNT(*) as count
       FROM students GROUP BY interested_course ORDER BY count DESC`
    )
    .all();

  const scoreBands = db
    .prepare(
      `SELECT
         SUM(CASE WHEN percentage >= 90 THEN 1 ELSE 0 END) as band90,
         SUM(CASE WHEN percentage >= 75 AND percentage < 90 THEN 1 ELSE 0 END) as band75,
         SUM(CASE WHEN percentage >= 60 AND percentage < 75 THEN 1 ELSE 0 END) as band60,
         SUM(CASE WHEN percentage >= 40 AND percentage < 60 THEN 1 ELSE 0 END) as band40,
         SUM(CASE WHEN percentage < 40 THEN 1 ELSE 0 END) as bandBelow40
       FROM quiz_submissions`
    )
    .get();

  const registrationTrends = db
    .prepare(
      `SELECT substr(registration_time, 1, 10) as day, COUNT(*) as count
       FROM students GROUP BY day ORDER BY day ASC LIMIT 14`
    )
    .all();

  const institutionPerformance = db
    .prepare(
      `SELECT e.institution_name as institution,
              ROUND(COALESCE(AVG(q.percentage), 0), 1) as avgPercentage,
              COUNT(q.submission_id) as submissions
       FROM events e
       LEFT JOIN quiz_submissions q ON q.event_id = e.event_id
       GROUP BY e.institution_name`
    )
    .all();

  const leadStatuses = db
    .prepare('SELECT lead_status as status, COUNT(*) as count FROM admission_leads GROUP BY lead_status')
    .all();

  const recentLogs = db.prepare('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 20').all();

  res.json({
    kpis: {
      totalEvents,
      totalStudents,
      activeParticipants,
      quizSubmissions,
      certificatesIssued,
      certDownloads,
      averageScore: Math.round(scoreAgg.avgPct * 10) / 10,
      highestScore: Math.round(scoreAgg.maxPct * 10) / 10,
      admissionEnquiries,
      demoBookings,
      admissionConversions,
    },
    charts: {
      eventParticipation,
      courseInterest,
      scoreBands,
      registrationTrends,
      institutionPerformance,
      leadStatuses,
    },
    recentLogs,
  });
});

// Events CRUD + Duplicate + Live Controls
app.get('/api/admin/events', requireAdmin, async (_req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const rows = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM students s WHERE s.event_id = e.event_id) as student_count,
              (SELECT COUNT(*) FROM quiz_submissions q WHERE q.event_id = e.event_id) as submission_count,
              (SELECT COUNT(*) FROM event_questions eq WHERE eq.event_id = e.event_id) as linked_question_count
       FROM events e ORDER BY e.created_at DESC`
    )
    .all();
  res.json({ events: rows });
});

app.post('/api/admin/events', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const eventId = String(b.eventId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const eventName = String(b.eventName || '').trim();
  const institutionName = String(b.institutionName || '').trim();
  const eventDate = String(b.eventDate || istDateOnly()).trim();
  const duration = String(b.duration ?? '').trim();
  const instructor = String(b.instructor || 'Satya Kasaudhan').trim();

  if (!eventId || !eventName || !institutionName) {
    return res.status(400).json({ error: 'Event ID, Workshop Title, and Institution Name are required.' });
  }
  const exists = db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(eventId);
  if (exists) return res.status(409).json({ error: 'An event with this Event ID already exists.' });

  const now = istNow();
  db.prepare(`
    INSERT INTO events (
      event_id, event_name, institution_name, event_date, duration, instructor,
      registration_status, workshop_status, quiz_status, certificate_status,
      quiz_mode, total_questions, marks_per_question, negative_marking,
      passing_percentage, quiz_duration_minutes, question_timer_seconds,
      certificate_type, excellence_threshold, minor_consent_required, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', 'UPCOMING', 'LOCKED', 'AUTO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventId, eventName, institutionName, eventDate, duration, instructor,
    b.quizMode === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'INDEPENDENT',
    Number(b.totalQuestions || 15),
    Number(b.marksPerQuestion || 1),
    Number(b.negativeMarking || 0),
    Number(b.passingPercentage || 40),
    Number(b.quizDurationMinutes || 10),
    Number(b.questionTimerSeconds || 45),
    String(b.certificateType || 'Participation'),
    Number(b.excellenceThreshold || 80),
    b.minorConsentRequired ? 1 : 0,
    now
  );

  // Set newly created event as active landing default
  db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('defaultEventId', ?)").run(eventId);

  // Auto-link 15 default active questions
  const defaultQs = db.prepare("SELECT question_id FROM questions WHERE status = 'ACTIVE' LIMIT ?").all(Number(b.totalQuestions || 15)) as Array<{ question_id: string }>;
  const insEQ = db.prepare('INSERT OR IGNORE INTO event_questions (event_id, question_id, display_order, time_limit, release_status) VALUES (?, ?, ?, 45, \'LOCKED\')');
  defaultQs.forEach((q, idx) => insEQ.run(eventId, q.question_id, idx + 1));

  logActivity(eventId, 'EVENT_CREATED', 'ADMIN', `${eventName} @ ${institutionName}`);
  await waitUpTo(
    Promise.all([
      mirrorRowToGoogleSheets('Events', [
        eventId, eventName, institutionName, eventDate, duration, instructor, 'OPEN', 'UPCOMING', 'LOCKED', 'AUTO', now,
      ]),
      syncUpsertToGas('Settings', 'SettingKey', 'defaultEventId', ['defaultEventId', eventId]),
    ]),
    3500
  );

  res.status(201).json({ event: db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId) });
});

app.post('/api/admin/events/:eventId/duplicate', requireAdmin, (req, res) => {
  const source = db.prepare('SELECT * FROM events WHERE event_id = ?').get(req.params.eventId) as Record<string, unknown> | undefined;
  if (!source) return res.status(404).json({ error: 'Source event not found.' });

  const newEventId = String(req.body?.newEventId || `${source.event_id}-COPY-${crypto.randomInt(10, 99)}`)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(newEventId)) {
    return res.status(409).json({ error: 'Target Event ID already exists.' });
  }

  const now = istNow();
  db.prepare(`
    INSERT INTO events (
      event_id, event_name, institution_name, event_date, duration, instructor,
      registration_status, workshop_status, quiz_status, certificate_status,
      quiz_mode, total_questions, marks_per_question, negative_marking,
      passing_percentage, quiz_duration_minutes, question_timer_seconds,
      certificate_type, excellence_threshold, minor_consent_required, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', 'UPCOMING', 'LOCKED', 'AUTO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newEventId,
    String(req.body?.eventName || source.event_name),
    String(req.body?.institutionName || source.institution_name),
    String(req.body?.eventDate || istDateOnly()),
    String(source.duration),
    String(source.instructor),
    String(source.quiz_mode),
    Number(source.total_questions),
    Number(source.marks_per_question),
    Number(source.negative_marking),
    Number(source.passing_percentage),
    Number(source.quiz_duration_minutes),
    Number(source.question_timer_seconds),
    String(source.certificate_type),
    Number(source.excellence_threshold),
    Number(source.minor_consent_required),
    now
  );

  // Copy event questions
  const srcQs = db.prepare('SELECT question_id, display_order, time_limit FROM event_questions WHERE event_id = ?').all(source.event_id) as Array<{ question_id: string; display_order: number; time_limit: number }>;
  const ins = db.prepare("INSERT OR IGNORE INTO event_questions (event_id, question_id, display_order, time_limit, release_status) VALUES (?, ?, ?, ?, 'LOCKED')");
  srcQs.forEach((q) => ins.run(newEventId, q.question_id, q.display_order, q.time_limit));

  logActivity(newEventId, 'EVENT_DUPLICATED', 'ADMIN', `Duplicated from ${source.event_id}`);
  res.status(201).json({ event: db.prepare('SELECT * FROM events WHERE event_id = ?').get(newEventId) });
});

app.patch('/api/admin/events/:eventId', requireAdmin, async (req, res) => {
  const eventId = req.params.eventId;
  const existing = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Event not found.' });

  const allowedMap: Record<string, string> = {
    eventName: 'event_name',
    institutionName: 'institution_name',
    eventDate: 'event_date',
    duration: 'duration',
    instructor: 'instructor',
    registrationStatus: 'registration_status',
    workshopStatus: 'workshop_status',
    quizStatus: 'quiz_status',
    certificateStatus: 'certificate_status',
    quizMode: 'quiz_mode',
    totalQuestions: 'total_questions',
    marksPerQuestion: 'marks_per_question',
    negativeMarking: 'negative_marking',
    passingPercentage: 'passing_percentage',
    quizDurationMinutes: 'quiz_duration_minutes',
    questionTimerSeconds: 'question_timer_seconds',
    certificateType: 'certificate_type',
    excellenceThreshold: 'excellence_threshold',
    reviewReleased: 'review_released',
    leaderboardFinalized: 'leaderboard_finalized',
    minorConsentRequired: 'minor_consent_required',
    activeQuestionOrder: 'active_question_order',
    revealActiveAnswer: 'reveal_active_answer',
    presenterSlide: 'presenter_slide',
    countdownEndIso: 'countdown_end_iso',
    isArchived: 'is_archived',
  };

  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, col] of Object.entries(allowedMap)) {
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, key)) {
      let val = req.body[key];
      if (typeof val === 'boolean') val = val ? 1 : 0;
      sets.push(`${col} = ?`);
      params.push(val);
    }
  }
  if (sets.length > 0) {
    params.push(eventId);
    db.prepare(`UPDATE events SET ${sets.join(', ')} WHERE event_id = ?`).run(...params);
  }

  // If leaderboard just finalized, recompute ranks and auto-issue Top 3 Achievement certificates
  if (req.body?.leaderboardFinalized === true || req.body?.leaderboardFinalized === 1) {
    recomputeEventRanks(eventId);
    const top3 = db
      .prepare(
        `SELECT q.student_id, s.full_name FROM quiz_submissions q
         JOIN students s ON s.student_id = q.student_id
         WHERE q.event_id = ? AND q.rank_num <= 3`
      )
      .all(eventId) as Array<{ student_id: string; full_name: string }>;
    for (const winner of top3) {
      const cert = issueCertificateRecord(winner.student_id, eventId, winner.full_name, 'Certificate of Achievement');
      if (cert?.certificate_id) void syncCertificateRecordToGas(String(cert.certificate_id));
    }
  }

  // Auto-set defaultEventId if explicitly requested OR when event goes LIVE
  const becameDefault = Boolean(req.body?.makeDefault) || req.body?.workshopStatus === 'LIVE';
  if (becameDefault) {
    db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('defaultEventId', ?)").run(eventId);
  }

  if (sets.length === 0 && !becameDefault) {
    return res.json({ event: existing });
  }

  const updatedEv = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId) as Record<string, unknown>;
  const syncTasks: Promise<unknown>[] = [];
  if (updatedEv) {
    syncTasks.push(
      syncUpsertToGas('Events', 'EventID', eventId, [
        updatedEv.event_id, updatedEv.event_name, updatedEv.institution_name, updatedEv.event_date,
        updatedEv.duration, updatedEv.instructor, updatedEv.registration_status, updatedEv.workshop_status,
        updatedEv.quiz_status, updatedEv.certificate_status, updatedEv.created_at,
      ])
    );
  }
  if (becameDefault) {
    syncTasks.push(syncUpsertToGas('Settings', 'SettingKey', 'defaultEventId', ['defaultEventId', eventId]));
  }
  await waitUpTo(Promise.all(syncTasks), 3500);

  logActivity(eventId, 'EVENT_UPDATED', 'ADMIN', Object.keys(req.body || {}).join(', '));
  res.json({ event: updatedEv });
});

app.delete('/api/admin/events/:eventId', requireAdmin, (req, res) => {
  const eventId = req.params.eventId;
  const existing = db.prepare('SELECT event_name FROM events WHERE event_id = ?').get(eventId) as { event_name: string } | undefined;
  if (!existing) return res.status(404).json({ error: 'Event not found.' });

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM live_question_responses WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM sessions WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM events WHERE event_id = ?').run(eventId);
    const nextEv = db.prepare('SELECT event_id FROM events WHERE is_archived = 0 ORDER BY created_at DESC LIMIT 1').get() as { event_id: string } | undefined;
    db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('defaultEventId', ?)").run(nextEv?.event_id || '');
  });
  tx();
  void syncDeleteFromGas('Events', 'EventID', eventId);
  void syncDeleteFromGas('Students', 'EventID', eventId);
  void syncDeleteFromGas('QuizSubmissions', 'EventID', eventId);
  void syncDeleteFromGas('Certificates', 'EventID', eventId);
  logActivity(eventId, 'EVENT_DELETED', 'ADMIN', existing.event_name);
  res.json({ ok: true });
});

// Live Polls Management
app.get('/api/admin/polls/:eventId', requireAdmin, async (req, res) => {
  await awaitFreshGasPullIfNeeded(3000);
  const polls = db.prepare('SELECT * FROM live_polls WHERE event_id = ? ORDER BY start_time DESC').all(req.params.eventId) as Array<Record<string, unknown>>;
  const enriched = polls.map((p) => {
    const opts: string[] = JSON.parse(String(p.options_json || '[]'));
    const counts = db
      .prepare('SELECT selected_option, COUNT(*) as c FROM poll_responses WHERE poll_id = ? GROUP BY selected_option')
      .all(p.poll_id) as Array<{ selected_option: string; c: number }>;
    const map = new Map(counts.map((c) => [c.selected_option, c.c]));
    return {
      ...p,
      options: opts.map((label) => ({ label, count: map.get(label) || 0 })),
      totalVotes: counts.reduce((acc, c) => acc + c.c, 0),
    };
  });
  res.json({ polls: enriched });
});

app.post('/api/admin/polls', requireAdmin, (req, res) => {
  const { eventId, question, options } = req.body || {};
  const cleanOpts = Array.isArray(options) ? options.map((o: unknown) => String(o).trim()).filter(Boolean) : [];
  if (!eventId || !question || cleanOpts.length < 2) {
    return res.status(400).json({ error: 'Event, poll question, and at least 2 options are required.' });
  }
  // Close any previous open poll for this event
  db.prepare("UPDATE live_polls SET status = 'CLOSED', end_time = ? WHERE event_id = ? AND status = 'OPEN'").run(istNow(), eventId);

  const pollId = `POLL-${Date.now()}`;
  const now = istNow();
  db.prepare(
    "INSERT INTO live_polls (poll_id, event_id, poll_question, options_json, status, start_time, end_time) VALUES (?, ?, ?, ?, 'OPEN', ?, '')"
  ).run(pollId, eventId, String(question).trim(), JSON.stringify(cleanOpts), now);

  db.prepare("UPDATE events SET presenter_slide = 'POLL' WHERE event_id = ?").run(eventId);
  logActivity(eventId, 'POLL_LAUNCHED', 'ADMIN', String(question).trim());
  void mirrorRowToGoogleSheets('LivePolls', [pollId, eventId, question, cleanOpts.join(' | '), 'OPEN', now, '']);
  res.status(201).json({ pollId });
});

app.post('/api/admin/polls/:pollId/close', requireAdmin, (req, res) => {
  db.prepare("UPDATE live_polls SET status = 'CLOSED', end_time = ? WHERE poll_id = ?").run(istNow(), req.params.pollId);
  res.json({ ok: true });
});

app.delete('/api/admin/polls/:pollId', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM live_polls WHERE poll_id = ?').run(req.params.pollId);
  logActivity('', 'POLL_DELETED', 'ADMIN', req.params.pollId);
  res.json({ ok: true });
});

// Students Management
app.get('/api/admin/students', requireAdmin, async (req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const eventId = typeof req.query.eventId === 'string' ? req.query.eventId.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const rows = eventId
    ? (db.prepare(`
        SELECT s.*, q.obtained_marks, q.total_marks, q.percentage, q.rank_num, q.performance,
               (SELECT COUNT(*) FROM certificates c WHERE c.student_id = s.student_id) as cert_count
        FROM students s
        LEFT JOIN quiz_submissions q ON q.student_id = s.student_id AND q.event_id = s.event_id
        WHERE s.event_id = ?
        ORDER BY s.registration_time DESC
      `).all(eventId) as Array<Record<string, unknown>>)
    : (db.prepare(`
        SELECT s.*, q.obtained_marks, q.total_marks, q.percentage, q.rank_num, q.performance,
               (SELECT COUNT(*) FROM certificates c WHERE c.student_id = s.student_id) as cert_count
        FROM students s
        LEFT JOIN quiz_submissions q ON q.student_id = s.student_id AND q.event_id = s.event_id
        ORDER BY s.registration_time DESC
      `).all() as Array<Record<string, unknown>>);

  const filtered = search
    ? rows.filter((r) =>
        [r.student_id, r.full_name, r.mobile_number, r.institution, r.course, r.interested_course]
          .map((v) => String(v || '').toLowerCase())
          .some((v) => v.includes(search))
      )
    : rows;

  res.json({ students: filtered });
});

app.post('/api/admin/students', requireAdmin, (req, res) => {
  const b = req.body || {};
  const eventId = String(b.eventId || '').trim();
  const fullName = String(b.fullName || '').trim().replace(/\s+/g, ' ');
  const mobile = validateIndianMobile(b.mobileNumber);
  const institution = String(b.institution || '').trim().slice(0, 160);
  const course = String(b.course || '').trim().slice(0, 100);
  const semester = String(b.semester || '').trim().slice(0, 60);

  if (!eventId || fullName.length < 2 || !mobile || !institution || !course || !semester) {
    return res.status(400).json({ error: 'Event, full name, valid 10-digit Indian mobile, institution, course, and semester are required.' });
  }
  const eventExists = db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(eventId);
  if (!eventExists) return res.status(404).json({ error: 'Selected workshop event does not exist.' });
  const dup = db.prepare('SELECT student_id FROM students WHERE event_id = ? AND mobile_number = ?').get(eventId, mobile);
  if (dup) return res.status(409).json({ error: 'This mobile number is already registered in this event.' });

  const studentId = generateNextStudentId();
  const recoveryCode = String(crypto.randomInt(100000, 999999));
  const regTime = istNow();

  db.prepare(`
    INSERT INTO students (
      student_id, event_id, full_name, mobile_number, email, institution,
      course, semester, city, interested_course, career_interest, knowledge_level,
      registration_time, privacy_consent, marketing_consent, guardian_consent,
      guardian_name, recovery_code_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, '', ?)
  `).run(
    studentId, eventId, fullName, mobile,
    String(b.email || '').trim().slice(0, 120),
    institution, course, semester,
    String(b.city || '').trim().slice(0, 100),
    String(b.interestedCourse || 'Not Decided').trim().slice(0, 80),
    String(b.careerInterest || '').trim().slice(0, 120),
    String(b.knowledgeLevel || 'Beginner').trim().slice(0, 40),
    regTime, b.marketingConsent ? 1 : 0, sha256(`${studentId}:${recoveryCode}`)
  );

  logActivity(eventId, 'STUDENT_CREATED_ADMIN', 'ADMIN', `${studentId} (${fullName})`);
  syncStudentRecordToGas(studentId);
  res.status(201).json({ studentId, recoveryCode });
});

app.patch('/api/admin/students/:studentId', requireAdmin, (req, res) => {
  const sid = req.params.studentId;
  const existing = db.prepare('SELECT * FROM students WHERE student_id = ?').get(sid) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Student not found.' });

  const b = req.body || {};
  const fullName = b.fullName !== undefined ? String(b.fullName).trim() : String(existing.full_name);
  if (fullName.length < 2) return res.status(400).json({ error: 'Valid student name required.' });

  let mobile = String(existing.mobile_number);
  if (b.mobileNumber !== undefined && String(b.mobileNumber).trim() !== '') {
    const valid = validateIndianMobile(b.mobileNumber);
    if (!valid) return res.status(400).json({ error: 'Invalid 10-digit Indian mobile number.' });
    const conflict = db
      .prepare('SELECT student_id FROM students WHERE event_id = ? AND mobile_number = ? AND student_id != ?')
      .get(existing.event_id, valid, sid);
    if (conflict) {
      return res.status(409).json({ error: 'Another student in this workshop is already registered with this mobile number.' });
    }
    mobile = valid;
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE students
      SET full_name = ?, mobile_number = ?, email = ?, institution = ?, course = ?,
          semester = ?, city = ?, interested_course = ?, knowledge_level = ?
      WHERE student_id = ?
    `).run(
      fullName,
      mobile,
      b.email !== undefined ? String(b.email).trim() : String(existing.email || ''),
      b.institution !== undefined ? String(b.institution).trim() : String(existing.institution),
      b.course !== undefined ? String(b.course).trim() : String(existing.course),
      b.semester !== undefined ? String(b.semester).trim() : String(existing.semester),
      b.city !== undefined ? String(b.city).trim() : String(existing.city || ''),
      b.interestedCourse !== undefined ? String(b.interestedCourse).trim() : String(existing.interested_course || 'Not Decided'),
      b.knowledgeLevel !== undefined ? String(b.knowledgeLevel).trim() : String(existing.knowledge_level || 'Beginner'),
      sid
    );
    db.prepare('UPDATE certificates SET student_name = ? WHERE student_id = ?').run(fullName, sid);
  });
  tx();
  syncStudentRecordToGas(sid);
  const stuCerts = db.prepare('SELECT certificate_id FROM certificates WHERE student_id = ?').all(sid) as Array<{ certificate_id: string }>;
  stuCerts.forEach((c) => syncCertificateRecordToGas(c.certificate_id));
  logActivity(String(existing.event_id), 'STUDENT_UPDATED', 'ADMIN', `${sid} -> ${fullName}`);
  res.json({ ok: true });
});

app.delete('/api/admin/students/:studentId', requireAdmin, (req, res) => {
  const sid = req.params.studentId;
  const student = db.prepare('SELECT event_id, full_name FROM students WHERE student_id = ?').get(sid) as { event_id: string; full_name: string } | undefined;
  if (!student) return res.status(404).json({ error: 'Student not found.' });

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM sessions WHERE actor_id = ?').run(sid);
    db.prepare('DELETE FROM live_question_responses WHERE student_id = ?').run(sid);
    db.prepare('DELETE FROM poll_responses WHERE student_id = ?').run(sid);
    db.prepare('DELETE FROM students WHERE student_id = ?').run(sid);
  });
  tx();
  recomputeEventRanks(student.event_id);
  void syncDeleteFromGas('Students', 'StudentID', sid);
  void syncDeleteFromGas('QuizSubmissions', 'StudentID', sid);
  void syncDeleteFromGas('Certificates', 'StudentID', sid);
  logActivity(student.event_id, 'STUDENT_DELETED', 'ADMIN', `${sid} (${student.full_name})`);
  res.json({ ok: true });
});

app.post('/api/admin/students/:studentId/reset-quiz', requireAdmin, (req, res) => {
  const sid = req.params.studentId;
  const student = db.prepare('SELECT event_id FROM students WHERE student_id = ?').get(sid) as { event_id: string } | undefined;
  if (!student) return res.status(404).json({ error: 'Student not found.' });

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM student_answers WHERE student_id = ? AND event_id = ?').run(sid, student.event_id);
    db.prepare('DELETE FROM quiz_submissions WHERE student_id = ? AND event_id = ?').run(sid, student.event_id);
    db.prepare('DELETE FROM quiz_attempts WHERE student_id = ? AND event_id = ?').run(sid, student.event_id);
    db.prepare('DELETE FROM live_question_responses WHERE student_id = ? AND event_id = ?').run(sid, student.event_id);
  });
  tx();
  recomputeEventRanks(student.event_id);
  void syncDeleteFromGas('QuizSubmissions', 'StudentID', sid);
  logActivity(student.event_id, 'QUIZ_ATTEMPT_RESET', 'ADMIN', sid);
  res.json({ ok: true });
});

// Question Bank CRUD + Bulk CSV Import + Event Assignment
app.get('/api/admin/questions', requireAdmin, (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const eventId = typeof req.query.eventId === 'string' ? req.query.eventId.trim() : '';

  const questions = category
    ? db.prepare('SELECT * FROM questions WHERE category = ? ORDER BY question_id ASC').all(category)
    : db.prepare('SELECT * FROM questions ORDER BY question_id ASC').all();

  const linked = eventId
    ? (db.prepare('SELECT question_id, display_order FROM event_questions WHERE event_id = ? ORDER BY display_order ASC').all(eventId) as Array<{ question_id: string; display_order: number }>)
    : [];

  res.json({ questions, linked });
});

app.post('/api/admin/questions', requireAdmin, (req, res) => {
  const b = req.body || {};
  if (!b.questionEn || !b.optionAEn || !b.optionBEn || !['A', 'B', 'C', 'D'].includes(b.correctOption)) {
    return res.status(400).json({ error: 'Question text, options, and valid correct option (A–D) are required.' });
  }
  const qid = b.questionId
    ? String(b.questionId).trim()
    : `Q${String(Date.now()).slice(-5)}-${crypto.randomInt(100, 999)}`;

  db.prepare(`
    INSERT INTO questions (
      question_id, category, question_en, question_hi,
      option_a_en, option_a_hi, option_b_en, option_b_hi,
      option_c_en, option_c_hi, option_d_en, option_d_hi,
      correct_option, explanation_en, explanation_hi, difficulty, marks, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(question_id) DO UPDATE SET
      category = excluded.category, question_en = excluded.question_en, question_hi = excluded.question_hi,
      option_a_en = excluded.option_a_en, option_a_hi = excluded.option_a_hi,
      option_b_en = excluded.option_b_en, option_b_hi = excluded.option_b_hi,
      option_c_en = excluded.option_c_en, option_c_hi = excluded.option_c_hi,
      option_d_en = excluded.option_d_en, option_d_hi = excluded.option_d_hi,
      correct_option = excluded.correct_option, explanation_en = excluded.explanation_en,
      explanation_hi = excluded.explanation_hi, difficulty = excluded.difficulty,
      marks = excluded.marks, status = excluded.status
  `).run(
    qid,
    String(b.category || 'Computer Fundamentals'),
    String(b.questionEn),
    String(b.questionHi || b.questionEn),
    String(b.optionAEn), String(b.optionAHi || b.optionAEn),
    String(b.optionBEn), String(b.optionBHi || b.optionBEn),
    String(b.optionCEn || ''), String(b.optionCHi || b.optionCEn || ''),
    String(b.optionDEn || ''), String(b.optionDHi || b.optionDEn || ''),
    String(b.correctOption),
    String(b.explanationEn || ''), String(b.explanationHi || b.explanationEn || ''),
    String(b.difficulty || 'Easy'),
    Number(b.marks || 1),
    String(b.status || 'ACTIVE')
  );

  logActivity('', 'QUESTION_SAVED', 'ADMIN', qid);
  res.status(201).json({ questionId: qid });
});

app.put('/api/admin/questions/:questionId', requireAdmin, (req, res) => {
  const qid = req.params.questionId;
  const b = req.body || {};
  if (!b.questionEn || !b.optionAEn || !b.optionBEn || !['A', 'B', 'C', 'D'].includes(b.correctOption)) {
    return res.status(400).json({ error: 'Question text, options, and valid correct option (A–D) are required.' });
  }
  const exists = db.prepare('SELECT 1 FROM questions WHERE question_id = ?').get(qid);
  if (!exists) return res.status(404).json({ error: 'Question not found.' });

  db.prepare(`
    UPDATE questions SET
      category = ?, question_en = ?, question_hi = ?,
      option_a_en = ?, option_a_hi = ?, option_b_en = ?, option_b_hi = ?,
      option_c_en = ?, option_c_hi = ?, option_d_en = ?, option_d_hi = ?,
      correct_option = ?, explanation_en = ?, explanation_hi = ?,
      difficulty = ?, marks = ?, status = ?
    WHERE question_id = ?
  `).run(
    String(b.category || 'Computer Fundamentals'),
    String(b.questionEn), String(b.questionHi || b.questionEn),
    String(b.optionAEn), String(b.optionAHi || b.optionAEn),
    String(b.optionBEn), String(b.optionBHi || b.optionBEn),
    String(b.optionCEn || ''), String(b.optionCHi || b.optionCEn || ''),
    String(b.optionDEn || ''), String(b.optionDHi || b.optionDEn || ''),
    String(b.correctOption),
    String(b.explanationEn || ''), String(b.explanationHi || b.explanationEn || ''),
    String(b.difficulty || 'Easy'),
    Number(b.marks || 1),
    String(b.status || 'ACTIVE'),
    qid
  );
  logActivity('', 'QUESTION_UPDATED', 'ADMIN', qid);
  res.json({ ok: true, questionId: qid });
});

app.delete('/api/admin/questions/:questionId', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM questions WHERE question_id = ?').run(req.params.questionId);
  logActivity('', 'QUESTION_DELETED', 'ADMIN', req.params.questionId);
  res.json({ ok: true });
});

app.post('/api/admin/questions/bulk-csv', requireAdmin, (req, res) => {
  const csvText = String(req.body?.csvText || '').trim();
  const targetEventId = typeof req.body?.eventId === 'string' ? req.body.eventId.trim() : '';
  const assignToEvent = Boolean(req.body?.assignToEvent && targetEventId);
  if (!csvText) return res.status(400).json({ error: 'CSV content is empty.' });

  const { rows, skipped } = parseQuestionsCsv(csvText);
  if (rows.length === 0) {
    return res.status(400).json({
      error: 'No valid question rows found. Ensure columns include Question, Options A–D, and CorrectOption (A/B/C/D).',
    });
  }

  const ins = db.prepare(`
    INSERT INTO questions (
      question_id, category, question_en, question_hi,
      option_a_en, option_a_hi, option_b_en, option_b_hi,
      option_c_en, option_c_hi, option_d_en, option_d_hi,
      correct_option, explanation_en, explanation_hi, difficulty, marks, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    ON CONFLICT(question_id) DO UPDATE SET
      category = excluded.category, question_en = excluded.question_en, question_hi = excluded.question_hi,
      option_a_en = excluded.option_a_en, option_a_hi = excluded.option_a_hi,
      option_b_en = excluded.option_b_en, option_b_hi = excluded.option_b_hi,
      option_c_en = excluded.option_c_en, option_c_hi = excluded.option_c_hi,
      option_d_en = excluded.option_d_en, option_d_hi = excluded.option_d_hi,
      correct_option = excluded.correct_option, explanation_en = excluded.explanation_en,
      explanation_hi = excluded.explanation_hi, difficulty = excluded.difficulty,
      marks = excluded.marks, status = excluded.status
  `);

  const importedIds: string[] = [];
  let assignedCount = 0;

  const tx = db.transaction(() => {
    for (const q of rows) {
      ins.run(
        q.questionId,
        q.category,
        q.questionEn,
        q.questionHi,
        q.optionAEn,
        q.optionAHi,
        q.optionBEn,
        q.optionBHi,
        q.optionCEn,
        q.optionCHi,
        q.optionDEn,
        q.optionDHi,
        q.correctOption,
        q.explanationEn,
        q.explanationHi,
        q.difficulty,
        q.marks
      );
      importedIds.push(q.questionId);
    }

    if (assignToEvent) {
      const evExists = db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(targetEventId);
      if (evExists) {
        const existingRows = db
          .prepare('SELECT question_id FROM event_questions WHERE event_id = ? ORDER BY display_order ASC')
          .all(targetEventId) as Array<{ question_id: string }>;
        const mergedIds = Array.from(new Set([...existingRows.map((r) => r.question_id), ...importedIds]));
        db.prepare('DELETE FROM event_questions WHERE event_id = ?').run(targetEventId);
        const linkIns = db.prepare(
          "INSERT INTO event_questions (event_id, question_id, display_order, time_limit, release_status) VALUES (?, ?, ?, 45, 'LOCKED')"
        );
        mergedIds.forEach((qid, idx) => linkIns.run(targetEventId, qid, idx + 1));
        db.prepare('UPDATE events SET total_questions = ? WHERE event_id = ?').run(
          Math.max(1, mergedIds.length),
          targetEventId
        );
        assignedCount = importedIds.length;
      }
    }
  });
  tx();

  for (const q of rows) {
    void syncUpsertToGas('QuestionBank', 'QuestionID', q.questionId, [
      q.questionId, q.category, q.questionEn, q.questionHi,
      q.optionAEn, q.optionAHi, q.optionBEn, q.optionBHi,
      q.optionCEn, q.optionCHi, q.optionDEn, q.optionDHi,
      q.correctOption, q.explanationEn, q.explanationHi, q.difficulty, q.marks, 'ACTIVE',
    ]);
  }

  logActivity(targetEventId, 'QUESTIONS_BULK_IMPORTED', 'ADMIN', `${importedIds.length} imported (${skipped} skipped)`);
  res.json({ ok: true, imported: importedIds.length, skipped, assignedCount, questionIds: importedIds });
});

app.put('/api/admin/events/:eventId/questions', requireAdmin, (req, res) => {
  const eventId = req.params.eventId;
  const exists = db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(eventId);
  if (!exists) return res.status(404).json({ error: 'Workshop event not found.' });

  const rawIds: string[] = Array.isArray(req.body?.questionIds) ? Array.from(new Set(req.body.questionIds.map(String))) : [];
  const validSet = new Set(
    (db.prepare('SELECT question_id FROM questions').all() as Array<{ question_id: string }>).map((q) => q.question_id)
  );
  const questionIds = rawIds.filter((id) => validSet.has(id));

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM event_questions WHERE event_id = ?').run(eventId);
    const ins = db.prepare("INSERT INTO event_questions (event_id, question_id, display_order, time_limit, release_status) VALUES (?, ?, ?, 45, 'LOCKED')");
    questionIds.forEach((qid, idx) => ins.run(eventId, qid, idx + 1));
    db.prepare('UPDATE events SET total_questions = ? WHERE event_id = ?').run(Math.max(1, questionIds.length), eventId);
  });
  tx();
  logActivity(eventId, 'EVENT_QUESTIONS_UPDATED', 'ADMIN', `${questionIds.length} questions linked`);
  res.json({ ok: true, count: questionIds.length });
});

// Results, Certificates & Leads Management
app.get('/api/admin/results', requireAdmin, async (req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const eventId = typeof req.query.eventId === 'string' ? req.query.eventId.trim() : '';
  const sql = eventId
    ? `SELECT q.*, s.full_name, s.mobile_number, s.institution, s.course
       FROM quiz_submissions q JOIN students s ON s.student_id = q.student_id
       WHERE q.event_id = ? ORDER BY q.obtained_marks DESC, q.time_taken_seconds ASC`
    : `SELECT q.*, s.full_name, s.mobile_number, s.institution, s.course
       FROM quiz_submissions q JOIN students s ON s.student_id = q.student_id
       ORDER BY q.submission_time DESC`;
  const results = eventId ? db.prepare(sql).all(eventId) : db.prepare(sql).all();
  res.json({ results });
});

app.delete('/api/admin/results/:submissionId', requireAdmin, (req, res) => {
  const sub = db.prepare('SELECT student_id, event_id FROM quiz_submissions WHERE submission_id = ?').get(req.params.submissionId) as { student_id: string; event_id: string } | undefined;
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM student_answers WHERE submission_id = ?').run(req.params.submissionId);
    db.prepare('DELETE FROM quiz_submissions WHERE submission_id = ?').run(req.params.submissionId);
    db.prepare('DELETE FROM quiz_attempts WHERE student_id = ? AND event_id = ?').run(sub.student_id, sub.event_id);
  });
  tx();
  recomputeEventRanks(sub.event_id);
  void syncDeleteFromGas('QuizSubmissions', 'SubmissionID', req.params.submissionId);
  logActivity(sub.event_id, 'SUBMISSION_DELETED', 'ADMIN', req.params.submissionId);
  res.json({ ok: true });
});

app.get('/api/admin/certificates', requireAdmin, async (req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const eventId = typeof req.query.eventId === 'string' ? req.query.eventId.trim() : '';
  const sql = eventId
    ? `SELECT c.*, e.event_name, e.institution_name FROM certificates c JOIN events e ON e.event_id = c.event_id WHERE c.event_id = ? ORDER BY c.issue_date DESC`
    : `SELECT c.*, e.event_name, e.institution_name FROM certificates c JOIN events e ON e.event_id = c.event_id ORDER BY c.issue_date DESC`;
  const certificates = eventId ? db.prepare(sql).all(eventId) : db.prepare(sql).all();
  res.json({ certificates });
});

app.post('/api/admin/certificates/issue', requireAdmin, (req, res) => {
  const { studentId, eventId, certificateType } = req.body || {};
  const student = db.prepare('SELECT full_name, event_id FROM students WHERE student_id = ?').get(studentId) as { full_name: string; event_id: string } | undefined;
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  const cert = issueCertificateRecord(
    studentId,
    eventId || student.event_id,
    student.full_name,
    certificateType || 'Certificate of Participation'
  );
  if (cert?.certificate_id) void syncCertificateRecordToGas(String(cert.certificate_id));
  res.status(201).json({ certificate: cert });
});

app.post('/api/admin/certificates/bulk-issue', requireAdmin, async (req, res) => {
  const eventId = String(req.body?.eventId || '').trim();
  const mode = req.body?.mode === 'ALL_REGISTERED' ? 'ALL_REGISTERED' : 'SUBMITTED';
  if (!eventId) return res.status(400).json({ error: 'Event ID is required.' });

  const ev = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId) as { excellence_threshold?: number } | undefined;
  if (!ev) return res.status(404).json({ error: 'Workshop event not found.' });
  const excellenceThreshold = Number(ev.excellence_threshold ?? 80);

  const targets =
    mode === 'ALL_REGISTERED'
      ? (db.prepare(`
          SELECT s.student_id, s.full_name, q.percentage, q.rank_num
          FROM students s
          LEFT JOIN quiz_submissions q ON q.student_id = s.student_id AND q.event_id = s.event_id
          WHERE s.event_id = ?
        `).all(eventId) as Array<{ student_id: string; full_name: string; percentage: number | null; rank_num: number | null }>)
      : (db.prepare(`
          SELECT s.student_id, s.full_name, q.percentage, q.rank_num
          FROM quiz_submissions q
          JOIN students s ON s.student_id = q.student_id
          WHERE q.event_id = ?
        `).all(eventId) as Array<{ student_id: string; full_name: string; percentage: number | null; rank_num: number | null }>);

  if (targets.length === 0) {
    return res.json({ ok: true, issuedCount: 0, skippedCount: 0, totalParticipants: 0 });
  }

  const existingRows = db
    .prepare('SELECT student_id, certificate_type FROM certificates WHERE event_id = ?')
    .all(eventId) as Array<{ student_id: string; certificate_type: string }>;
  const existingSet = new Set(existingRows.map((r) => `${r.student_id}::${r.certificate_type}`));

  const newlyIssuedIds: string[] = [];
  let skippedCount = 0;

  for (const row of targets) {
    const typesToEnsure: Array<
      'Certificate of Participation' | 'Certificate of Excellence' | 'Certificate of Achievement'
    > = ['Certificate of Participation'];
    if (row.percentage !== null && Number(row.percentage) >= excellenceThreshold) {
      typesToEnsure.push('Certificate of Excellence');
    }
    if (row.rank_num !== null && Number(row.rank_num) > 0 && Number(row.rank_num) <= 3) {
      typesToEnsure.push('Certificate of Achievement');
    }

    let issuedForStudent = false;
    for (const certType of typesToEnsure) {
      const key = `${row.student_id}::${certType}`;
      if (existingSet.has(key)) continue;
      const cert = issueCertificateRecord(row.student_id, eventId, row.full_name, certType);
      if (cert?.certificate_id) {
        existingSet.add(key);
        newlyIssuedIds.push(String(cert.certificate_id));
        issuedForStudent = true;
      }
    }
    if (!issuedForStudent) skippedCount++;
  }

  if (newlyIssuedIds.length > 0) {
    await waitUpTo(Promise.all(newlyIssuedIds.map((cid) => syncCertificateRecordToGas(cid))), 3500);
    logActivity(eventId, 'CERTIFICATES_BULK_ISSUED', 'ADMIN', `${newlyIssuedIds.length} certificates issued (${mode})`);
  }

  res.status(201).json({
    ok: true,
    issuedCount: newlyIssuedIds.length,
    skippedCount,
    totalParticipants: targets.length,
  });
});

app.patch('/api/admin/certificates/:certificateId', requireAdmin, (req, res) => {
  const cid = req.params.certificateId;
  const existing = db.prepare('SELECT * FROM certificates WHERE certificate_id = ?').get(cid) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Certificate not found.' });
  const b = req.body || {};
  const studentName = b.studentName !== undefined ? String(b.studentName).trim() : String(existing.student_name);
  const certType = b.certificateType !== undefined ? String(b.certificateType).trim() : String(existing.certificate_type);
  const status = b.status === 'REVOKED' ? 'REVOKED' : b.status === 'VALID' ? 'VALID' : String(existing.certificate_status);
  db.prepare('UPDATE certificates SET student_name = ?, certificate_type = ?, certificate_status = ? WHERE certificate_id = ?')
    .run(studentName, certType, status, cid);
  void syncCertificateRecordToGas(cid);
  logActivity(String(existing.event_id), 'CERTIFICATE_UPDATED', 'ADMIN', cid);
  res.json({ ok: true });
});

app.patch('/api/admin/certificates/:certificateId/status', requireAdmin, (req, res) => {
  const status = req.body?.status === 'REVOKED' ? 'REVOKED' : 'VALID';
  db.prepare('UPDATE certificates SET certificate_status = ? WHERE certificate_id = ?').run(status, req.params.certificateId);
  void syncCertificateRecordToGas(req.params.certificateId);
  logActivity('', 'CERTIFICATE_STATUS_CHANGED', 'ADMIN', `${req.params.certificateId} -> ${status}`);
  res.json({ ok: true, status });
});

app.delete('/api/admin/certificates/:certificateId', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM certificates WHERE certificate_id = ?').run(req.params.certificateId);
  void syncDeleteFromGas('Certificates', 'CertificateID', req.params.certificateId);
  logActivity('', 'CERTIFICATE_DELETED', 'ADMIN', req.params.certificateId);
  res.json({ ok: true });
});

app.get('/api/admin/leads', requireAdmin, async (_req, res) => {
  await awaitFreshGasPullIfNeeded(3500);
  const leads = db.prepare('SELECT * FROM admission_leads ORDER BY created_at DESC').all();
  res.json({ leads });
});

app.post('/api/admin/leads', requireAdmin, (req, res) => {
  const b = req.body || {};
  const studentName = String(b.studentName || '').trim().slice(0, 100);
  const mobile = validateIndianMobile(b.mobile);
  if (studentName.length < 2 || !mobile) {
    return res.status(400).json({ error: 'Valid name and 10-digit Indian mobile number are required.' });
  }
  const leadId = `LEAD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const now = istNow();
  db.prepare(`
    INSERT INTO admission_leads (
      lead_id, student_id, event_id, student_name, mobile, interested_course,
      demo_class_date, consent_status, lead_status, follow_up_date, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'MANUAL_ADMIN', ?, ?, ?, ?)
  `).run(
    leadId,
    String(b.studentId || ''),
    String(b.eventId || ''),
    studentName,
    mobile,
    String(b.interestedCourse || 'ADCA'),
    String(b.demoClassDate || ''),
    String(b.leadStatus || 'NEW'),
    String(b.followUpDate || ''),
    String(b.remarks || ''),
    now
  );
  syncLeadRecordToGas(leadId);
  logActivity(String(b.eventId || ''), 'LEAD_CREATED_ADMIN', 'ADMIN', `${leadId} (${studentName})`);
  res.status(201).json({ leadId });
});

app.patch('/api/admin/leads/:leadId', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM admission_leads WHERE lead_id = ?').get(req.params.leadId) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Lead not found.' });
  const b = req.body || {};
  const studentName = b.studentName !== undefined ? String(b.studentName).trim() : String(existing.student_name);
  let mobile = String(existing.mobile);
  if (b.mobile !== undefined && String(b.mobile).trim() !== '') {
    const valid = validateIndianMobile(b.mobile);
    if (!valid) return res.status(400).json({ error: 'Invalid 10-digit Indian mobile number.' });
    mobile = valid;
  }
  db.prepare(`
    UPDATE admission_leads
    SET student_name = ?, mobile = ?, interested_course = ?, demo_class_date = ?,
        lead_status = ?, follow_up_date = ?, remarks = ?
    WHERE lead_id = ?
  `).run(
    studentName,
    mobile,
    b.interestedCourse !== undefined ? String(b.interestedCourse) : String(existing.interested_course),
    b.demoClassDate !== undefined ? String(b.demoClassDate) : String(existing.demo_class_date || ''),
    String(b.leadStatus ?? existing.lead_status ?? 'NEW'),
    String(b.followUpDate ?? existing.follow_up_date ?? ''),
    String(b.remarks ?? existing.remarks ?? ''),
    req.params.leadId
  );
  syncLeadRecordToGas(req.params.leadId);
  logActivity('', 'LEAD_UPDATED', 'ADMIN', `${req.params.leadId} -> ${b.leadStatus ?? existing.lead_status}`);
  res.json({ ok: true });
});

app.delete('/api/admin/leads/:leadId', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM admission_leads WHERE lead_id = ?').run(req.params.leadId);
  void syncDeleteFromGas('AdmissionLeads', 'LeadID', req.params.leadId);
  logActivity('', 'LEAD_DELETED', 'ADMIN', req.params.leadId);
  res.json({ ok: true });
});

// Direct Google Sheets Snapshot (all 12 tabs formatted for Sheets API v4 batchUpdate)
app.get('/api/admin/sheets/snapshot', requireAdmin, (_req, res) => {
  res.json({ sheets: buildAllSheetsSnapshot(), exportedAt: istNow() });
});

// Google Apps Script Backend Connection Test, Full CRUD Batch Sync & Tab Pull
app.post('/api/admin/gas/test', requireAdmin, async (req, res) => {
  const { gasWebhookUrl, gasWebhookSecret } = req.body || {};
  try {
    const data = await callGasWebhook<{
      ok: boolean;
      spreadsheetId: string;
      spreadsheetUrl: string;
      spreadsheetTitle: string;
      secretConfigured: boolean;
      counts: Record<string, number>;
      serverTime: string;
    }>(
      { action: 'PING' },
      {
        timeoutMs: 10000,
        overrideUrl: gasWebhookUrl ? String(gasWebhookUrl) : undefined,
        overrideSecret: gasWebhookSecret ? String(gasWebhookSecret) : undefined,
      }
    );
    logActivity('', 'GAS_CONNECTION_TESTED', 'ADMIN', data.spreadsheetTitle || data.spreadsheetId || 'OK');
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to reach Google Apps Script Web App.' });
  }
});

app.post('/api/admin/gas/sync-all', requireAdmin, async (req, res) => {
  try {
    const cleanAll = req.body?.cleanAll !== false;
    const sheets = buildAllSheetsSnapshot();
    const data = await callGasWebhook<{
      ok: boolean;
      spreadsheetId: string;
      spreadsheetUrl: string;
      syncedCounts: Record<string, number>;
      syncedAt: string;
    }>({ action: 'BATCH_SYNC', cleanAll, sheets }, { timeoutMs: 25000 });
    logActivity('', 'GAS_BATCH_SYNC', 'ADMIN', JSON.stringify(data.syncedCounts || {}));
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Apps Script full CRUD sync failed.' });
  }
});

app.post('/api/admin/gas/pull-sheet', requireAdmin, async (req, res) => {
  const sheetName = String(req.body?.sheetName || '').trim();
  if (!(ALL_SYNCABLE_TABS as readonly string[]).includes(sheetName)) {
    return res.status(400).json({ error: 'Unsupported sheet tab requested.' });
  }
  try {
    const data = await callGasWebhook<{ ok: boolean; sheetName: string; rows: string[][] }>(
      { action: 'READ_SHEET', sheetName },
      { timeoutMs: 12000 }
    );
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to read sheet via Apps Script.' });
  }
});

// Pull ALL live tabs from Google Sheets via Apps Script and hydrate SQLite in dependency order
app.post('/api/admin/gas/pull-all', requireAdmin, async (_req, res) => {
  try {
    const result = await pullAllTabsFromGas();
    logActivity('', 'GAS_PULL_ALL', 'ADMIN', JSON.stringify(result.importedCounts));
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to pull live data from Google Sheets.' });
  }
});

// Import edited rows back from Google Sheets or Apps Script into SQLite
app.post('/api/admin/sheets/import-rows', requireAdmin, (req, res) => {
  const { sheetName, rows } = req.body || {};
  if (!Array.isArray(rows) || rows.length < 2) {
    return res.status(400).json({ error: 'Sheet contains no data rows to import.' });
  }
  const result = importSheetRowsIntoDb(String(sheetName || ''), rows);
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  logActivity('', 'SHEETS_IMPORT', 'ADMIN', `${sheetName}: ${result.imported} rows imported`);
  res.json({ ok: true, imported: result.imported });
});

// Demo Data Management (5 sample institutions — load or clear anytime without affecting real workshops)
app.get('/api/admin/demo/status', requireAdmin, (_req, res) => {
  const placeholders = DEMO_EVENT_IDS.map(() => '?').join(', ');
  const loadedCount = (
    db.prepare(`SELECT COUNT(*) as c FROM events WHERE event_id IN (${placeholders})`).get(...DEMO_EVENT_IDS) as { c: number }
  ).c;
  res.json({ loadedDemoEvents: loadedCount, totalDemoEvents: DEMO_EVENT_IDS.length, demoEventIds: DEMO_EVENT_IDS });
});

app.post('/api/admin/demo/seed', requireAdmin, (_req, res) => {
  const stats = seedDemoData();
  logActivity('', 'DEMO_DATA_SEEDED', 'ADMIN', JSON.stringify(stats));
  res.json({ ok: true, ...stats });
});

app.post('/api/admin/demo/clear', requireAdmin, (_req, res) => {
  const result = clearDemoData();
  logActivity('', 'DEMO_DATA_CLEARED', 'ADMIN', `Removed ${result.removedEvents} demo institution events`);
  res.json({ ok: true, ...result });
});

// Settings
app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  res.json({ settings: getAllSettings() });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const incoming = req.body?.settings;
  if (!incoming || typeof incoming !== 'object') return res.status(400).json({ error: 'Invalid settings payload.' });

  const allowedKeys = new Set([
    'instituteName', 'instituteShortName', 'tagline', 'location', 'directorName', 'directorTitle',
    'phone', 'whatsapp', 'websiteUrl', 'mapsUrl', 'logoDataUrl', 'directorPhotoDataUrl', 'signatureDataUrl', 'sealDataUrl',
    'privacyNotice', 'dataRetentionDays', 'defaultEventId', 'gasWebhookUrl', 'gasWebhookSecret',
    'googleSpreadsheetId', 'googleSpreadsheetUrl', 'googleSheetsAutoPull',
    'featuredCourseName', 'featuredCourseOneTimeFee', 'featuredCourseMonthlyFee',
    'featuredCourseMonths', 'featuredCourseBenefitsJson', 'coursesCatalogJson',
  ]);

  if (incoming.gasWebhookUrl && String(incoming.gasWebhookUrl).trim() !== '' && !isAllowedGasWebhookUrl(String(incoming.gasWebhookUrl))) {
    return res.status(400).json({
      error: 'Google Apps Script Webhook URL must start with https://script.google.com/ or https://script.googleusercontent.com/.',
    });
  }

  for (const urlField of ['websiteUrl', 'mapsUrl', 'googleSpreadsheetUrl'] as const) {
    if (incoming[urlField] !== undefined && String(incoming[urlField]).trim() !== '') {
      if (!isAllowedHttpUrl(String(incoming[urlField]).trim())) {
        return res.status(400).json({ error: `${urlField} must be a valid http:// or https:// URL.` });
      }
    }
  }

  for (const imgField of ['logoDataUrl', 'directorPhotoDataUrl', 'signatureDataUrl', 'sealDataUrl'] as const) {
    if (incoming[imgField] !== undefined && !isAllowedImageAsset(String(incoming[imgField]))) {
      return res.status(400).json({ error: `${imgField} must be a PNG, JPEG, or WebP image.` });
    }
  }

  for (const jsonField of ['featuredCourseBenefitsJson', 'coursesCatalogJson'] as const) {
    if (incoming[jsonField] !== undefined && String(incoming[jsonField]).trim() !== '') {
      try {
        JSON.parse(String(incoming[jsonField]));
      } catch {
        return res.status(400).json({ error: `${jsonField} contains invalid JSON.` });
      }
    }
  }

  const upsert = db.prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)');
  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(incoming)) {
      if (allowedKeys.has(k)) {
        if (k === 'gasWebhookSecret' && String(v ?? '').trim() === '') {
          // Leave existing secret intact unless explicitly cleared via clearGasWebhookSecret
          continue;
        }
        upsert.run(k, String(v ?? ''));
      }
    }
    if (incoming.clearGasWebhookSecret === true) {
      upsert.run('gasWebhookSecret', '');
    }
    const newAdminPwd = String(incoming.newAdminPassword || '').trim();
    if (newAdminPwd.length > 0) {
      if (newAdminPwd.length < 8) {
        throw new Error('Admin password must be at least 8 characters.');
      }
      upsert.run('adminPasswordHash', hashPasswordScrypt(newAdminPwd));
    }
  });
  try {
    tx();
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save settings.' });
  }
  const updatedSettings = getAllSettings();
  // Mirror key non-secret settings to Google Sheets Settings tab if GAS is connected
  for (const [k, v] of Object.entries(incoming)) {
    if (allowedKeys.has(k) && !k.endsWith('DataUrl') && k !== 'gasWebhookSecret') {
      void syncUpsertToGas('Settings', 'SettingKey', k, [k, String(v ?? '')]);
    }
  }
  const newAdminPwd = String(incoming.newAdminPassword || '').trim();
  if (newAdminPwd.length >= 8) {
    void syncUpsertToGas('Settings', 'SettingKey', 'AdminPassword', ['AdminPassword', newAdminPwd]);
  }
  logActivity('', 'SETTINGS_UPDATED', 'ADMIN', 'Institute configuration updated');
  res.json({ ok: true, settings: updatedSettings });
});

// Exports (CSV, JSON Backup, Google Apps Script ZIP Bundle, Retention Purge)
app.get('/api/admin/export/:type', requireAdmin, (req, res) => {
  const type = req.params.type;
  if (type === 'students') {
    const rows = db.prepare('SELECT * FROM students ORDER BY registration_time DESC').all() as Array<Record<string, unknown>>;
    const headers = ['StudentID','EventID','FullName','MobileNumber','Email','Institution','Course','Semester','City','InterestedCourse','KnowledgeLevel','RegistrationTime','PrivacyConsent','MarketingConsent'];
    const csv = buildCsvString(headers, rows.map((r) => [r.student_id, r.event_id, r.full_name, r.mobile_number, r.email, r.institution, r.course, r.semester, r.city, r.interested_course, r.knowledge_level, r.registration_time, r.privacy_consent ? 'YES' : 'NO', r.marketing_consent ? 'YES' : 'NO']));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="MECI_Students.csv"');
    return res.send(csv);
  }
  if (type === 'results') {
    const rows = db.prepare(`SELECT q.*, s.full_name, s.institution FROM quiz_submissions q JOIN students s ON s.student_id = q.student_id ORDER BY q.obtained_marks DESC`).all() as Array<Record<string, unknown>>;
    const headers = ['SubmissionID','StudentID','FullName','Institution','EventID','TotalQuestions','Attempted','Correct','Incorrect','Unattempted','ObtainedMarks','TotalMarks','Percentage','TimeTakenSec','Rank','Performance','SubmissionTime'];
    const csv = buildCsvString(headers, rows.map((r) => [r.submission_id, r.student_id, r.full_name, r.institution, r.event_id, r.total_questions, r.attempted, r.correct, r.incorrect, r.unattempted, r.obtained_marks, r.total_marks, r.percentage, r.time_taken_seconds, r.rank_num ?? '', r.performance, r.submission_time]));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="MECI_Quiz_Results.csv"');
    return res.send(csv);
  }
  if (type === 'leads') {
    const rows = db.prepare('SELECT * FROM admission_leads ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    const headers = ['LeadID','StudentID','EventID','StudentName','Mobile','InterestedCourse','DemoClassDate','ConsentStatus','LeadStatus','FollowUpDate','Remarks','CreatedAt'];
    const csv = buildCsvString(headers, rows.map((r) => [r.lead_id, r.student_id, r.event_id, r.student_name, r.mobile, r.interested_course, r.demo_class_date, r.consent_status, r.lead_status, r.follow_up_date, r.remarks, r.created_at]));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="MECI_Admission_Leads.csv"');
    return res.send(csv);
  }
  if (type === 'questions') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="MECI_QuestionBank_100.csv"');
    return res.send(buildQuestionBankCsv());
  }
  if (type === 'backup') {
    const backup = {
      exportedAt: istNow(),
      events: db.prepare('SELECT * FROM events').all(),
      students: db.prepare('SELECT student_id,event_id,full_name,mobile_number,email,institution,course,semester,city,interested_course,knowledge_level,registration_time,privacy_consent,marketing_consent FROM students').all(),
      questions: db.prepare('SELECT * FROM questions').all(),
      quiz_submissions: db.prepare('SELECT * FROM quiz_submissions').all(),
      certificates: db.prepare('SELECT * FROM certificates').all(),
      admission_leads: db.prepare('SELECT * FROM admission_leads').all(),
      live_polls: db.prepare('SELECT * FROM live_polls').all(),
      settings: getAllSettings(),
    };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="MECI_Backup_${istDateOnly()}.json"`);
    return res.send(JSON.stringify(backup, null, 2));
  }
  return res.status(400).json({ error: 'Unknown export type.' });
});

app.get('/api/admin/gas-bundle', requireAdmin, async (_req, res) => {
  try {
    const zip = new JSZip();
    const folder = zip.folder('MECI-Skill-Challenge')!;
    const files = getGasProjectFiles();
    for (const [name, content] of Object.entries(files)) {
      folder.file(name, content);
    }
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="MECI-Skill-Challenge-GoogleAppsScript.zip"');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'Failed to build Google Apps Script ZIP bundle.' });
  }
});

app.get('/api/admin/gas-files-preview', requireAdmin, (_req, res) => {
  const files = getGasProjectFiles();
  res.json({
    fileList: Object.keys(files),
    deploymentGuideHi: files['DeploymentGuide.md'],
    readmeEn: files['README.md'],
    testingChecklist: files['TestingChecklist.md'],
  });
});

app.post('/api/admin/retention/purge', requireAdmin, (req, res) => {
  const days = Math.max(1, Number(req.body?.olderThanDays || 365));
  const cutoffDate = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const info = db
    .prepare('DELETE FROM activity_logs WHERE substr(timestamp, 1, 10) < ?')
    .run(cutoffDate);
  logActivity('', 'RETENTION_PURGE', 'ADMIN', `Purged ${info.changes} logs older than ${days} days`);
  res.json({ ok: true, purgedLogs: info.changes, cutoffDate });
});

// Return JSON 404 for unknown API routes instead of falling through to SPA HTML
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Clean JSON fallback for unexpected API errors (never leak stack traces)
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
  }
});

// ============================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// ============================================================

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && hasDistBuild);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (!hasDistBuild) {
      console.error('Production build not found in dist/. Run "npm run build" before starting in production mode.');
      process.exit(1);
    }
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `MECI Skill Challenge server (${isProd ? 'production' : 'development'}) running on http://0.0.0.0:${PORT}`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
      try {
        db.close();
      } catch {
        // already closed
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer();
