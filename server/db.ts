import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { QUESTION_BANK_100 } from './questionBankData.ts';
import { clearDemoInstitutions, DEMO_EVENT_IDS, seedDemoInstitutions } from './demoData.ts';

export { DEMO_EVENT_IDS };

const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.resolve(process.cwd(), 'meci_skill_challenge.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/** Consistent Asia/Kolkata ISO-like timestamp (YYYY-MM-DD HH:mm:ss IST) */
export function istNow(): string {
  const d = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} IST`;
}

export function istDateOnly(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Prevent CSV / Spreadsheet Formula Injection */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function maskStudentName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Participant';
  if (parts.length === 1) {
    const p = parts[0];
    if (p.length <= 2) return `${p[0]}*`;
    return `${p.slice(0, 2)}${'*'.repeat(Math.min(4, p.length - 2))}`;
  }
  const first = parts[0];
  const lastInitial = parts[parts.length - 1][0];
  return `${first} ${lastInitial}.`;
}

export function calculatePerformanceCategory(percentage: number): {
  label: string;
  labelHi: string;
  feedbackEn: string;
  feedbackHi: string;
} {
  if (percentage >= 90) {
    return {
      label: 'Outstanding',
      labelHi: 'उत्कृष्ट (Outstanding)',
      feedbackEn: 'Exceptional grasp of modern digital skills and AI concepts. Keep building practical projects to lead in your career.',
      feedbackHi: 'आधुनिक डिजिटल कौशल और AI अवधारणाओं पर आपकी पकड़ अद्भुत है। अपने करियर में आगे रहने के लिए प्रैक्टिकल प्रोजेक्ट्स बनाते रहें।',
    };
  }
  if (percentage >= 75) {
    return {
      label: 'Excellent',
      labelHi: 'अति उत्तम (Excellent)',
      feedbackEn: 'Strong command of practical computer fundamentals and digital tools. You qualify for our Certificate of Excellence!',
      feedbackHi: 'व्यावहारिक कंप्यूटर और डिजिटल टूल्स पर आपकी समझ बहुत मजबूत है। आप उत्कृष्टता प्रमाणपत्र के लिए पात्र हैं!',
    };
  }
  if (percentage >= 60) {
    return {
      label: 'Very Good',
      labelHi: 'बहुत अच्छा (Very Good)',
      feedbackEn: 'Solid foundation in digital literacy and workplace skills. Regular hands-on practice will quickly take you to the top tier.',
      feedbackHi: 'डिजिटल साक्षरता में आपकी नींव मजबूत है। नियमित प्रैक्टिकल अभ्यास आपको शीर्ष स्तर पर ले जाएगा।',
    };
  }
  if (percentage >= 40) {
    return {
      label: 'Good',
      labelHi: 'अच्छा (Good)',
      feedbackEn: 'Good effort! Focus on hands-on MS Office, Excel, and cyber safety exercises to boost your workplace confidence.',
      feedbackHi: 'अच्छा प्रयास! अपना आत्मविश्वास बढ़ाने के लिए एमएस ऑफिस, एक्सेल और साइबर सुरक्षा का व्यावहारिक अभ्यास करें।',
    };
  }
  return {
    label: 'Keep Learning',
    labelHi: 'सीखते रहें (Keep Learning)',
    feedbackEn: 'Every expert starts somewhere. Join hands-on computer training to build practical step-by-step mastery.',
    feedbackHi: 'हर विशेषज्ञ शुरुआत से ही सीखता है। चरण-दर-चरण प्रैक्टिकल कंप्यूटर प्रशिक्षण से आप तेजी से आगे बढ़ सकते हैं।',
  };
}

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      event_id TEXT PRIMARY KEY,
      event_name TEXT NOT NULL,
      institution_name TEXT NOT NULL,
      event_date TEXT NOT NULL,
      duration TEXT NOT NULL,
      instructor TEXT NOT NULL,
      registration_status TEXT NOT NULL DEFAULT 'OPEN',
      workshop_status TEXT NOT NULL DEFAULT 'UPCOMING',
      quiz_status TEXT NOT NULL DEFAULT 'LOCKED',
      certificate_status TEXT NOT NULL DEFAULT 'AUTO',
      quiz_mode TEXT NOT NULL DEFAULT 'INDEPENDENT',
      total_questions INTEGER NOT NULL DEFAULT 15,
      marks_per_question REAL NOT NULL DEFAULT 1,
      negative_marking REAL NOT NULL DEFAULT 0,
      passing_percentage REAL NOT NULL DEFAULT 40,
      quiz_duration_minutes INTEGER NOT NULL DEFAULT 10,
      question_timer_seconds INTEGER NOT NULL DEFAULT 45,
      certificate_type TEXT NOT NULL DEFAULT 'Participation',
      excellence_threshold REAL NOT NULL DEFAULT 80,
      review_released INTEGER NOT NULL DEFAULT 0,
      leaderboard_finalized INTEGER NOT NULL DEFAULT 0,
      minor_consent_required INTEGER NOT NULL DEFAULT 0,
      active_question_order INTEGER NOT NULL DEFAULT 0,
      reveal_active_answer INTEGER NOT NULL DEFAULT 0,
      presenter_slide TEXT NOT NULL DEFAULT 'WELCOME',
      countdown_end_iso TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      student_id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      mobile_number TEXT NOT NULL,
      email TEXT DEFAULT '',
      institution TEXT NOT NULL,
      course TEXT NOT NULL,
      semester TEXT NOT NULL,
      city TEXT DEFAULT '',
      interested_course TEXT DEFAULT 'Not Decided',
      career_interest TEXT DEFAULT '',
      knowledge_level TEXT DEFAULT 'Beginner',
      registration_time TEXT NOT NULL,
      privacy_consent INTEGER NOT NULL DEFAULT 1,
      marketing_consent INTEGER NOT NULL DEFAULT 0,
      guardian_consent INTEGER NOT NULL DEFAULT 0,
      guardian_name TEXT DEFAULT '',
      recovery_code_hash TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE,
      UNIQUE(event_id, mobile_number)
    );

    CREATE TABLE IF NOT EXISTS questions (
      question_id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      question_en TEXT NOT NULL,
      question_hi TEXT NOT NULL,
      option_a_en TEXT NOT NULL,
      option_a_hi TEXT NOT NULL,
      option_b_en TEXT NOT NULL,
      option_b_hi TEXT NOT NULL,
      option_c_en TEXT NOT NULL,
      option_c_hi TEXT NOT NULL,
      option_d_en TEXT NOT NULL,
      option_d_hi TEXT NOT NULL,
      correct_option TEXT NOT NULL,
      explanation_en TEXT NOT NULL,
      explanation_hi TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'Easy',
      marks REAL NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS event_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      display_order INTEGER NOT NULL,
      time_limit INTEGER NOT NULL DEFAULT 45,
      release_status TEXT NOT NULL DEFAULT 'LOCKED',
      UNIQUE(event_id, question_id),
      FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      attempt_id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      question_order_json TEXT NOT NULL,
      option_orders_json TEXT NOT NULL,
      saved_answers_json TEXT NOT NULL DEFAULT '{}',
      marked_review_json TEXT NOT NULL DEFAULT '[]',
      started_at_ms INTEGER NOT NULL,
      deadline_at_ms INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'IN_PROGRESS',
      UNIQUE(student_id, event_id),
      FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS quiz_submissions (
      submission_id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      attempted INTEGER NOT NULL,
      correct INTEGER NOT NULL,
      incorrect INTEGER NOT NULL,
      unattempted INTEGER NOT NULL,
      obtained_marks REAL NOT NULL,
      total_marks REAL NOT NULL,
      percentage REAL NOT NULL,
      start_time TEXT NOT NULL,
      submission_time TEXT NOT NULL,
      submitted_at_ms INTEGER NOT NULL,
      time_taken_seconds INTEGER NOT NULL,
      rank_num INTEGER,
      performance TEXT NOT NULL,
      idempotency_key TEXT,
      UNIQUE(student_id, event_id),
      FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS student_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      selected_option TEXT DEFAULT '',
      correct_option TEXT NOT NULL,
      is_correct INTEGER NOT NULL DEFAULT 0,
      marks_awarded REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (submission_id) REFERENCES quiz_submissions(submission_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS live_question_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      selected_option TEXT NOT NULL,
      responded_at TEXT NOT NULL,
      UNIQUE(event_id, student_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS certificates (
      certificate_id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      certificate_type TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      verification_token TEXT NOT NULL UNIQUE,
      pdf_file_id TEXT DEFAULT '',
      download_request_count INTEGER NOT NULL DEFAULT 0,
      last_download_request TEXT DEFAULT '',
      certificate_status TEXT NOT NULL DEFAULT 'VALID',
      UNIQUE(student_id, event_id, certificate_type),
      FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admission_leads (
      lead_id TEXT PRIMARY KEY,
      student_id TEXT DEFAULT '',
      event_id TEXT DEFAULT '',
      student_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      interested_course TEXT NOT NULL,
      demo_class_date TEXT DEFAULT '',
      consent_status TEXT NOT NULL DEFAULT 'EXPLICIT_ENQUIRY',
      lead_status TEXT NOT NULL DEFAULT 'NEW',
      follow_up_date TEXT DEFAULT '',
      remarks TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS live_polls (
      poll_id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      poll_question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      start_time TEXT NOT NULL,
      end_time TEXT DEFAULT '',
      FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS poll_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      selected_option TEXT NOT NULL,
      response_time TEXT NOT NULL,
      UNIQUE(poll_id, student_id),
      FOREIGN KEY (poll_id) REFERENCES live_polls(poll_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      log_id TEXT PRIMARY KEY,
      event_id TEXT DEFAULT '',
      action TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      details TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      event_id TEXT DEFAULT '',
      expires_at_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Seed default settings
  const defaultSettings: Record<string, string> = {
    instituteName: 'Marvellous Education Computer Institute (MECI)',
    instituteShortName: 'MECI',
    tagline: 'Learn. Participate. Achieve.',
    location: 'Birdpur, Siddharthnagar, Uttar Pradesh, India',
    directorName: 'Satya Kasaudhan',
    directorTitle: 'Director',
    phone: '+91-9260933792, +91-8081737022',
    whatsapp: '919260933792',
    websiteUrl: 'https://marvellous-eucation.odoo.com/',
    mapsUrl: 'https://maps.google.com/?q=Birdpur+Siddharthnagar+Uttar+Pradesh',
    logoDataUrl: '',
    directorPhotoDataUrl: '',
    signatureDataUrl: '',
    sealDataUrl: '',
    privacyNotice:
      'Your registration details are collected solely to conduct this educational workshop, evaluate your quiz, issue and verify your digital certificate, and generate aggregated anonymous workshop analytics. Promotional calls or WhatsApp updates are sent only if you explicitly opt in below.',
    dataRetentionDays: '365',
    defaultEventId: '',
    gasWebhookUrl: '',
    googleSheetsAutoPull: '1',
    featuredCourseName: 'ADCA – 12 Months',
    featuredCourseOneTimeFee: '6400',
    featuredCourseMonthlyFee: '800',
    featuredCourseMonths: '12',
    featuredCourseBenefitsJson: JSON.stringify([
      'Free Admission',
      'Free Institute Bag',
      'Free ID Card',
      'Biometric Attendance',
      'Online Examination',
      'Learning Application',
      'Practical-Based Training',
      'CCC Included',
      'Advanced Excel Included',
      'AI Basics Included',
      'No Extra Examination Fee',
      'No Extra Certificate Fee',
    ]),
    coursesCatalogJson: JSON.stringify([
      { name: 'ADCA', duration: '12 Months', highlight: 'Complete Office, Tally Prime, Design, CCC, Excel & AI Basics' },
      { name: 'DCA', duration: '6 Months', highlight: 'Computer Fundamentals, MS Office, Internet & Practical Skills' },
      { name: 'CCC', duration: '3 Months', highlight: 'NIELIT CCC Exam Preparation & Digital Literacy' },
      { name: 'Advanced Excel', duration: '2 Months', highlight: 'Formulas, PivotTables, Dashboards & Office Automation' },
      { name: 'Tally Prime with GST', duration: '3 Months', highlight: 'Accounting, GST Filing, Billing & Inventory Management' },
      { name: 'Graphic Designing', duration: '3 Months', highlight: 'CorelDRAW, Photoshop, Social Media & Print Design' },
      { name: 'Video Editing', duration: '3 Months', highlight: 'Reels, YouTube Editing, Motion Titles & Color Grading' },
      { name: 'Artificial Intelligence', duration: '2 Months', highlight: 'Prompt Engineering, AI Productivity Tools & Career Workflows' },
      { name: 'Web Development', duration: '4 Months', highlight: 'HTML5, CSS3, JavaScript & Responsive Portfolio Websites' },
    ]),
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)');
  const txSettings = db.transaction(() => {
    for (const [k, v] of Object.entries(defaultSettings)) {
      insertSetting.run(k, v);
    }
    // Migrate legacy placeholder phone/WhatsApp values to updated institute numbers
    db.prepare(
      `UPDATE settings SET setting_value = ?
       WHERE setting_key = 'phone' AND setting_value IN ('', '+91-98390-00000', '+91-9999999999', '9839000000', '9999999999')`
    ).run('+91-9260933792, +91-8081737022');
    db.prepare(
      `UPDATE settings SET setting_value = ?
       WHERE setting_key = 'whatsapp' AND setting_value IN ('', '919839000000', '919999999999')`
    ).run('919260933792');
  });
  txSettings();

  // Seed 100 bilingual questions if empty
  const qCount = (db.prepare('SELECT COUNT(*) as c FROM questions').get() as { c: number }).c;
  if (qCount === 0) {
    const insertQ = db.prepare(`
      INSERT INTO questions (
        question_id, category, question_en, question_hi,
        option_a_en, option_a_hi, option_b_en, option_b_hi,
        option_c_en, option_c_hi, option_d_en, option_d_hi,
        correct_option, explanation_en, explanation_hi, difficulty, marks, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `);
    const txQ = db.transaction(() => {
      for (const q of QUESTION_BANK_100) {
        insertQ.run(
          q.questionId, q.category, q.questionEn, q.questionHi,
          q.optionAEn, q.optionAHi, q.optionBEn, q.optionBHi,
          q.optionCEn, q.optionCHi, q.optionDEn, q.optionDHi,
          q.correctOption, q.explanationEn, q.explanationHi, q.difficulty, q.marks
        );
      }
    });
    txQ();
  }

  // Migrate legacy placeholder website URL to MECI's real Odoo site
  db.prepare(
    "UPDATE settings SET setting_value = 'https://marvellous-eucation.odoo.com/' WHERE setting_key = 'websiteUrl' AND setting_value IN ('', 'https://marvellouseducation.in')"
  ).run();

  // Remove legacy placeholder event and purge any pre-seeded DEMO-* records once
  const legacyPlaceholder = db
    .prepare("SELECT event_id FROM events WHERE event_id = 'SU-2026-001'")
    .get() as { event_id: string } | undefined;
  const studentTotal = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  if (legacyPlaceholder && studentTotal === 0) {
    db.prepare("DELETE FROM events WHERE event_id = 'SU-2026-001'").run();
    db.prepare("UPDATE settings SET setting_value = '' WHERE setting_key = 'defaultEventId' AND setting_value = 'SU-2026-001'").run();
  }

  const demoPurgedFlag = (
    db.prepare("SELECT setting_value FROM settings WHERE setting_key = 'demoPurgedByUserRequest'").get() as
      | { setting_value: string }
      | undefined
  )?.setting_value;
  if (demoPurgedFlag !== '1') {
    clearDemoInstitutions(db);
    db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('demoClearedByAdmin', '1')").run();
    db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('demoPurgedByUserRequest', '1')").run();
  }

  // Clean up expired sessions on startup
  db.prepare('DELETE FROM sessions WHERE expires_at_ms <= ?').run(Date.now());
}

export function generateNextStudentId(): string {
  const year = new Date().getFullYear();
  const prefix = `MECI-${year}-`;
  const rows = db
    .prepare('SELECT student_id FROM students WHERE student_id LIKE ?')
    .all(`${prefix}%`) as Array<{ student_id: string }>;
  let maxNum = 0;
  for (const r of rows) {
    const num = Number.parseInt(r.student_id.slice(prefix.length), 10);
    if (Number.isFinite(num) && num > maxNum) maxNum = num;
  }
  let candidate = `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
  while (db.prepare('SELECT 1 FROM students WHERE student_id = ?').get(candidate)) {
    maxNum += 1;
    candidate = `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
  }
  return candidate;
}

export function seedDemoData() {
  db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('demoClearedByAdmin', '0')").run();
  return seedDemoInstitutions(db, {
    istNow,
    sha256,
    calculatePerformanceCategory,
    recomputeEventRanks,
  });
}

export function clearDemoData() {
  db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('demoClearedByAdmin', '1')").run();
  return clearDemoInstitutions(db);
}

export function logActivity(eventId: string, action: string, actorId: string, details = '') {
  const logId = `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  db.prepare(
    'INSERT INTO activity_logs (log_id, event_id, action, actor_id, timestamp, details) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(logId, eventId || '', action, actorId, istNow(), details);
}

export function getAllSettings(): Record<string, string> {
  const rows = db.prepare('SELECT setting_key, setting_value FROM settings').all() as Array<{
    setting_key: string;
    setting_value: string;
  }>;
  const map: Record<string, string> = {};
  let hasGasSecret = Boolean((process.env.GAS_WEBHOOK_SECRET || '').trim());
  for (const r of rows) {
    const lowerKey = r.setting_key.toLowerCase();
    if (
      lowerKey === 'adminpasswordhash' ||
      lowerKey === 'adminpassword' ||
      lowerKey === 'admin_password' ||
      lowerKey === 'password'
    ) {
      continue; // never leak password or hash
    }
    if (r.setting_key === 'gasWebhookSecret') {
      if (r.setting_value.trim().length > 0) hasGasSecret = true;
      continue; // write-only secret
    }
    map[r.setting_key] = r.setting_value;
  }
  map.gasWebhookSecretConfigured = hasGasSecret ? '1' : '0';
  return map;
}

export function getPublicSettings(): Record<string, string> {
  const all = getAllSettings();
  delete all.gasWebhookUrl;
  delete all.gasWebhookSecretConfigured;
  delete all.googleSpreadsheetId;
  delete all.googleSpreadsheetUrl;
  return all;
}

export function recomputeEventRanks(eventId: string) {
  const rows = db
    .prepare(
      `SELECT submission_id FROM quiz_submissions
       WHERE event_id = ?
       ORDER BY obtained_marks DESC, time_taken_seconds ASC, submitted_at_ms ASC`
    )
    .all(eventId) as Array<{ submission_id: string }>;

  const upd = db.prepare('UPDATE quiz_submissions SET rank_num = ? WHERE submission_id = ?');
  const tx = db.transaction(() => {
    rows.forEach((r, idx) => upd.run(idx + 1, r.submission_id));
  });
  tx();
}

export function issueCertificateRecord(
  studentId: string,
  eventId: string,
  studentName: string,
  certificateType: 'Certificate of Participation' | 'Certificate of Excellence' | 'Certificate of Achievement'
) {
  const existing = db
    .prepare('SELECT * FROM certificates WHERE student_id = ? AND event_id = ? AND certificate_type = ?')
    .get(studentId, eventId, certificateType) as Record<string, unknown> | undefined;
  if (existing) return existing;

  const evPrefix = eventId.split('-')[0]?.slice(0, 4).toUpperCase() || 'EV';
  const year = new Date().getFullYear();
  const prefix = `MECI-${evPrefix}-${year}-`;
  const existingIds = db
    .prepare('SELECT certificate_id FROM certificates WHERE certificate_id LIKE ?')
    .all(`${prefix}%`) as Array<{ certificate_id: string }>;
  let maxNum = 0;
  for (const r of existingIds) {
    const num = Number.parseInt(r.certificate_id.slice(prefix.length), 10);
    if (Number.isFinite(num) && num > maxNum) maxNum = num;
  }
  let certId = `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
  while (db.prepare('SELECT 1 FROM certificates WHERE certificate_id = ?').get(certId)) {
    maxNum += 1;
    certId = `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
  }
  const token = randomToken(24);
  const issueDate = istDateOnly();

  db.prepare(`
    INSERT INTO certificates (
      certificate_id, student_id, event_id, student_name, certificate_type,
      issue_date, verification_token, pdf_file_id, download_request_count,
      last_download_request, certificate_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '', 0, '', 'VALID')
  `).run(certId, studentId, eventId, studentName, certificateType, issueDate, token);

  logActivity(eventId, 'CERTIFICATE_ISSUED', studentId, `${certId} (${certificateType})`);
  return db.prepare('SELECT * FROM certificates WHERE certificate_id = ?').get(certId) as Record<string, unknown>;
}
