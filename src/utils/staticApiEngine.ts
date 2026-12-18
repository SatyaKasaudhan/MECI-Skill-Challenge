/**
 * Client-side static engine for GitHub Pages (`VITE_STATIC_MODE=true`).
 * Mirrors the Express + SQLite API contract in localStorage so the entire
 * MECI Skill Challenge platform (Landing, Live Leaderboard + Charts/SmartArt,
 * Registration, Bilingual Quiz, Instant A4 PDF Certificates, QR Verification,
 * Projector Mode, and Admin Dashboard) runs 100% live on GitHub Pages without
 * requiring a separate Node.js server.
 */
import { QUESTION_BANK_100, type SeedQuestion } from '../../server/questionBankData';
import { parseQuestionsCsv } from '../../server/csvQuestionParser';
import {
  DEFAULT_DIRECTOR_PHOTO_URL,
  DEFAULT_LOGO_URL,
  DEFAULT_SIGNATURE_URL,
  DEFAULT_WEBSITE_URL,
} from '../i18n';
import type { CertificateRecord, LeaderboardEntry, PublicSettings, WorkshopEvent } from '../types';
import { isValidGasUrl } from './routing';

const STORAGE_KEY = 'meci_gh_pages_store_v2';
const ENV_GAS_URL = String(import.meta.env.VITE_GAS_WEBHOOK_URL || '').trim();

function normalizeIndianMobile(raw: unknown): string {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

function randomCode(len = 3): string {
  return Math.random().toString(36).slice(2, 2 + len).toUpperCase().padEnd(len, 'X');
}

interface StaticStudent {
  student_id: string;
  event_id: string;
  full_name: string;
  mobile_number: string;
  email: string;
  institution: string;
  course: string;
  semester: string;
  city: string;
  interested_course: string;
  career_interest: string;
  knowledge_level: string;
  registration_time: string;
  marketing_consent: number;
  guardian_consent: number;
  guardian_name: string;
  recovery_code: string;
}

interface StaticSubmission {
  submission_id: string;
  student_id: string;
  event_id: string;
  total_questions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  obtained_marks: number;
  total_marks: number;
  percentage: number;
  start_time: string;
  submission_time: string;
  submitted_at_ms: number;
  time_taken_seconds: number;
  rank_num: number | null;
  performance: string;
  answers: Array<{
    question_id: string;
    selected_option: string;
    correct_option: string;
    is_correct: number;
    marks_awarded: number;
  }>;
}

interface StaticPoll {
  poll_id: string;
  event_id: string;
  poll_question: string;
  options: string[];
  status: 'OPEN' | 'CLOSED';
  start_time: string;
  votes: Record<string, string>; // student_id -> selected option
}

interface StaticLead {
  lead_id: string;
  student_id: string;
  event_id: string;
  student_name: string;
  mobile: string;
  interested_course: string;
  demo_class_date: string;
  consent_status: string;
  lead_status: string;
  follow_up_date: string;
  remarks: string;
  created_at: string;
}

interface StaticAttempt {
  attempt_id: string;
  student_id: string;
  event_id: string;
  question_ids: string[];
  saved_answers: Record<string, string>;
  marked_review: string[];
  started_at_ms: number;
  deadline_at_ms: number;
}

interface StaticStore {
  settings: PublicSettings;
  defaultEventId: string;
  events: WorkshopEvent[];
  eventQuestions: Record<string, string[]>;
  students: StaticStudent[];
  submissions: StaticSubmission[];
  certificates: CertificateRecord[];
  polls: StaticPoll[];
  leads: StaticLead[];
  attempts: Record<string, StaticAttempt>;
  studentSessions: Record<string, { studentId: string; eventId: string }>;
  adminTokens: string[];
  adminPasswordHash?: string;
  customQuestions?: SeedQuestion[];
  deletedQuestionIds?: string[];
}

function getAllStaticQuestions(store: StaticStore): SeedQuestion[] {
  const deleted = new Set(store.deletedQuestionIds || []);
  const map = new Map<string, SeedQuestion>();
  for (const q of QUESTION_BANK_100) {
    if (!deleted.has(q.questionId)) map.set(q.questionId, q);
  }
  for (const q of store.customQuestions || []) {
    if (!deleted.has(q.questionId)) map.set(q.questionId, q);
  }
  return Array.from(map.values());
}

function istNow(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const g = (k: string) => parts.find((p) => p.type === k)?.value || '00';
  return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}:${g('second')} IST`;
}

function dateOffset(days: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(Date.now() + days * 86400_000));
  const g = (k: string) => parts.find((p) => p.type === k)?.value || '00';
  return `${g('year')}-${g('month')}-${g('day')}`;
}

function maskName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Participant';
  if (parts.length === 1) {
    const p = parts[0];
    return p.length <= 2 ? `${p[0]}*` : `${p.slice(0, 2)}${'*'.repeat(Math.min(4, p.length - 2))}`;
  }
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function perfCategory(pct: number) {
  if (pct >= 90) {
    return {
      label: 'Outstanding',
      labelHi: 'उत्कृष्ट (Outstanding)',
      feedbackEn: 'Exceptional grasp of modern digital skills and AI concepts. Keep building practical projects to lead in your career.',
      feedbackHi: 'आधुनिक डिजिटल कौशल और AI अवधारणाओं पर आपकी पकड़ अद्भुत है। अपने करियर में आगे रहने के लिए प्रैक्टिकल प्रोजेक्ट्स बनाते रहें।',
    };
  }
  if (pct >= 75) {
    return {
      label: 'Excellent',
      labelHi: 'अति उत्तम (Excellent)',
      feedbackEn: 'Strong command of practical computer fundamentals and digital tools. You qualify for our Certificate of Excellence!',
      feedbackHi: 'व्यावहारिक कंप्यूटर और डिजिटल टूल्स पर आपकी समझ बहुत मजबूत है। आप उत्कृष्टता प्रमाणपत्र के लिए पात्र हैं!',
    };
  }
  if (pct >= 60) {
    return {
      label: 'Very Good',
      labelHi: 'बहुत अच्छा (Very Good)',
      feedbackEn: 'Solid foundation in digital literacy and workplace skills. Regular hands-on practice will quickly take you to the top tier.',
      feedbackHi: 'डिजिटल साक्षरता में आपकी नींव मजबूत है। नियमित प्रैक्टिकल अभ्यास आपको शीर्ष स्तर पर ले जाएगा।',
    };
  }
  if (pct >= 40) {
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

function makeDefaultSettings(): PublicSettings {
  return {
    instituteName: 'Marvellous Education Computer Institute (MECI)',
    instituteShortName: 'MECI',
    tagline: 'Learn. Participate. Achieve.',
    location: 'Birdpur, Siddharthnagar, Uttar Pradesh',
    directorName: 'Satya Kasaudhan',
    directorTitle: 'Director',
    phone: '+91-9260933792, +91-8081737022',
    whatsapp: '919260933792',
    websiteUrl: DEFAULT_WEBSITE_URL,
    mapsUrl: 'https://maps.google.com/?q=Birdpur+Siddharthnagar+Uttar+Pradesh',
    privacyNotice: 'Participant details are used strictly for workshop administration, quiz evaluation, and QR-verified digital certificates.',
    dataRetentionDays: '365',
    defaultEventId: '',
    gasWebhookUrl: ENV_GAS_URL,
    googleSheetsAutoPull: '1',
    featuredCourseName: 'ADCA — 12 Months Diploma Program',
    featuredCourseOneTimeFee: '6400',
    featuredCourseMonthlyFee: '800',
    featuredCourseMonths: '12',
    featuredCourseBenefitsJson: JSON.stringify([
      'Practical lab training on modern systems',
      'MS Office, Tally Prime with GST, Web & AI tools',
      'Printed notes & project portfolio guidance',
      'Recognized completion diploma & career counseling',
    ]),
    coursesCatalogJson: JSON.stringify([
      { name: 'ADCA', duration: '12 Months', highlight: 'Complete job-ready computer diploma with Office, Tally, Web & AI.' },
      { name: 'DCA', duration: '6 Months', highlight: 'Essential computer fundamentals, MS Office & internet mastery.' },
      { name: 'CCC', duration: '3 Months', highlight: 'NIELIT CCC preparation for government & banking exams.' },
      { name: 'Tally Prime with GST', duration: '3 Months', highlight: 'Practical accounting, GST billing, payroll & inventory.' },
      { name: 'Advanced Excel', duration: '2 Months', highlight: 'Formulas, PivotTables, Dashboards & office automation.' },
      { name: 'Graphic Designing', duration: '3 Months', highlight: 'Photoshop, CorelDRAW, branding & social media graphics.' },
      { name: 'Video Editing', duration: '2 Months', highlight: 'Reels, YouTube editing, motion titles & color grading.' },
      { name: 'Artificial Intelligence', duration: '2 Months', highlight: 'Prompt engineering, AI productivity & real-world workflows.' },
      { name: 'Web Development', duration: '4 Months', highlight: 'HTML, CSS, JavaScript & live portfolio website building.' },
    ]),
    logoDataUrl: DEFAULT_LOGO_URL,
    directorPhotoDataUrl: DEFAULT_DIRECTOR_PHOTO_URL,
    signatureDataUrl: DEFAULT_SIGNATURE_URL,
    sealDataUrl: '',
  };
}

function createEmptyStore(): StaticStore {
  return {
    settings: makeDefaultSettings(),
    defaultEventId: '',
    events: [],
    eventQuestions: {},
    students: [],
    submissions: [],
    certificates: [],
    polls: [],
    leads: [],
    attempts: {},
    studentSessions: {},
    adminTokens: [],
  };
}

const STATIC_SYNC_TABS = [
  'Events',
  'Questions',
  'Students',
  'QuizSubmissions',
  'Certificates',
  'AdmissionLeads',
  'LivePolls',
  'Settings',
] as const;

function buildStaticSheetsSnapshot(store: StaticStore): Record<string, string[][]> {
  const sCell = (v: unknown) => String(v ?? '');
  return {
    Events: [
      ['EventID', 'EventName', 'InstitutionName', 'EventDate', 'Duration', 'Instructor', 'RegistrationStatus', 'WorkshopStatus', 'QuizStatus', 'CertificateStatus', 'CreatedAt'],
      ...store.events.map((e) => [
        e.event_id, e.event_name, e.institution_name, e.event_date, e.duration || '', e.instructor,
        e.registration_status, e.workshop_status, e.quiz_status, e.certificate_status, e.created_at,
      ].map(sCell)),
    ],
    Students: [
      ['StudentID', 'EventID', 'FullName', 'MobileNumber', 'Email', 'Institution', 'Course', 'Semester', 'City', 'InterestedCourse', 'KnowledgeLevel', 'RegistrationTime', 'PrivacyConsent', 'MarketingConsent'],
      ...store.students.map((s) => [
        s.student_id, s.event_id, s.full_name, s.mobile_number, s.email, s.institution,
        s.course, s.semester, s.city, s.interested_course, s.knowledge_level, s.registration_time,
        'YES', s.marketing_consent ? 'YES' : 'NO',
      ].map(sCell)),
    ],
    Questions: [
      ['QuestionID', 'Category', 'QuestionEnglish', 'QuestionHindi', 'OptionAEnglish', 'OptionAHindi', 'OptionBEnglish', 'OptionBHindi', 'OptionCEnglish', 'OptionCHindi', 'OptionDEnglish', 'OptionDHindi', 'CorrectOption', 'ExplanationEnglish', 'ExplanationHindi', 'Difficulty', 'Marks', 'Status'],
      ...getAllStaticQuestions(store).map((q) => [
        q.questionId, q.category, q.questionEn, q.questionHi,
        q.optionAEn, q.optionAHi, q.optionBEn, q.optionBHi,
        q.optionCEn, q.optionCHi, q.optionDEn, q.optionDHi,
        q.correctOption, q.explanationEn, q.explanationHi, q.difficulty, q.marks, 'ACTIVE',
      ].map(sCell)),
    ],
    EventQuestions: [
      ['EventID', 'QuestionID', 'DisplayOrder', 'TimeLimit', 'ReleaseStatus'],
      ...Object.entries(store.eventQuestions).flatMap(([evId, qIds]) =>
        qIds.map((qid, idx) => [evId, qid, String(idx + 1), '45', 'LOCKED'])
      ),
    ],
    QuizSubmissions: [
      ['SubmissionID', 'StudentID', 'EventID', 'TotalQuestions', 'Attempted', 'Correct', 'Incorrect', 'Unattempted', 'ObtainedMarks', 'TotalMarks', 'Percentage', 'StartTime', 'SubmissionTime', 'TimeTaken', 'Rank', 'Performance'],
      ...store.submissions.map((q) => [
        q.submission_id, q.student_id, q.event_id, q.total_questions, q.attempted, q.correct,
        q.incorrect, q.unattempted, q.obtained_marks, q.total_marks, q.percentage, q.start_time,
        q.submission_time, q.time_taken_seconds, q.rank_num ?? '', q.performance,
      ].map(sCell)),
    ],
    StudentAnswers: [['SubmissionID', 'StudentID', 'EventID', 'QuestionID', 'SelectedOption', 'CorrectOption', 'IsCorrect', 'MarksAwarded']],
    Certificates: [
      ['CertificateID', 'StudentID', 'EventID', 'StudentName', 'CertificateType', 'IssueDate', 'VerificationToken', 'PDFFileID', 'DownloadRequestCount', 'LastDownloadRequest', 'CertificateStatus'],
      ...store.certificates.map((c) => [
        c.certificate_id, c.student_id, c.event_id, c.student_name, c.certificate_type,
        c.issue_date, c.verification_token, '', c.download_request_count, c.last_download_request, c.certificate_status,
      ].map(sCell)),
    ],
    AdmissionLeads: [
      ['LeadID', 'StudentID', 'EventID', 'StudentName', 'Mobile', 'InterestedCourse', 'DemoClassDate', 'ConsentStatus', 'LeadStatus', 'FollowUpDate', 'Remarks'],
      ...store.leads.map((l) => [
        l.lead_id, l.student_id, l.event_id, l.student_name, l.mobile, l.interested_course,
        l.demo_class_date, l.consent_status, l.lead_status, l.follow_up_date, l.remarks,
      ].map(sCell)),
    ],
    LivePolls: [
      ['PollID', 'EventID', 'PollQuestion', 'Options', 'Status', 'StartTime', 'EndTime'],
      ...store.polls.map((p) => [
        p.poll_id, p.event_id, p.poll_question, JSON.stringify(p.options), p.status, p.start_time, '',
      ].map(sCell)),
    ],
    PollResponses: [['PollID', 'StudentID', 'SelectedOption', 'ResponseTime']],
    Settings: [
      ['SettingKey', 'SettingValue'],
      ...Object.entries(store.settings)
        .filter(([k]) => !k.endsWith('DataUrl') && k !== 'gasWebhookSecretConfigured')
        .map(([k, v]) => [k, sCell(v)]),
    ],
    ActivityLogs: [['LogID', 'EventID', 'Action', 'ActorID', 'Timestamp', 'Details']],
  };
}

async function callBrowserGasWebhook<T = Record<string, unknown>>(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<T> {
  const url = String(webhookUrl || '').trim();
  if (!url || (!url.startsWith('https://script.google.com/') && !url.startsWith('https://script.googleusercontent.com/'))) {
    throw new Error('Google Apps Script Web App URL must start with https://script.google.com/ or https://script.googleusercontent.com/.');
  }
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('Apps Script did not return valid JSON. Verify Web App access is set to "Anyone".');
  }
  if (!res.ok || parsed.ok === false) {
    throw new Error(String(parsed.error || `Apps Script error (${res.status})`));
  }
  return parsed as T;
}

function importRowsIntoStaticStore(store: StaticStore, sheetName: string, rows: unknown[][]): number {
  if (!Array.isArray(rows) || rows.length < 2) return 0;
  let imported = 0;

  if (sheetName === 'Events') {
    for (let i = 1; i < rows.length; i++) {
      const c = (rows[i] || []).map((x) => String(x ?? '').trim());
      const evId = c[0].toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!evId || !c[1] || !c[2]) continue;
      const existing = store.events.find((e) => e.event_id === evId);
      const regStatus = c[6]?.toUpperCase() === 'CLOSED' ? 'CLOSED' : 'OPEN';
      const wsStatus = (['UPCOMING', 'LIVE', 'PAUSED', 'ENDED'].includes((c[7] || '').toUpperCase())
        ? c[7].toUpperCase()
        : 'UPCOMING') as WorkshopEvent['workshop_status'];
      const qStatus = (['LOCKED', 'ACTIVE', 'CLOSED'].includes((c[8] || '').toUpperCase())
        ? c[8].toUpperCase()
        : 'LOCKED') as WorkshopEvent['quiz_status'];
      const certStatus = (['AUTO', 'RELEASED', 'HOLD'].includes((c[9] || '').toUpperCase())
        ? c[9].toUpperCase()
        : 'AUTO') as WorkshopEvent['certificate_status'];
      if (existing) {
        existing.event_name = c[1];
        existing.institution_name = c[2];
        existing.event_date = c[3] || existing.event_date;
        existing.duration = c[4] || '';
        existing.instructor = c[5] || existing.instructor;
        existing.registration_status = regStatus;
        existing.workshop_status = wsStatus;
        existing.quiz_status = qStatus;
        existing.certificate_status = certStatus;
      } else {
        store.events.push({
          event_id: evId,
          event_name: c[1],
          institution_name: c[2],
          event_date: c[3] || dateOffset(0),
          duration: c[4] || '',
          instructor: c[5] || store.settings.directorName,
          registration_status: regStatus,
          workshop_status: wsStatus,
          quiz_status: qStatus,
          certificate_status: certStatus,
          quiz_mode: 'INDEPENDENT',
          total_questions: 15,
          marks_per_question: 1,
          negative_marking: 0,
          passing_percentage: 40,
          quiz_duration_minutes: 10,
          question_timer_seconds: 45,
          certificate_type: 'Participation',
          excellence_threshold: 80,
          review_released: 0,
          leaderboard_finalized: 0,
          minor_consent_required: 0,
          active_question_order: 0,
          reveal_active_answer: 0,
          presenter_slide: 'WELCOME',
          is_archived: 0,
          created_at: c[10] || istNow(),
        });
        store.eventQuestions[evId] = QUESTION_BANK_100.slice(0, 15).map((q) => q.questionId);
      }
      imported++;
    }
    if (!store.defaultEventId && store.events.length > 0) {
      const liveEv = store.events.find((e) => e.workshop_status === 'LIVE');
      store.defaultEventId = liveEv?.event_id || store.events[0].event_id;
    }
  } else if (sheetName === 'Students') {
    for (let i = 1; i < rows.length; i++) {
      const c = (rows[i] || []).map((x) => String(x ?? '').trim());
      const mob = normalizeIndianMobile(c[3]);
      if (!c[2] || !mob) continue;
      const evId = store.events.some((e) => e.event_id === c[1]) ? c[1] : store.events[0]?.event_id || '';
      if (!evId) continue;
      const sid = c[0] || `MECI-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}${i}`;
      const existing = store.students.find((s) => s.student_id === sid);
      if (existing) {
        existing.event_id = evId;
        existing.full_name = c[2];
        existing.mobile_number = mob;
        existing.email = c[4] || '';
        existing.institution = c[5] || existing.institution;
        existing.course = c[6] || existing.course;
        existing.semester = c[7] || existing.semester;
        existing.city = c[8] || '';
        existing.interested_course = c[9] || 'Not Decided';
        existing.knowledge_level = c[10] || 'Beginner';
        existing.registration_time = c[11] || existing.registration_time;
      } else {
        store.students.push({
          student_id: sid,
          event_id: evId,
          full_name: c[2],
          mobile_number: mob,
          email: c[4] || '',
          institution: c[5] || 'Workshop Institution',
          course: c[6] || 'Student',
          semester: c[7] || 'Current',
          city: c[8] || '',
          interested_course: c[9] || 'Not Decided',
          career_interest: '',
          knowledge_level: c[10] || 'Beginner',
          registration_time: c[11] || istNow(),
          marketing_consent: c[13]?.toUpperCase() === 'YES' ? 1 : 0,
          guardian_consent: 0,
          guardian_name: '',
          recovery_code: String(100000 + (i % 899999)),
        });
      }
      imported++;
    }
  } else if (sheetName === 'QuizSubmissions') {
    const touchedEvents = new Set<string>();
    for (let i = 1; i < rows.length; i++) {
      const c = (rows[i] || []).map((x) => String(x ?? '').trim());
      if (!c[0] || !c[1] || !c[2]) continue;
      const totalQ = Number(c[3] || 15);
      const attempted = Number(c[4] || 0);
      const correct = Number(c[5] || 0);
      const incorrect = Number(c[6] || 0);
      const unattempted = Number(c[7] || Math.max(0, totalQ - attempted));
      const obtained = Number(c[8] || 0);
      const totalMarks = Number(c[9] || totalQ);
      const pct = Number(c[10] || (totalMarks > 0 ? Number(((obtained / totalMarks) * 100).toFixed(1)) : 0));
      const timeSec = Number(c[13] || 0);
      const existing = store.submissions.find((s) => s.submission_id === c[0]);
      if (existing) {
        existing.obtained_marks = obtained;
        existing.total_marks = totalMarks;
        existing.percentage = pct;
        existing.time_taken_seconds = timeSec;
        existing.performance = c[15] || perfCategory(pct).label;
      } else {
        store.submissions.push({
          submission_id: c[0],
          student_id: c[1],
          event_id: c[2],
          total_questions: totalQ,
          attempted,
          correct,
          incorrect,
          unattempted,
          obtained_marks: obtained,
          total_marks: totalMarks,
          percentage: pct,
          start_time: c[11] || istNow(),
          submission_time: c[12] || istNow(),
          submitted_at_ms: Date.now() + i,
          time_taken_seconds: timeSec,
          rank_num: c[14] ? Number(c[14]) : null,
          performance: c[15] || perfCategory(pct).label,
          answers: [],
        });
      }
      touchedEvents.add(c[2]);
      imported++;
    }
    touchedEvents.forEach((evId) => recomputeRanks(store, evId));
  } else if (sheetName === 'Certificates') {
    for (let i = 1; i < rows.length; i++) {
      const c = (rows[i] || []).map((x) => String(x ?? '').trim());
      if (!c[0] || !c[3]) continue;
      const status = c[10]?.toUpperCase() === 'REVOKED' ? 'REVOKED' : 'VALID';
      const existing = store.certificates.find((x) => x.certificate_id === c[0]);
      if (existing) {
        existing.student_name = c[3];
        existing.certificate_type = c[4] || existing.certificate_type;
        existing.certificate_status = status;
      } else {
        store.certificates.push({
          certificate_id: c[0],
          student_id: c[1] || '',
          event_id: c[2] || '',
          student_name: c[3],
          certificate_type: c[4] || 'Certificate of Participation',
          issue_date: c[5] || dateOffset(0),
          verification_token: c[6] || `ghv_${c[0].toLowerCase().replace(/[^a-z0-9]/g, '')}`,
          download_request_count: Number(c[8] || 0),
          last_download_request: c[9] || '',
          certificate_status: status,
        });
      }
      imported++;
    }
  } else if (sheetName === 'AdmissionLeads') {
    for (let i = 1; i < rows.length; i++) {
      const c = (rows[i] || []).map((x) => String(x ?? '').trim());
      const mob = normalizeIndianMobile(c[4]);
      if (!c[3] || !mob) continue;
      const leadId = c[0] || `LEAD-SH-${Date.now()}-${i}`;
      const idx = store.leads.findIndex((l) => l.lead_id === leadId);
      const rec: StaticLead = {
        lead_id: leadId,
        student_id: c[1] || '',
        event_id: c[2] || '',
        student_name: c[3],
        mobile: mob,
        interested_course: c[5] || 'ADCA',
        demo_class_date: c[6] || '',
        consent_status: c[7] || 'SHEET_IMPORT',
        lead_status: c[8] || 'NEW',
        follow_up_date: c[9] || '',
        remarks: c[10] || '',
        created_at: istNow(),
      };
      if (idx >= 0) store.leads[idx] = rec;
      else store.leads.push(rec);
      imported++;
    }
  } else if (sheetName === 'LivePolls') {
    for (let i = 1; i < rows.length; i++) {
      const c = (rows[i] || []).map((x) => String(x ?? '').trim());
      if (!c[0] || !c[1] || !c[2]) continue;
      let opts: string[] = [];
      try {
        const p = JSON.parse(c[3] || '[]');
        if (Array.isArray(p)) opts = p.map(String);
      } catch {
        opts = (c[3] || '').split('|').map((s) => s.trim()).filter(Boolean);
      }
      const existing = store.polls.find((p) => p.poll_id === c[0]);
      if (existing) {
        existing.poll_question = c[2];
        existing.options = opts;
        existing.status = c[4]?.toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED';
      } else {
        store.polls.push({
          poll_id: c[0],
          event_id: c[1],
          poll_question: c[2],
          options: opts,
          status: c[4]?.toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED',
          start_time: c[5] || istNow(),
          votes: {},
        });
      }
      imported++;
    }
  } else if (sheetName === 'Settings') {
    const editableKeys = new Set([
      'instituteName', 'instituteShortName', 'tagline', 'location', 'directorName', 'directorTitle',
      'phone', 'whatsapp', 'websiteUrl', 'mapsUrl', 'privacyNotice', 'dataRetentionDays',
      'defaultEventId', 'featuredCourseName', 'featuredCourseOneTimeFee', 'featuredCourseMonthlyFee',
      'featuredCourseMonths', 'featuredCourseBenefitsJson', 'coursesCatalogJson',
    ]);
    for (let i = 1; i < rows.length; i++) {
      const c = (rows[i] || []).map((x) => String(x ?? '').trim());
      if (c[0] && editableKeys.has(c[0])) {
        (store.settings as unknown as Record<string, string>)[c[0]] = c[1] ?? '';
        if (c[0] === 'defaultEventId') store.defaultEventId = c[1] ?? '';
        imported++;
      }
    }
  }

  return imported;
}

let lastStaticAutoPullMs = 0;
let staticAutoPullPromise: Promise<Record<string, number>> | null = null;

export function registerExternalGasWebhookUrl(url: string): void {
  const trimmed = String(url || '').trim();
  if (!trimmed || !isValidGasUrl(trimmed)) return;
  const store = loadStore();
  if (store.settings.gasWebhookUrl !== trimmed) {
    store.settings.gasWebhookUrl = trimmed;
    store.settings.googleSheetsAutoPull = store.settings.googleSheetsAutoPull || '1';
    saveStore(store);
    lastStaticAutoPullMs = 0;
  }
}

export function getRegisteredGasWebhookUrl(): string {
  const store = loadStore();
  return String(store.settings.gasWebhookUrl || ENV_GAS_URL || '').trim();
}

async function pullAllStaticGas(store: StaticStore, force = false): Promise<Record<string, number>> {
  const url = (store.settings.gasWebhookUrl || ENV_GAS_URL || '').trim();
  if (!url) return {};
  if (!force && store.settings.googleSheetsAutoPull === '0') return {};
  if (staticAutoPullPromise) return staticAutoPullPromise;
  const now = Date.now();
  if (!force && now - lastStaticAutoPullMs < 4_000) return {};

  lastStaticAutoPullMs = now;
  const task = (async () => {
    let sheetsMap: Record<string, string[][]> = {};
    try {
      const res = await callBrowserGasWebhook<{ ok: boolean; sheets?: Record<string, string[][]> }>(url, {
        action: 'READ_ALL',
        sheetNames: [...STATIC_SYNC_TABS],
      });
      sheetsMap = res.sheets || {};
    } catch {
      for (const tab of STATIC_SYNC_TABS) {
        try {
          const r = await callBrowserGasWebhook<{ ok: boolean; rows?: string[][] }>(url, {
            action: 'READ_SHEET',
            sheetName: tab,
          });
          if (Array.isArray(r.rows)) sheetsMap[tab] = r.rows;
        } catch {
          // ignore
        }
      }
    }
    const latest = loadStore();
    const counts: Record<string, number> = {};
    for (const tab of STATIC_SYNC_TABS) {
      counts[tab] = importRowsIntoStaticStore(latest, tab, sheetsMap[tab] || []);
    }
    // Sync mutations back onto caller's in-memory store reference as well
    store.settings = latest.settings;
    store.defaultEventId = latest.defaultEventId;
    store.events = latest.events;
    store.eventQuestions = latest.eventQuestions;
    store.students = latest.students;
    store.submissions = latest.submissions;
    store.certificates = latest.certificates;
    store.polls = latest.polls;
    store.leads = latest.leads;
    saveStore(store);
    return counts;
  })();

  staticAutoPullPromise = task;
  try {
    return await task;
  } finally {
    staticAutoPullPromise = null;
  }
}

async function mirrorStaticRowToGasAsync(
  store: StaticStore,
  sheetName: string,
  keyColumn: string,
  keyValue: string,
  row: unknown[],
  maxWaitMs = 7000
): Promise<void> {
  const url = (store.settings.gasWebhookUrl || ENV_GAS_URL || '').trim();
  if (!url) return;
  const reqPromise = callBrowserGasWebhook(url, {
    action: 'UPSERT_ROW',
    sheetName,
    keyColumn,
    keyValue,
    row: row.map((v) => String(v ?? '')),
  }).catch(() => undefined);

  await Promise.race([
    reqPromise,
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}

async function mirrorStaticDeleteToGasAsync(
  store: StaticStore,
  sheetName: string,
  keyColumn: string,
  keyValue: string,
  maxWaitMs = 6000
): Promise<void> {
  const url = (store.settings.gasWebhookUrl || ENV_GAS_URL || '').trim();
  if (!url) return;
  const reqPromise = callBrowserGasWebhook(url, {
    action: 'DELETE_ROW',
    sheetName,
    keyColumn,
    keyValue,
  }).catch(() => undefined);

  await Promise.race([
    reqPromise,
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}

function recomputeRanks(store: StaticStore, eventId: string): void {
  const subs = store.submissions
    .filter((s) => s.event_id === eventId)
    .sort((a, b) => {
      if (b.obtained_marks !== a.obtained_marks) return b.obtained_marks - a.obtained_marks;
      if (a.time_taken_seconds !== b.time_taken_seconds) return a.time_taken_seconds - b.time_taken_seconds;
      return a.submitted_at_ms - b.submitted_at_ms;
    });
  subs.forEach((s, idx) => {
    s.rank_num = idx + 1;
  });
}

function loadStore(): StaticStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaticStore;
      if (parsed && Array.isArray(parsed.events) && parsed.settings) {
        // Ensure asset paths reflect current base URL
        parsed.settings.logoDataUrl = parsed.settings.logoDataUrl || DEFAULT_LOGO_URL;
        parsed.settings.directorPhotoDataUrl = parsed.settings.directorPhotoDataUrl || DEFAULT_DIRECTOR_PHOTO_URL;
        parsed.settings.signatureDataUrl = parsed.settings.signatureDataUrl || DEFAULT_SIGNATURE_URL;
        // Migrate legacy placeholder phone/WhatsApp values
        const oldPhones = new Set(['', '+91-98390-00000', '+91-9999999999', '9839000000', '9999999999']);
        const oldWhatsapps = new Set(['', '919839000000', '919999999999']);
        if (oldPhones.has(String(parsed.settings.phone || '').trim())) {
          parsed.settings.phone = '+91-9260933792, +91-8081737022';
        }
        if (oldWhatsapps.has(String(parsed.settings.whatsapp || '').trim())) {
          parsed.settings.whatsapp = '919260933792';
        }
        return parsed;
      }
    }
  } catch {
    // rebuild fresh seed
  }
  const fresh = createEmptyStore();
  saveStore(fresh);
  return fresh;
}

function saveStore(store: StaticStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function withEventCounts(store: StaticStore, ev: WorkshopEvent): WorkshopEvent {
  const regCount = store.students.filter((s) => s.event_id === ev.event_id).length;
  const subCount = store.submissions.filter((q) => q.event_id === ev.event_id).length;
  const linkedCount = (store.eventQuestions[ev.event_id] || []).length || ev.total_questions || 15;
  return {
    ...ev,
    registered_count: regCount,
    student_count: regCount,
    submission_count: subCount,
    linked_question_count: linkedCount,
  };
}

function buildLeaderboardEntries(store: StaticStore, eventId?: string): LeaderboardEntry[] {
  const subs = store.submissions
    .filter((s) => (!eventId ? true : s.event_id === eventId))
    .sort((a, b) => {
      if (b.percentage !== a.percentage) return b.percentage - a.percentage;
      if (b.obtained_marks !== a.obtained_marks) return b.obtained_marks - a.obtained_marks;
      if (a.time_taken_seconds !== b.time_taken_seconds) return a.time_taken_seconds - b.time_taken_seconds;
      return a.submitted_at_ms - b.submitted_at_ms;
    })
    .slice(0, 25);

  return subs.map((s, idx) => {
    const st = store.students.find((x) => x.student_id === s.student_id);
    const ev = store.events.find((x) => x.event_id === s.event_id);
    return {
      rank: idx + 1,
      alias: maskName(st?.full_name || 'Participant'),
      participantCode: s.student_id.slice(-5),
      eventId: s.event_id,
      eventName: ev?.event_name,
      institutionName: ev?.institution_name,
      score: s.obtained_marks,
      totalMarks: s.total_marks,
      percentage: s.percentage,
      timeTakenSeconds: s.time_taken_seconds,
      performance: s.performance,
      submissionTime: s.submission_time,
    };
  });
}

function httpError(status: number, message: string, extra: Record<string, unknown> = {}): never {
  const err = new Error(message) as Error & { status: number; data: Record<string, unknown> };
  err.status = status;
  err.data = { error: message, ...extra };
  throw err;
}

export async function handleStaticApiRequest<T>(
  rawUrl: string,
  options: { method?: string; body?: unknown; token?: string } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = (options.body || {}) as Record<string, unknown>;
  const token = options.token || '';
  const parsed = new URL(rawUrl, 'https://meci.local');
  const pathname = parsed.pathname;
  const params = parsed.searchParams;

  const store = loadStore();

  // 1. PUBLIC BOOTSTRAP
  if (method === 'GET' && pathname === '/api/public/bootstrap') {
    await pullAllStaticGas(store).catch(() => {});
    const reqEvId = params.get('eventId') || '';
    const found =
      (reqEvId ? store.events.find((e) => e.event_id === reqEvId) : undefined) ||
      store.events.find((e) => e.event_id === store.defaultEventId && e.is_archived === 0) ||
      store.events.find((e) => e.workshop_status === 'LIVE' && e.is_archived === 0) ||
      store.events.find((e) => e.is_archived === 0) ||
      store.events[0] ||
      null;
    return {
      settings: store.settings,
      event: found ? withEventCounts(store, found) : null,
      activeEvents: store.events
        .filter((e) => e.is_archived === 0)
        .map((e) => ({
          event_id: e.event_id,
          event_name: e.event_name,
          institution_name: e.institution_name,
          event_date: e.event_date,
          workshop_status: e.workshop_status,
          registration_status: e.registration_status,
        })),
    } as T;
  }

  // 2. PUBLIC GLOBAL LEADERBOARD
  if (method === 'GET' && pathname === '/api/public/leaderboard') {
    await pullAllStaticGas(store).catch(() => {});
    const entries = buildLeaderboardEntries(store);
    const totalSubmissions = store.submissions.length;
    const avgPct =
      totalSubmissions > 0
        ? Number((store.submissions.reduce((a, b) => a + b.percentage, 0) / totalSubmissions).toFixed(1))
        : 0;
    const highPct =
      totalSubmissions > 0 ? Math.max(...store.submissions.map((s) => s.percentage)) : 0;
    const fastest =
      totalSubmissions > 0 ? Math.min(...store.submissions.map((s) => s.time_taken_seconds)) : null;

    return {
      scope: 'ALL',
      eventId: 'ALL',
      eventName: 'MECI Skill Challenge — All Active Workshops',
      institutionName: `Across ${store.events.length} Active Workshops`,
      leaderboardFinalized: false,
      totalParticipants: store.students.length,
      totalSubmissions,
      averagePercentage: avgPct,
      highestPercentage: highPct,
      fastestTimeSeconds: fastest,
      updatedAt: istNow(),
      top10: entries.slice(0, 10),
      entries,
    } as T;
  }

  // 3. PUBLIC EVENT LEADERBOARD
  const lbMatch = pathname.match(/^\/api\/public\/leaderboard\/([^/]+)$/);
  if (method === 'GET' && lbMatch) {
    await pullAllStaticGas(store).catch(() => {});
    const evId = decodeURIComponent(lbMatch[1]);
    const ev = store.events.find((e) => e.event_id === evId);
    if (!ev) httpError(404, 'Event not found.');
    const entries = buildLeaderboardEntries(store, evId);
    const evSubs = store.submissions.filter((s) => s.event_id === evId);
    const totalSubmissions = evSubs.length;
    const avgPct =
      totalSubmissions > 0
        ? Number((evSubs.reduce((a, b) => a + b.percentage, 0) / totalSubmissions).toFixed(1))
        : 0;
    const highPct = totalSubmissions > 0 ? Math.max(...evSubs.map((s) => s.percentage)) : 0;
    const fastest = totalSubmissions > 0 ? Math.min(...evSubs.map((s) => s.time_taken_seconds)) : null;

    return {
      scope: 'EVENT',
      eventId: ev.event_id,
      eventName: ev.event_name,
      institutionName: ev.institution_name,
      eventDate: ev.event_date,
      workshopStatus: ev.workshop_status,
      quizStatus: ev.quiz_status,
      leaderboardFinalized: ev.leaderboard_finalized === 1,
      totalParticipants: store.students.filter((s) => s.event_id === evId).length,
      totalSubmissions,
      averagePercentage: avgPct,
      highestPercentage: highPct,
      fastestTimeSeconds: fastest,
      updatedAt: istNow(),
      top10: entries.slice(0, 10),
      entries,
    } as T;
  }

  // 4. PUBLIC PRESENTER
  const presMatch = pathname.match(/^\/api\/public\/presenter\/([^/]+)$/);
  if (method === 'GET' && presMatch) {
    await pullAllStaticGas(store).catch(() => {});
    const evId = decodeURIComponent(presMatch[1]);
    const ev = store.events.find((e) => e.event_id === evId) || store.events[0];
    if (!ev) httpError(404, 'Workshop event not found.');
    const poll = store.polls.find((p) => p.event_id === ev.event_id && p.status === 'OPEN') || store.polls.find((p) => p.event_id === ev.event_id) || null;
    return {
      settings: store.settings,
      event: {
        eventId: ev.event_id,
        eventName: ev.event_name,
        institutionName: ev.institution_name,
        eventDate: ev.event_date,
        duration: ev.duration,
        instructor: ev.instructor,
        workshopStatus: ev.workshop_status,
        quizStatus: ev.quiz_status,
        quizMode: ev.quiz_mode,
        presenterSlide: ev.presenter_slide,
        countdownEndIso: ev.countdown_end_iso || null,
        leaderboardFinalized: ev.leaderboard_finalized === 1,
      },
      counts: {
        registeredCount: store.students.filter((s) => s.event_id === ev.event_id).length,
        submittedCount: store.submissions.filter((s) => s.event_id === ev.event_id).length,
      },
      poll: poll
        ? {
            pollId: poll.poll_id,
            question: poll.poll_question,
            status: poll.status,
            options: poll.options.map((label) => ({
              label,
              count: Object.values(poll.votes).filter((v) => v === label).length,
            })),
            totalVotes: Object.keys(poll.votes).length,
          }
        : null,
      liveQuestion: null,
      leaderboard: buildLeaderboardEntries(store, ev.event_id).slice(0, 10),
    } as T;
  }

  // 5. PUBLIC CERTIFICATE VERIFICATION
  if (method === 'GET' && pathname === '/api/public/verify') {
    await pullAllStaticGas(store).catch(() => {});
    const tok = (params.get('token') || '').trim();
    const certId = (params.get('certificateId') || '').trim();
    const cert = store.certificates.find(
      (c) =>
        (tok && (c.verification_token === tok || c.certificate_id.toUpperCase() === tok.toUpperCase())) ||
        (certId && c.certificate_id.toUpperCase() === certId.toUpperCase())
    );
    if (!cert) {
      return { valid: false, status: 'NOT_FOUND', message: 'No official MECI certificate matches that ID or verification token.' } as T;
    }
    const ev = store.events.find((e) => e.event_id === cert.event_id);
    return {
      valid: cert.certificate_status === 'VALID',
      status: cert.certificate_status,
      certificateId: cert.certificate_id,
      studentName: cert.student_name,
      certificateType: cert.certificate_type,
      workshopName: ev?.event_name || 'MECI Digital Skills Workshop',
      institutionName: ev?.institution_name || store.settings.instituteName,
      eventDate: ev?.event_date || cert.issue_date,
      duration: ev?.duration || '',
      issueDate: cert.issue_date,
      issuingInstitute: store.settings.instituteName || 'Marvellous Education Computer Institute (MECI)',
      location: store.settings.location || 'Birdpur, Siddharthnagar, Uttar Pradesh, India',
    } as T;
  }

  // 6. PUBLIC REGISTER
  if (method === 'POST' && pathname === '/api/public/register') {
    await pullAllStaticGas(store).catch(() => {});
    const eventId = String(body.eventId || store.defaultEventId);
    const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ');
    const mobileNumber = normalizeIndianMobile(body.mobileNumber);
    if (!fullName || !mobileNumber) {
      httpError(400, 'Please enter a valid full name and 10-digit Indian mobile number.');
    }
    const ev = store.events.find((e) => e.event_id === eventId);
    if (!ev) httpError(404, 'Workshop event not found.');
    if (ev.registration_status !== 'OPEN') httpError(403, 'Registration for this workshop is currently closed.');

    const dup = store.students.find((s) => s.event_id === eventId && s.mobile_number === mobileNumber);
    if (dup) {
      httpError(409, 'This mobile number is already registered for this workshop. Use Resume Participation instead.', {
        alreadyRegistered: true,
        studentId: dup.student_id,
      });
    }

    const code = (ev.event_id.split('-')[1] || 'WS').slice(0, 6);
    const nextNum = store.students.filter((s) => s.event_id === eventId).length + 1;
    let studentId = `MECI-${code}-${String(nextNum).padStart(4, '0')}${randomCode(2)}`;
    while (store.students.some((s) => s.student_id === studentId)) {
      studentId = `MECI-${code}-${String(nextNum).padStart(4, '0')}${randomCode(2)}`;
    }
    const recoveryCode = String(Math.floor(100000 + Math.random() * 900000));
    const sessToken = `gh_stu_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    const regRecord: StaticStudent = {
      student_id: studentId,
      event_id: eventId,
      full_name: fullName,
      mobile_number: mobileNumber,
      email: String(body.email || ''),
      institution: String(body.institution || ev.institution_name),
      course: String(body.course || ''),
      semester: String(body.semester || ''),
      city: String(body.city || ''),
      interested_course: String(body.interestedCourse || 'Not Decided'),
      career_interest: String(body.careerInterest || ''),
      knowledge_level: String(body.knowledgeLevel || 'Beginner'),
      registration_time: istNow(),
      marketing_consent: body.marketingConsent ? 1 : 0,
      guardian_consent: body.guardianConsent ? 1 : 0,
      guardian_name: String(body.guardianName || ''),
      recovery_code: recoveryCode,
    };
    store.students.push(regRecord);
    store.studentSessions[sessToken] = { studentId, eventId };
    saveStore(store);
    await mirrorStaticRowToGasAsync(store, 'Students', 'StudentID', studentId, [
      regRecord.student_id, regRecord.event_id, regRecord.full_name, regRecord.mobile_number,
      regRecord.email, regRecord.institution, regRecord.course, regRecord.semester,
      regRecord.city, regRecord.interested_course, regRecord.knowledge_level,
      regRecord.registration_time, 'YES', regRecord.marketing_consent ? 'YES' : 'NO',
    ]);

    return {
      studentId,
      eventId,
      fullName,
      recoveryCode,
      token: sessToken,
    } as T;
  }

  // 7. PUBLIC RECOVER
  if (method === 'POST' && pathname === '/api/public/recover') {
    await pullAllStaticGas(store).catch(() => {});
    const sid = String(body.studentId || '').trim().toUpperCase();
    const mobile = normalizeIndianMobile(body.mobileNumber);
    const code = String(body.recoveryCode || '').trim();
    const name = String(body.fullName || '').trim().toLowerCase();
    const st = store.students.find((s) => s.student_id.toUpperCase() === sid && s.mobile_number === mobile);
    if (!st) httpError(404, 'No matching registration found.');
    if (code && st.recovery_code !== code) httpError(401, 'Invalid 6-digit recovery code.');
    if (!code && name && st.full_name.toLowerCase() !== name) httpError(401, 'Registered full name did not match.');

    const sessToken = `gh_stu_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    store.studentSessions[sessToken] = { studentId: st.student_id, eventId: st.event_id };
    saveStore(store);
    return {
      studentId: st.student_id,
      eventId: st.event_id,
      fullName: st.full_name,
      token: sessToken,
    } as T;
  }

  // 8. PUBLIC LEAD
  if (method === 'POST' && pathname === '/api/public/lead') {
    const mobile = normalizeIndianMobile(body.mobile);
    if (!String(body.studentName || '').trim() || !mobile) {
      httpError(400, 'Please enter your name and valid 10-digit Indian mobile number.');
    }
    const leadId = `LEAD-${Date.now().toString().slice(-6)}-${randomCode(2)}`;
    const leadRec: StaticLead = {
      lead_id: leadId,
      student_id: String(body.studentId || ''),
      event_id: String(body.eventId || ''),
      student_name: String(body.studentName || '').trim(),
      mobile,
      interested_course: String(body.interestedCourse || 'ADCA'),
      demo_class_date: String(body.demoClassDate || ''),
      consent_status: 'EXPLICIT_ENQUIRY',
      lead_status: 'NEW',
      follow_up_date: dateOffset(1),
      remarks: String(body.remarks || ''),
      created_at: istNow(),
    };
    store.leads.unshift(leadRec);
    saveStore(store);
    await mirrorStaticRowToGasAsync(store, 'AdmissionLeads', 'LeadID', leadId, [
      leadRec.lead_id, leadRec.student_id, leadRec.event_id, leadRec.student_name, leadRec.mobile,
      leadRec.interested_course, leadRec.demo_class_date, leadRec.consent_status, leadRec.lead_status,
      leadRec.follow_up_date, leadRec.remarks,
    ]);
    return { leadId, message: 'Your free demo class enquiry has been recorded!' } as T;
  }

  // STUDENT AUTH HELPER
  const requireStudent = () => {
    const sess = store.studentSessions[token];
    if (!sess) httpError(401, 'Session expired. Please resume using your Participant ID.');
    const st = store.students.find((s) => s.student_id === sess.studentId);
    const ev = store.events.find((e) => e.event_id === sess.eventId);
    if (!st || !ev) httpError(404, 'Participant record not found.');
    return { st, ev };
  };

  // 9. STUDENT DASHBOARD
  if (method === 'GET' && pathname === '/api/student/dashboard') {
    await pullAllStaticGas(store).catch(() => {});
    const { st, ev } = requireStudent();
    const sub = store.submissions.find((s) => s.student_id === st.student_id && s.event_id === ev.event_id) || null;
    const certs = store.certificates.filter((c) => c.student_id === st.student_id && c.event_id === ev.event_id);
    const activePoll = store.polls.find((p) => p.event_id === ev.event_id && p.status === 'OPEN') || null;
    return {
      student: {
        studentId: st.student_id,
        fullName: st.full_name,
        institution: st.institution,
        course: st.course,
        semester: st.semester,
        mobileNumber: st.mobile_number,
        interestedCourse: st.interested_course,
        registrationTime: st.registration_time,
      },
      event: {
        eventId: ev.event_id,
        eventName: ev.event_name,
        institutionName: ev.institution_name,
        eventDate: ev.event_date,
        duration: ev.duration,
        instructor: ev.instructor,
        workshopStatus: ev.workshop_status,
        quizStatus: ev.quiz_status,
        quizMode: ev.quiz_mode,
        certificateStatus: ev.certificate_status,
        totalQuestions: ev.total_questions,
        quizDurationMinutes: ev.quiz_duration_minutes,
        reviewReleased: ev.review_released === 1,
        leaderboardFinalized: ev.leaderboard_finalized === 1,
        registeredCount: store.students.filter((s) => s.event_id === ev.event_id).length,
      },
      hasSubmitted: Boolean(sub),
      submission: sub,
      certificates: certs,
      activePoll: activePoll
        ? {
            pollId: activePoll.poll_id,
            question: activePoll.poll_question,
            options: activePoll.options,
            myVote: activePoll.votes[st.student_id] || null,
          }
        : null,
      liveQuestion: null,
      settings: store.settings,
    } as T;
  }

  // 10. STUDENT POLL VOTE (supports both /poll-vote and /poll/vote)
  if (method === 'POST' && (pathname === '/api/student/poll-vote' || pathname === '/api/student/poll/vote')) {
    const { st } = requireStudent();
    const poll = store.polls.find((p) => p.poll_id === String(body.pollId || ''));
    if (!poll || poll.status !== 'OPEN') httpError(400, 'Poll is closed.');
    const selectedOption = String(body.selectedOption || '');
    poll.votes[st.student_id] = selectedOption;
    saveStore(store);
    await mirrorStaticRowToGasAsync(store, 'PollResponses', 'PollID', poll.poll_id, [
      poll.poll_id, st.student_id, selectedOption, istNow(),
    ]);
    return { ok: true, selectedOption } as T;
  }

  // 11. STUDENT QUIZ START
  if (method === 'POST' && pathname === '/api/student/quiz/start') {
    const { st, ev } = requireStudent();
    const existingSub = store.submissions.find((s) => s.student_id === st.student_id && s.event_id === ev.event_id);
    if (existingSub) {
      httpError(409, 'Quiz already submitted.', { alreadySubmitted: true });
    }
    if (ev.quiz_status !== 'ACTIVE') {
      httpError(403, 'Quiz is currently locked by the instructor.');
    }
    const key = `${ev.event_id}:${st.student_id}`;
    let att = store.attempts[key];
    const nowMs = Date.now();
    if (!att) {
      const qIds = (store.eventQuestions[ev.event_id] || QUESTION_BANK_100.slice(0, 15).map((q) => q.questionId)).slice(0, ev.total_questions || 15);
      att = {
        attempt_id: `ATT-${nowMs}`,
        student_id: st.student_id,
        event_id: ev.event_id,
        question_ids: qIds,
        saved_answers: {},
        marked_review: [],
        started_at_ms: nowMs,
        deadline_at_ms: nowMs + (ev.quiz_duration_minutes || 10) * 60_000,
      };
      store.attempts[key] = att;
      saveStore(store);
    }
    const qMap = new Map(getAllStaticQuestions(store).map((q) => [q.questionId, q]));
    const questions = att.question_ids
      .map((id) => qMap.get(id))
      .filter((q): q is NonNullable<typeof q> => Boolean(q))
      .map((q) => ({
        questionId: q.questionId,
        category: q.category,
        questionEn: q.questionEn,
        questionHi: q.questionHi,
        marks: q.marks,
        options: [
          { key: 'A', en: q.optionAEn, hi: q.optionAHi },
          { key: 'B', en: q.optionBEn, hi: q.optionBHi },
          { key: 'C', en: q.optionCEn, hi: q.optionCHi },
          { key: 'D', en: q.optionDEn, hi: q.optionDHi },
        ],
      }));

    return {
      attemptId: att.attempt_id,
      serverNowMs: nowMs,
      startedAtMs: att.started_at_ms,
      deadlineAtMs: att.deadline_at_ms,
      questionTimerSeconds: ev.question_timer_seconds || 45,
      negativeMarking: ev.negative_marking || 0,
      questions,
      savedAnswers: att.saved_answers,
      markedReview: att.marked_review,
    } as T;
  }

  // 12. STUDENT QUIZ SAVE
  if (method === 'POST' && pathname === '/api/student/quiz/save') {
    const { st, ev } = requireStudent();
    const att = store.attempts[`${ev.event_id}:${st.student_id}`];
    if (att) {
      att.saved_answers = (body.answers as Record<string, string>) || att.saved_answers;
      att.marked_review = (body.markedReview as string[]) || att.marked_review;
      saveStore(store);
    }
    return { saved: true } as T;
  }

  // 13. STUDENT QUIZ SUBMIT
  if (method === 'POST' && pathname === '/api/student/quiz/submit') {
    const { st, ev } = requireStudent();
    const existing = store.submissions.find((s) => s.student_id === st.student_id && s.event_id === ev.event_id);
    if (existing) return { submissionId: existing.submission_id, alreadySubmitted: true } as T;

    const att = store.attempts[`${ev.event_id}:${st.student_id}`];
    const submittedAnswers = (body.answers as Record<string, string>) || att?.saved_answers || {};
    const qIds = att?.question_ids || store.eventQuestions[ev.event_id] || QUESTION_BANK_100.slice(0, 15).map((q) => q.questionId);
    const qMap = new Map(getAllStaticQuestions(store).map((q) => [q.questionId, q]));

    let correct = 0;
    let incorrect = 0;
    let unattempted = 0;
    let obtainedMarks = 0;
    let totalMarks = 0;

    const detailedAnswers = qIds.map((qid) => {
      const q = qMap.get(qid);
      const correctOpt = q?.correctOption || 'A';
      const marks = q?.marks || 1;
      totalMarks += marks;
      const sel = String(submittedAnswers[qid] || '').toUpperCase();
      if (!sel) {
        unattempted += 1;
        return { question_id: qid, selected_option: '', correct_option: correctOpt, is_correct: 0, marks_awarded: 0 };
      }
      if (sel === correctOpt) {
        correct += 1;
        obtainedMarks += marks;
        return { question_id: qid, selected_option: sel, correct_option: correctOpt, is_correct: 1, marks_awarded: marks };
      }
      incorrect += 1;
      return { question_id: qid, selected_option: sel, correct_option: correctOpt, is_correct: 0, marks_awarded: 0 };
    });

    const pct = totalMarks > 0 ? Number(((obtainedMarks / totalMarks) * 100).toFixed(1)) : 0;
    const nowMs = Date.now();
    const timeSec = Math.max(15, Math.round((nowMs - (att?.started_at_ms || nowMs - 180_000)) / 1000));
    const subId = `SUB-${ev.event_id}-${Date.now().toString(36).toUpperCase()}-${randomCode(3)}`;

    store.submissions.push({
      submission_id: subId,
      student_id: st.student_id,
      event_id: ev.event_id,
      total_questions: qIds.length,
      attempted: correct + incorrect,
      correct,
      incorrect,
      unattempted,
      obtained_marks: obtainedMarks,
      total_marks: totalMarks,
      percentage: pct,
      start_time: istNow(),
      submission_time: istNow(),
      submitted_at_ms: nowMs,
      time_taken_seconds: timeSec,
      rank_num: null,
      performance: perfCategory(pct).label,
      answers: detailedAnswers,
    });
    recomputeRanks(store, ev.event_id);

    // Issue Participation (+ Excellence if >= 80%)
    const evCode = (ev.event_id.split('-')[1] || 'WS').slice(0, 6);
    const year = new Date().getFullYear();
    const nextCertId = () => `MECI-${evCode}-${year}-${String(store.certificates.length + 1).padStart(4, '0')}${randomCode(3)}`;
    const mirrorPromises: Promise<void>[] = [];

    const pCertId = nextCertId();
    const pCert: CertificateRecord = {
      certificate_id: pCertId,
      student_id: st.student_id,
      event_id: ev.event_id,
      student_name: st.full_name,
      certificate_type: 'Certificate of Participation',
      issue_date: dateOffset(0),
      verification_token: `ghv_${pCertId.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      download_request_count: 0,
      last_download_request: '',
      certificate_status: 'VALID',
    };
    store.certificates.push(pCert);
    mirrorPromises.push(
      mirrorStaticRowToGasAsync(store, 'Certificates', 'CertificateID', pCert.certificate_id, [
        pCert.certificate_id, pCert.student_id, pCert.event_id, pCert.student_name, pCert.certificate_type,
        pCert.issue_date, pCert.verification_token, '', 0, '', 'VALID',
      ])
    );

    if (pct >= (ev.excellence_threshold || 80)) {
      const eCertId = nextCertId();
      const eCert: CertificateRecord = {
        certificate_id: eCertId,
        student_id: st.student_id,
        event_id: ev.event_id,
        student_name: st.full_name,
        certificate_type: 'Certificate of Excellence',
        issue_date: dateOffset(0),
        verification_token: `ghv_${eCertId.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        download_request_count: 0,
        last_download_request: '',
        certificate_status: 'VALID',
      };
      store.certificates.push(eCert);
      mirrorPromises.push(
        mirrorStaticRowToGasAsync(store, 'Certificates', 'CertificateID', eCert.certificate_id, [
          eCert.certificate_id, eCert.student_id, eCert.event_id, eCert.student_name, eCert.certificate_type,
          eCert.issue_date, eCert.verification_token, '', 0, '', 'VALID',
        ])
      );
    }

    const latestSub = store.submissions.find((s) => s.submission_id === subId);
    if (latestSub) {
      mirrorPromises.push(
        mirrorStaticRowToGasAsync(store, 'QuizSubmissions', 'SubmissionID', subId, [
          latestSub.submission_id, latestSub.student_id, latestSub.event_id, latestSub.total_questions,
          latestSub.attempted, latestSub.correct, latestSub.incorrect, latestSub.unattempted,
          latestSub.obtained_marks, latestSub.total_marks, latestSub.percentage, latestSub.start_time,
          latestSub.submission_time, latestSub.time_taken_seconds, latestSub.rank_num ?? '', latestSub.performance,
        ])
      );
    }

    saveStore(store);
    await Promise.all(mirrorPromises);
    return { submissionId: subId, percentage: pct } as T;
  }

  // 14. STUDENT RESULT
  if (method === 'GET' && pathname === '/api/student/result') {
    const { st, ev } = requireStudent();
    const sub = store.submissions.find((s) => s.student_id === st.student_id && s.event_id === ev.event_id);
    if (!sub) httpError(404, 'No quiz submission found yet.');
    const perf = perfCategory(sub.percentage);
    const qMap = new Map(getAllStaticQuestions(store).map((q) => [q.questionId, q]));
    const certs = store.certificates.filter((c) => c.student_id === st.student_id && c.event_id === ev.event_id);

    return {
      student: {
        studentId: st.student_id,
        fullName: st.full_name,
        institution: st.institution,
        mobileNumber: st.mobile_number,
        interestedCourse: st.interested_course,
      },
      event: {
        eventId: ev.event_id,
        eventName: ev.event_name,
        institutionName: ev.institution_name,
        eventDate: ev.event_date,
        duration: ev.duration,
        instructor: ev.instructor,
        leaderboardFinalized: ev.leaderboard_finalized === 1,
        reviewReleased: true,
        certificateStatus: ev.certificate_status,
      },
      submission: {
        ...sub,
        rankDisplay: sub.rank_num,
        performance: perf.label,
        performanceLabelHi: perf.labelHi,
        feedbackEn: perf.feedbackEn,
        feedbackHi: perf.feedbackHi,
      },
      certificates: certs,
      answerReview: sub.answers.map((a) => {
        const q = qMap.get(a.question_id);
        return {
          ...a,
          question_en: q?.questionEn || a.question_id,
          question_hi: q?.questionHi || a.question_id,
          explanation_en: q?.explanationEn || '',
          explanation_hi: q?.explanationHi || '',
        };
      }),
      settings: store.settings,
    } as T;
  }

  // 15. CERTIFICATE DOWNLOAD LOG
  if (method === 'POST' && pathname === '/api/student/certificate/download-log') {
    const cid = String(body.certificateId || '');
    const c = store.certificates.find((x) => x.certificate_id === cid);
    if (c) {
      c.download_request_count = (c.download_request_count || 0) + 1;
      saveStore(store);
    }
    return { ok: true } as T;
  }

  // 16. ADMIN AUTH (Google Sheets Settings Password + Salted WebCrypto Fallback)
  const hashBrowserPassword = async (plain: string, saltHex?: string): Promise<string> => {
    const salt =
      saltHex ||
      Array.from(crypto.getRandomValues(new Uint8Array(12)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    const data = new TextEncoder().encode(`${salt}:${plain}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `${salt}:${hex}`;
  };

  const verifyBrowserPasswordHash = async (plain: string, stored: string): Promise<boolean> => {
    const [salt, expectedHex] = stored.split(':');
    if (!salt || !expectedHex) return false;
    const computed = await hashBrowserPassword(plain, salt);
    return computed === `${salt}:${expectedHex}`;
  };

  const isAllowedStaticGasUrl = (rawUrl: string): boolean => {
    try {
      const u = new URL(rawUrl.trim());
      return (
        u.protocol === 'https:' &&
        (u.hostname === 'script.google.com' || u.hostname === 'script.googleusercontent.com')
      );
    } catch {
      return false;
    }
  };

  if (method === 'GET' && pathname === '/api/admin/auth/status') {
    const gasUrl = String(store.settings.gasWebhookUrl || ENV_GAS_URL || '').trim();
    const googleSheetsConnected = Boolean(gasUrl && isAllowedStaticGasUrl(gasUrl));
    return {
      isConfigured: Boolean(store.adminPasswordHash) || googleSheetsConnected,
      usingEnvSecret: false,
      googleSheetsConnected,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/auth/setup') {
    if (store.adminPasswordHash) {
      httpError(409, 'Admin password is already configured. Please sign in.');
    }
    const pwd = String(body.password || '');
    if (pwd.length < 8) {
      httpError(400, 'Please choose an admin password of at least 8 characters.');
    }
    store.adminPasswordHash = await hashBrowserPassword(pwd);
    const adminTok = `gh_adm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    store.adminTokens.push(adminTok);
    saveStore(store);
    return { token: adminTok } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/auth/login') {
    const pwd = String(body.password || '');
    const suppliedGasUrl = String(body.gasWebhookUrl || '').trim();
    if (suppliedGasUrl && !isAllowedStaticGasUrl(suppliedGasUrl)) {
      httpError(400, 'Google Apps Script URL must start with https://script.google.com/ or https://script.googleusercontent.com/.');
    }
    const activeGasUrl = suppliedGasUrl || String(store.settings.gasWebhookUrl || ENV_GAS_URL || '').trim();
    const hasGas = Boolean(activeGasUrl && isAllowedStaticGasUrl(activeGasUrl));

    if (!store.adminPasswordHash && !hasGas) {
      httpError(400, 'Please complete first-run setup or enter your Google Apps Script URL to verify from Google Sheets.');
    }

    if (hasGas) {
      let checked = false;
      let hasSheetPassword = false;
      let sheetValid = false;
      let sheetErr = '';
      try {
        const res = await callBrowserGasWebhook<{ ok: boolean; valid?: boolean; hasSheetPassword?: boolean }>(
          activeGasUrl,
          { action: 'VERIFY_ADMIN_SHEET_PASSWORD', password: pwd }
        );
        checked = true;
        hasSheetPassword = Boolean(res.hasSheetPassword);
        sheetValid = Boolean(res.valid);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/unsupported action|unknown action/i.test(msg)) {
          try {
            const readRes = await callBrowserGasWebhook<{ ok: boolean; rows?: string[][] }>(activeGasUrl, {
              action: 'READ_SHEET',
              sheetName: 'Settings',
            });
            checked = true;
            const rows = Array.isArray(readRes.rows) ? readRes.rows : [];
            for (let i = 1; i < rows.length; i++) {
              const k = String(rows[i]?.[0] || '').trim().toLowerCase();
              if (k === 'adminpassword' || k === 'admin_password' || k === 'password') {
                const v = String(rows[i]?.[1] || '').trim();
                if (v) {
                  hasSheetPassword = true;
                  sheetValid = pwd === v;
                  break;
                }
              }
            }
          } catch (readErr) {
            sheetErr = readErr instanceof Error ? readErr.message : 'Unable to read Google Sheets Settings.';
          }
        } else {
          sheetErr = msg;
        }
      }

      if (checked && hasSheetPassword) {
        if (!sheetValid) {
          httpError(401, 'Invalid admin password. Please enter the AdminPassword saved in your Google Sheet Settings tab.');
        }
        store.adminPasswordHash = await hashBrowserPassword(pwd);
        if (suppliedGasUrl) store.settings.gasWebhookUrl = suppliedGasUrl;
        const adminTok = `gh_adm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        store.adminTokens.push(adminTok);
        saveStore(store);
        return { token: adminTok, authSource: 'google_sheets' } as T;
      }
      if (suppliedGasUrl && sheetErr) {
        httpError(400, `Could not reach Google Sheets to verify password: ${sheetErr}`);
      }
      if (suppliedGasUrl && checked && !hasSheetPassword && !store.adminPasswordHash) {
        httpError(400, 'No "AdminPassword" row was found in your Google Sheet Settings tab.');
      }
    }

    const localValid = store.adminPasswordHash ? await verifyBrowserPasswordHash(pwd, store.adminPasswordHash) : false;
    if (!localValid) {
      httpError(401, 'Invalid admin password.');
    }
    const adminTok = `gh_adm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    store.adminTokens.push(adminTok);
    saveStore(store);
    return { token: adminTok, authSource: 'local' } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/auth/logout') {
    store.adminTokens = store.adminTokens.filter((t) => t !== token);
    saveStore(store);
    return { ok: true } as T;
  }

  // ADMIN GUARD
  if (pathname.startsWith('/api/admin/')) {
    if (!token || !store.adminTokens.includes(token)) {
      httpError(401, 'Instructor authentication required.');
    }

    if (method === 'GET' && pathname === '/api/admin/overview') {
      await pullAllStaticGas(store).catch(() => {});
      const totalSubs = store.submissions.length;
      const avgScore =
        totalSubs > 0
          ? Math.round((store.submissions.reduce((a, b) => a + Number(b.percentage || 0), 0) / totalSubs) * 10) / 10
          : 0;
      const highestScore =
        totalSubs > 0
          ? Math.round(Math.max(...store.submissions.map((s) => Number(s.percentage || 0))) * 10) / 10
          : 0;
      const certDownloads = store.certificates.reduce(
        (sum, c) => sum + Number((c as unknown as { download_request_count?: number }).download_request_count || 0),
        0
      );
      const demoBookings = store.leads.filter((l) => Boolean(l.demo_class_date && l.demo_class_date.trim())).length;
      const admissionConversions = store.leads.filter(
        (l) => String(l.lead_status || '').toUpperCase() === 'CONVERTED'
      ).length;

      // 1. Event-wise participation
      const eventParticipation = store.events.map((e) => ({
        event_id: e.event_id,
        event_name: e.event_name || e.event_id,
        institution_name: e.institution_name || 'MECI Workshop',
        students: store.students.filter((s) => s.event_id === e.event_id).length,
        submissions: store.submissions.filter((q) => q.event_id === e.event_id).length,
      }));

      // 2. Course interest breakdown
      const courseMap = new Map<string, number>();
      store.students.forEach((s) => {
        const key = (s.interested_course || 'Not Decided').trim() || 'Not Decided';
        courseMap.set(key, (courseMap.get(key) || 0) + 1);
      });
      const courseInterest = Array.from(courseMap.entries())
        .map(([course, count]) => ({ course, count }))
        .sort((a, b) => b.count - a.count);

      // 3. Score bands
      const scoreBands = {
        band90: 0,
        band75: 0,
        band60: 0,
        band40: 0,
        bandBelow40: 0,
      };
      store.submissions.forEach((s) => {
        const pct = Number(s.percentage || 0);
        if (pct >= 90) scoreBands.band90++;
        else if (pct >= 75) scoreBands.band75++;
        else if (pct >= 60) scoreBands.band60++;
        else if (pct >= 40) scoreBands.band40++;
        else scoreBands.bandBelow40++;
      });

      // 4. Daily registration trends (up to 14 days ascending)
      const dayMap = new Map<string, number>();
      store.students.forEach((s) => {
        const day = String(s.registration_time || '').trim().slice(0, 10);
        if (!day) return;
        dayMap.set(day, (dayMap.get(day) || 0) + 1);
      });
      const registrationTrends = Array.from(dayMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-14)
        .map(([day, count]) => ({ day, count }));

      // 5. Institution-wise performance
      const instMap = new Map<string, { sumPct: number; submissions: number }>();
      store.events.forEach((ev) => {
        const inst = (ev.institution_name || 'MECI Workshop').trim() || 'MECI Workshop';
        if (!instMap.has(inst)) instMap.set(inst, { sumPct: 0, submissions: 0 });
        const bucket = instMap.get(inst)!;
        store.submissions
          .filter((q) => q.event_id === ev.event_id)
          .forEach((q) => {
            bucket.sumPct += Number(q.percentage || 0);
            bucket.submissions += 1;
          });
      });
      const institutionPerformance = Array.from(instMap.entries()).map(([institution, agg]) => ({
        institution,
        avgPercentage: agg.submissions > 0 ? Math.round((agg.sumPct / agg.submissions) * 10) / 10 : 0,
        submissions: agg.submissions,
      }));

      // 6. Lead statuses
      const leadMap = new Map<string, number>();
      store.leads.forEach((l) => {
        const st = (l.lead_status || 'NEW').trim() || 'NEW';
        leadMap.set(st, (leadMap.get(st) || 0) + 1);
      });
      const leadStatuses = Array.from(leadMap.entries()).map(([status, count]) => ({ status, count }));

      // Recent activity logs derived from real store activity
      const recentLogs = [
        ...store.submissions.slice(-10).map((s) => ({
          log_id: `SUB-${s.submission_id}`,
          event_id: s.event_id,
          action: 'QUIZ_SUBMITTED',
          actor_id: s.student_id,
          timestamp: s.submission_time || '',
          details: `Score ${s.obtained_marks}/${s.total_marks} (${s.percentage}%)`,
        })),
        ...store.students.slice(-10).map((s) => ({
          log_id: `REG-${s.student_id}`,
          event_id: s.event_id,
          action: 'STUDENT_REGISTERED',
          actor_id: s.student_id,
          timestamp: s.registration_time || '',
          details: `${s.full_name} (${s.course || 'Workshop'})`,
        })),
        ...store.events.slice(0, 5).map((e) => ({
          log_id: `EVT-${e.event_id}`,
          event_id: e.event_id,
          action: 'EVENT_CREATED',
          actor_id: 'ADMIN',
          timestamp: e.created_at || e.event_date || '',
          details: `${e.event_name} — ${e.institution_name}`,
        })),
      ]
        .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
        .slice(0, 20);

      return {
        kpis: {
          totalEvents: store.events.length,
          totalStudents: store.students.length,
          activeParticipants: store.students.length,
          quizSubmissions: totalSubs,
          certificatesIssued: store.certificates.length,
          certDownloads,
          averageScore: avgScore,
          highestScore,
          admissionEnquiries: store.leads.length,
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
      } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/settings') {
      return { settings: store.settings } as T;
    }
    if ((method === 'PATCH' || method === 'PUT') && pathname === '/api/admin/settings') {
      const rawIncoming = (body.settings && typeof body.settings === 'object' ? body.settings : body) as Record<string, unknown>;
      const newAdminPwd = String(rawIncoming.newAdminPassword || '').trim();
      if (newAdminPwd.length > 0) {
        if (newAdminPwd.length < 8) httpError(400, 'Admin password must be at least 8 characters.');
        store.adminPasswordHash = await hashBrowserPassword(newAdminPwd);
        await mirrorStaticRowToGasAsync(store, 'Settings', 'SettingKey', 'AdminPassword', ['AdminPassword', newAdminPwd]);
      }
      const { newAdminPassword: _skipPwd, ...rest } = rawIncoming;
      void _skipPwd;
      store.settings = { ...store.settings, ...(rest as Partial<PublicSettings>) };
      if (rest.defaultEventId !== undefined) store.defaultEventId = String(rest.defaultEventId || '');
      saveStore(store);
      const mirrorSettings: Promise<void>[] = [];
      for (const [k, v] of Object.entries(rest)) {
        if (!k.endsWith('DataUrl') && k !== 'gasWebhookUrl' && k !== 'gasWebhookSecret' && k !== 'gasWebhookSecretConfigured') {
          mirrorSettings.push(mirrorStaticRowToGasAsync(store, 'Settings', 'SettingKey', k, [k, String(v ?? '')], 4000));
        }
      }
      if (mirrorSettings.length > 0) await Promise.all(mirrorSettings);
      return { ok: true, settings: store.settings } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/sheets/snapshot') {
      await pullAllStaticGas(store).catch(() => {});
      return { sheets: buildStaticSheetsSnapshot(store), exportedAt: istNow() } as T;
    }

    if (method === 'POST' && pathname === '/api/admin/sheets/import-rows') {
      const imported = importRowsIntoStaticStore(store, String(body.sheetName || ''), (body.rows as unknown[][]) || []);
      saveStore(store);
      return { ok: true, imported } as T;
    }

    if (method === 'POST' && pathname === '/api/admin/gas/test') {
      const url = String(body.gasWebhookUrl || store.settings.gasWebhookUrl || '').trim();
      const res = await callBrowserGasWebhook(url, { action: 'PING' });
      return res as T;
    }

    if (method === 'POST' && pathname === '/api/admin/gas/sync-all') {
      const url = String(store.settings.gasWebhookUrl || '').trim();
      const sheets = buildStaticSheetsSnapshot(store);
      const res = await callBrowserGasWebhook(url, { action: 'BATCH_SYNC', cleanAll: true, sheets });
      return res as T;
    }

    if (method === 'POST' && pathname === '/api/admin/gas/pull-sheet') {
      const url = String(store.settings.gasWebhookUrl || '').trim();
      const res = await callBrowserGasWebhook(url, { action: 'READ_SHEET', sheetName: String(body.sheetName || '') });
      return res as T;
    }

    if (method === 'POST' && pathname === '/api/admin/gas/pull-all') {
      const importedCounts = await pullAllStaticGas(store, true);
      return { ok: true, importedCounts, fetchedAt: istNow() } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/events') {
      await pullAllStaticGas(store).catch(() => {});
      return { events: store.events.map((e) => withEventCounts(store, e)) } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/events') {
      const evId = String(body.eventId || `MECI-WS-${Date.now().toString().slice(-4)}`).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const ev: WorkshopEvent = {
        event_id: evId,
        event_name: String(body.eventName || 'AI & Digital Skills Workshop'),
        institution_name: String(body.institutionName || 'Partner Institution'),
        event_date: String(body.eventDate || dateOffset(0)),
        duration: String(body.duration ?? '').trim(),
        instructor: String(body.instructor || store.settings.directorName),
        registration_status: 'OPEN',
        workshop_status: 'LIVE',
        quiz_status: 'ACTIVE',
        certificate_status: 'AUTO',
        quiz_mode: 'INDEPENDENT',
        total_questions: Number(body.totalQuestions || 15),
        marks_per_question: 1,
        negative_marking: 0,
        passing_percentage: 40,
        quiz_duration_minutes: Number(body.quizDurationMinutes || 10),
        question_timer_seconds: 45,
        certificate_type: 'Participation',
        excellence_threshold: 80,
        review_released: 0,
        leaderboard_finalized: 0,
        minor_consent_required: body.minorConsentRequired ? 1 : 0,
        active_question_order: 0,
        reveal_active_answer: 0,
        presenter_slide: 'WELCOME',
        is_archived: 0,
        created_at: istNow(),
      };
      store.events.unshift(ev);
      store.defaultEventId = evId;
      store.settings.defaultEventId = evId;
      store.eventQuestions[evId] = QUESTION_BANK_100.slice(0, 15).map((q) => q.questionId);
      saveStore(store);
      await Promise.all([
        mirrorStaticRowToGasAsync(store, 'Events', 'EventID', evId, [
          ev.event_id, ev.event_name, ev.institution_name, ev.event_date, ev.duration, ev.instructor,
          ev.registration_status, ev.workshop_status, ev.quiz_status, ev.certificate_status, ev.created_at,
        ]),
        mirrorStaticRowToGasAsync(store, 'Settings', 'SettingKey', 'defaultEventId', ['defaultEventId', evId]),
      ]);
      return { event: withEventCounts(store, ev) } as T;
    }

    const evDupMatch = pathname.match(/^\/api\/admin\/events\/([^/]+)\/duplicate$/);
    if (method === 'POST' && evDupMatch) {
      const sourceId = decodeURIComponent(evDupMatch[1]);
      const source = store.events.find((e) => e.event_id === sourceId);
      if (!source) httpError(404, 'Source event not found.');
      const newEventId = String(body.newEventId || `${source.event_id}-COPY-${randomCode(2)}`).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const dup: WorkshopEvent = {
        ...source,
        event_id: newEventId,
        event_name: String(body.eventName || source.event_name),
        institution_name: String(body.institutionName || source.institution_name),
        event_date: String(body.eventDate || dateOffset(0)),
        registration_status: 'OPEN',
        workshop_status: 'UPCOMING',
        quiz_status: 'LOCKED',
        created_at: istNow(),
      };
      store.events.unshift(dup);
      store.eventQuestions[newEventId] = [...(store.eventQuestions[source.event_id] || QUESTION_BANK_100.slice(0, 15).map((q) => q.questionId))];
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'Events', 'EventID', newEventId, [
        dup.event_id, dup.event_name, dup.institution_name, dup.event_date, dup.duration, dup.instructor,
        dup.registration_status, dup.workshop_status, dup.quiz_status, dup.certificate_status, dup.created_at,
      ]);
      return { event: withEventCounts(store, dup) } as T;
    }

    const evPatchMatch = pathname.match(/^\/api\/admin\/events\/([^/]+)$/);
    if (method === 'PATCH' && evPatchMatch) {
      const evId = decodeURIComponent(evPatchMatch[1]);
      const ev = store.events.find((e) => e.event_id === evId);
      if (!ev) httpError(404, 'Event not found.');
      const fieldMap: Record<string, keyof WorkshopEvent> = {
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
        presenterSlide: 'presenter_slide',
        countdownEndIso: 'countdown_end_iso',
        isArchived: 'is_archived',
      };
      Object.entries(body).forEach(([k, v]) => {
        const mapped = fieldMap[k] || (k as keyof WorkshopEvent);
        if (mapped in ev) {
          (ev as unknown as Record<string, unknown>)[mapped] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
        }
      });
      const becameDefault = Boolean(body.makeDefault) || body.workshopStatus === 'LIVE';
      if (becameDefault) {
        store.defaultEventId = evId;
        store.settings.defaultEventId = evId;
      }
      saveStore(store);
      const ops: Promise<void>[] = [
        mirrorStaticRowToGasAsync(store, 'Events', 'EventID', evId, [
          ev.event_id, ev.event_name, ev.institution_name, ev.event_date, ev.duration, ev.instructor,
          ev.registration_status, ev.workshop_status, ev.quiz_status, ev.certificate_status, ev.created_at,
        ]),
      ];
      if (becameDefault) {
        ops.push(mirrorStaticRowToGasAsync(store, 'Settings', 'SettingKey', 'defaultEventId', ['defaultEventId', evId]));
      }
      await Promise.all(ops);
      return { event: withEventCounts(store, ev) } as T;
    }
    if (method === 'DELETE' && evPatchMatch) {
      const evId = decodeURIComponent(evPatchMatch[1]);
      store.events = store.events.filter((e) => e.event_id !== evId);
      store.students = store.students.filter((s) => s.event_id !== evId);
      store.submissions = store.submissions.filter((s) => s.event_id !== evId);
      store.certificates = store.certificates.filter((c) => c.event_id !== evId);
      if (store.defaultEventId === evId) {
        store.defaultEventId = store.events[0]?.event_id || '';
        store.settings.defaultEventId = store.defaultEventId;
      }
      saveStore(store);
      await Promise.all([
        mirrorStaticDeleteToGasAsync(store, 'Events', 'EventID', evId),
        mirrorStaticDeleteToGasAsync(store, 'Students', 'EventID', evId),
        mirrorStaticDeleteToGasAsync(store, 'QuizSubmissions', 'EventID', evId),
        mirrorStaticDeleteToGasAsync(store, 'Certificates', 'EventID', evId),
        mirrorStaticRowToGasAsync(store, 'Settings', 'SettingKey', 'defaultEventId', ['defaultEventId', store.defaultEventId]),
      ]);
      return { ok: true } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/students') {
      await pullAllStaticGas(store).catch(() => {});
      const evId = params.get('eventId') || '';
      const q = (params.get('search') || '').toLowerCase();
      const rows = store.students
        .filter((s) => (!evId || s.event_id === evId))
        .filter((s) => !q || `${s.full_name} ${s.student_id} ${s.mobile_number} ${s.course}`.toLowerCase().includes(q))
        .map((s) => {
          const sub = store.submissions.find((x) => x.student_id === s.student_id && x.event_id === s.event_id);
          return {
            ...s,
            obtained_marks: sub?.obtained_marks ?? null,
            total_marks: sub?.total_marks ?? null,
            percentage: sub?.percentage ?? null,
            rank_num: sub?.rank_num ?? null,
            performance: sub?.performance ?? null,
            cert_count: store.certificates.filter((c) => c.student_id === s.student_id).length,
          };
        });
      return { students: rows } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/students') {
      const eventId = String(body.eventId || store.defaultEventId || store.events[0]?.event_id || '').trim();
      const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ');
      const mobile = normalizeIndianMobile(body.mobileNumber);
      const ev = store.events.find((e) => e.event_id === eventId);
      if (!ev || !fullName || !mobile) httpError(400, 'Event, valid full name, and 10-digit Indian mobile number are required.');
      if (store.students.some((s) => s.event_id === eventId && s.mobile_number === mobile)) {
        httpError(409, 'This mobile number is already registered in this event.');
      }
      const code = (ev.event_id.split('-')[1] || 'WS').slice(0, 6);
      const nextNum = store.students.filter((s) => s.event_id === eventId).length + 1;
      const studentId = `MECI-${code}-${String(nextNum).padStart(4, '0')}${randomCode(2)}`;
      const recoveryCode = String(Math.floor(100000 + Math.random() * 900000));
      const rec: StaticStudent = {
        student_id: studentId,
        event_id: eventId,
        full_name: fullName,
        mobile_number: mobile,
        email: String(body.email || ''),
        institution: String(body.institution || ev.institution_name),
        course: String(body.course || 'Student'),
        semester: String(body.semester || 'Current'),
        city: String(body.city || ''),
        interested_course: String(body.interestedCourse || 'Not Decided'),
        career_interest: '',
        knowledge_level: String(body.knowledgeLevel || 'Beginner'),
        registration_time: istNow(),
        marketing_consent: body.marketingConsent ? 1 : 0,
        guardian_consent: 0,
        guardian_name: '',
        recovery_code: recoveryCode,
      };
      store.students.push(rec);
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'Students', 'StudentID', studentId, [
        rec.student_id, rec.event_id, rec.full_name, rec.mobile_number, rec.email, rec.institution,
        rec.course, rec.semester, rec.city, rec.interested_course, rec.knowledge_level,
        rec.registration_time, 'YES', rec.marketing_consent ? 'YES' : 'NO',
      ]);
      return { studentId, recoveryCode } as T;
    }
    const stuMatch = pathname.match(/^\/api\/admin\/students\/([^/]+)$/);
    if (method === 'PATCH' && stuMatch) {
      const sid = decodeURIComponent(stuMatch[1]);
      const st = store.students.find((s) => s.student_id === sid);
      if (!st) httpError(404, 'Student not found.');
      if (body.fullName !== undefined) st.full_name = String(body.fullName).trim();
      if (body.mobileNumber !== undefined && String(body.mobileNumber).trim()) {
        const mob = normalizeIndianMobile(body.mobileNumber);
        if (!mob) httpError(400, 'Invalid 10-digit Indian mobile number.');
        st.mobile_number = mob;
      }
      if (body.email !== undefined) st.email = String(body.email).trim();
      if (body.institution !== undefined) st.institution = String(body.institution).trim();
      if (body.course !== undefined) st.course = String(body.course).trim();
      if (body.semester !== undefined) st.semester = String(body.semester).trim();
      if (body.city !== undefined) st.city = String(body.city).trim();
      if (body.interestedCourse !== undefined) st.interested_course = String(body.interestedCourse).trim();
      if (body.knowledgeLevel !== undefined) st.knowledge_level = String(body.knowledgeLevel).trim();
      store.certificates.forEach((c) => {
        if (c.student_id === sid) c.student_name = st.full_name;
      });
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'Students', 'StudentID', sid, [
        st.student_id, st.event_id, st.full_name, st.mobile_number, st.email, st.institution,
        st.course, st.semester, st.city, st.interested_course, st.knowledge_level,
        st.registration_time, 'YES', st.marketing_consent ? 'YES' : 'NO',
      ]);
      return { ok: true } as T;
    }
    if (method === 'DELETE' && stuMatch) {
      const sid = decodeURIComponent(stuMatch[1]);
      const st = store.students.find((s) => s.student_id === sid);
      store.students = store.students.filter((s) => s.student_id !== sid);
      store.submissions = store.submissions.filter((s) => s.student_id !== sid);
      store.certificates = store.certificates.filter((c) => c.student_id !== sid);
      if (st) recomputeRanks(store, st.event_id);
      saveStore(store);
      await Promise.all([
        mirrorStaticDeleteToGasAsync(store, 'Students', 'StudentID', sid),
        mirrorStaticDeleteToGasAsync(store, 'QuizSubmissions', 'StudentID', sid),
        mirrorStaticDeleteToGasAsync(store, 'Certificates', 'StudentID', sid),
      ]);
      return { ok: true } as T;
    }
    const stuResetMatch = pathname.match(/^\/api\/admin\/students\/([^/]+)\/reset-quiz$/);
    if (method === 'POST' && stuResetMatch) {
      const sid = decodeURIComponent(stuResetMatch[1]);
      const st = store.students.find((s) => s.student_id === sid);
      if (!st) httpError(404, 'Student not found.');
      store.submissions = store.submissions.filter((s) => !(s.student_id === sid && s.event_id === st.event_id));
      delete store.attempts[`${st.event_id}:${sid}`];
      recomputeRanks(store, st.event_id);
      saveStore(store);
      await mirrorStaticDeleteToGasAsync(store, 'QuizSubmissions', 'StudentID', sid);
      return { ok: true } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/questions') {
      const evId = params.get('eventId') || '';
      const cat = params.get('category') || '';
      const linked = (store.eventQuestions[evId] || []).map((question_id) => ({ question_id }));
      const qs = getAllStaticQuestions(store)
        .filter((q) => !cat || q.category === cat)
        .map((q) => ({
          question_id: q.questionId,
          category: q.category,
          question_en: q.questionEn,
          question_hi: q.questionHi,
          option_a_en: q.optionAEn,
          option_a_hi: q.optionAHi,
          option_b_en: q.optionBEn,
          option_b_hi: q.optionBHi,
          option_c_en: q.optionCEn,
          option_c_hi: q.optionCHi,
          option_d_en: q.optionDEn,
          option_d_hi: q.optionDHi,
          correct_option: q.correctOption,
          explanation_en: q.explanationEn,
          explanation_hi: q.explanationHi,
          difficulty: q.difficulty,
          marks: q.marks,
          status: 'ACTIVE',
        }));
      return { questions: qs, linked } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/questions') {
      const correct = String(body.correctOption || '').toUpperCase();
      if (!body.questionEn || !body.optionAEn || !body.optionBEn || !['A', 'B', 'C', 'D'].includes(correct)) {
        httpError(400, 'Question text, options, and valid correct option (A–D) are required.');
      }
      const qid = body.questionId
        ? String(body.questionId).trim()
        : `Q${String(Date.now()).slice(-5)}-${randomCode(3)}`;
      const item: SeedQuestion = {
        questionId: qid,
        category: String(body.category || 'Computer Fundamentals'),
        questionEn: String(body.questionEn),
        questionHi: String(body.questionHi || body.questionEn),
        optionAEn: String(body.optionAEn),
        optionAHi: String(body.optionAHi || body.optionAEn),
        optionBEn: String(body.optionBEn),
        optionBHi: String(body.optionBHi || body.optionBEn),
        optionCEn: String(body.optionCEn || ''),
        optionCHi: String(body.optionCHi || body.optionCEn || ''),
        optionDEn: String(body.optionDEn || ''),
        optionDHi: String(body.optionDHi || body.optionDEn || ''),
        correctOption: correct as 'A' | 'B' | 'C' | 'D',
        explanationEn: String(body.explanationEn || ''),
        explanationHi: String(body.explanationHi || body.explanationEn || ''),
        difficulty: body.difficulty === 'Medium' || body.difficulty === 'Hard' ? body.difficulty : 'Easy',
        marks: Number(body.marks || 1),
      };
      store.customQuestions = [...(store.customQuestions || []).filter((q) => q.questionId !== qid), item];
      store.deletedQuestionIds = (store.deletedQuestionIds || []).filter((id) => id !== qid);
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'QuestionBank', 'QuestionID', qid, [
        item.questionId, item.category, item.questionEn, item.questionHi,
        item.optionAEn, item.optionAHi, item.optionBEn, item.optionBHi,
        item.optionCEn, item.optionCHi, item.optionDEn, item.optionDHi,
        item.correctOption, item.explanationEn, item.explanationHi, item.difficulty, item.marks, 'ACTIVE',
      ]);
      return { questionId: qid } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/questions/bulk-csv') {
      const csvText = String(body.csvText || '').trim();
      const targetEventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
      const assignToEvent = Boolean(body.assignToEvent && targetEventId);
      if (!csvText) httpError(400, 'CSV content is empty.');
      const { rows, skipped } = parseQuestionsCsv(csvText);
      if (rows.length === 0) {
        httpError(400, 'No valid question rows found. Ensure columns include Question, Options A–D, and CorrectOption (A/B/C/D).');
      }
      const deletedSet = new Set(store.deletedQuestionIds || []);
      const map = new Map((store.customQuestions || []).map((q) => [q.questionId, q]));
      const importedIds: string[] = [];
      for (const q of rows) {
        map.set(q.questionId, q);
        deletedSet.delete(q.questionId);
        importedIds.push(q.questionId);
      }
      store.customQuestions = Array.from(map.values());
      store.deletedQuestionIds = Array.from(deletedSet);

      let assignedCount = 0;
      if (assignToEvent) {
        const ev = store.events.find((e) => e.event_id === targetEventId);
        if (ev) {
          const existing = store.eventQuestions[targetEventId] || [];
          const merged = Array.from(new Set([...existing, ...importedIds]));
          store.eventQuestions[targetEventId] = merged;
          ev.total_questions = Math.max(1, merged.length);
          assignedCount = importedIds.length;
        }
      }
      saveStore(store);
      await Promise.all(
        rows.slice(0, 25).map((q) =>
          mirrorStaticRowToGasAsync(store, 'QuestionBank', 'QuestionID', q.questionId, [
            q.questionId, q.category, q.questionEn, q.questionHi,
            q.optionAEn, q.optionAHi, q.optionBEn, q.optionBHi,
            q.optionCEn, q.optionCHi, q.optionDEn, q.optionDHi,
            q.correctOption, q.explanationEn, q.explanationHi, q.difficulty, q.marks, 'ACTIVE',
          ])
        )
      );
      return { ok: true, imported: importedIds.length, skipped, assignedCount, questionIds: importedIds } as T;
    }
    const qItemMatch = pathname.match(/^\/api\/admin\/questions\/([^/]+)$/);
    if (method === 'PUT' && qItemMatch) {
      const qid = decodeURIComponent(qItemMatch[1]);
      const correct = String(body.correctOption || '').toUpperCase();
      if (!body.questionEn || !body.optionAEn || !body.optionBEn || !['A', 'B', 'C', 'D'].includes(correct)) {
        httpError(400, 'Question text, options, and valid correct option (A–D) are required.');
      }
      const item: SeedQuestion = {
        questionId: qid,
        category: String(body.category || 'Computer Fundamentals'),
        questionEn: String(body.questionEn),
        questionHi: String(body.questionHi || body.questionEn),
        optionAEn: String(body.optionAEn),
        optionAHi: String(body.optionAHi || body.optionAEn),
        optionBEn: String(body.optionBEn),
        optionBHi: String(body.optionBHi || body.optionBEn),
        optionCEn: String(body.optionCEn || ''),
        optionCHi: String(body.optionCHi || body.optionCEn || ''),
        optionDEn: String(body.optionDEn || ''),
        optionDHi: String(body.optionDHi || body.optionDEn || ''),
        correctOption: correct as 'A' | 'B' | 'C' | 'D',
        explanationEn: String(body.explanationEn || ''),
        explanationHi: String(body.explanationHi || body.explanationEn || ''),
        difficulty: body.difficulty === 'Medium' || body.difficulty === 'Hard' ? body.difficulty : 'Easy',
        marks: Number(body.marks || 1),
      };
      store.customQuestions = [...(store.customQuestions || []).filter((q) => q.questionId !== qid), item];
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'QuestionBank', 'QuestionID', qid, [
        item.questionId, item.category, item.questionEn, item.questionHi,
        item.optionAEn, item.optionAHi, item.optionBEn, item.optionBHi,
        item.optionCEn, item.optionCHi, item.optionDEn, item.optionDHi,
        item.correctOption, item.explanationEn, item.explanationHi, item.difficulty, item.marks, 'ACTIVE',
      ]);
      return { ok: true, questionId: qid } as T;
    }
    if (method === 'DELETE' && qItemMatch) {
      const qid = decodeURIComponent(qItemMatch[1]);
      store.deletedQuestionIds = Array.from(new Set([...(store.deletedQuestionIds || []), qid]));
      store.customQuestions = (store.customQuestions || []).filter((q) => q.questionId !== qid);
      for (const evId of Object.keys(store.eventQuestions)) {
        store.eventQuestions[evId] = store.eventQuestions[evId].filter((id) => id !== qid);
      }
      saveStore(store);
      await mirrorStaticDeleteToGasAsync(store, 'QuestionBank', 'QuestionID', qid);
      return { ok: true } as T;
    }
    const evQMatch = pathname.match(/^\/api\/admin\/events\/([^/]+)\/questions$/);
    if (method === 'PUT' && evQMatch) {
      const evId = decodeURIComponent(evQMatch[1]);
      const qIds = Array.isArray(body.questionIds) ? body.questionIds.map(String) : [];
      store.eventQuestions[evId] = qIds;
      const ev = store.events.find((e) => e.event_id === evId);
      if (ev) ev.total_questions = Math.max(1, qIds.length);
      saveStore(store);
      return { ok: true, count: qIds.length } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/results') {
      await pullAllStaticGas(store).catch(() => {});
      const evId = params.get('eventId') || '';
      const rows = store.submissions
        .filter((s) => !evId || s.event_id === evId)
        .map((s) => {
          const st = store.students.find((x) => x.student_id === s.student_id);
          return {
            ...s,
            full_name: st?.full_name || 'Student',
            mobile_number: st?.mobile_number || '',
            institution: st?.institution || '',
            course: st?.course || '',
          };
        });
      return { results: rows } as T;
    }
    const resDelMatch = pathname.match(/^\/api\/admin\/results\/([^/]+)$/);
    if (method === 'DELETE' && resDelMatch) {
      const subId = decodeURIComponent(resDelMatch[1]);
      const sub = store.submissions.find((s) => s.submission_id === subId);
      if (sub) {
        store.submissions = store.submissions.filter((s) => s.submission_id !== subId);
        delete store.attempts[`${sub.event_id}:${sub.student_id}`];
        recomputeRanks(store, sub.event_id);
        saveStore(store);
        await mirrorStaticDeleteToGasAsync(store, 'QuizSubmissions', 'SubmissionID', subId);
      }
      return { ok: true } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/certificates') {
      await pullAllStaticGas(store).catch(() => {});
      const evId = params.get('eventId') || '';
      return {
        certificates: store.certificates
          .filter((c) => !evId || c.event_id === evId)
          .map((c) => {
            const ev = store.events.find((e) => e.event_id === c.event_id);
            return {
              ...c,
              event_name: ev?.event_name || c.event_id,
              institution_name: ev?.institution_name || store.settings.instituteName,
            };
          }),
      } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/certificates/issue') {
      const studentId = String(body.studentId || '').trim();
      const student = store.students.find((s) => s.student_id === studentId);
      if (!student) httpError(404, 'Student not found.');
      const evId = String(body.eventId || student.event_id);
      const evCode = (evId.split('-')[1] || 'WS').slice(0, 6);
      const cid = `MECI-${evCode}-${new Date().getFullYear()}-${String(store.certificates.length + 1).padStart(4, '0')}${randomCode(3)}`;
      const cert: CertificateRecord = {
        certificate_id: cid,
        student_id: studentId,
        event_id: evId,
        student_name: student.full_name,
        certificate_type: String(body.certificateType || 'Certificate of Participation'),
        issue_date: dateOffset(0),
        verification_token: `ghv_${cid.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        download_request_count: 0,
        last_download_request: '',
        certificate_status: 'VALID',
      };
      store.certificates.push(cert);
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'Certificates', 'CertificateID', cid, [
        cert.certificate_id, cert.student_id, cert.event_id, cert.student_name, cert.certificate_type,
        cert.issue_date, cert.verification_token, '', 0, '', 'VALID',
      ]);
      return { certificate: cert } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/certificates/bulk-issue') {
      const eventId = String(body.eventId || '').trim();
      const mode = body.mode === 'ALL_REGISTERED' ? 'ALL_REGISTERED' : 'SUBMITTED';
      if (!eventId) httpError(400, 'Event ID is required.');
      const ev = store.events.find((e) => e.event_id === eventId);
      if (!ev) httpError(404, 'Workshop event not found.');

      const subByStudent = new Map(
        store.submissions
          .filter((s) => s.event_id === eventId)
          .map((s) => [s.student_id, s])
      );
      const eventStudents = store.students.filter((s) => s.event_id === eventId);
      const targets =
        mode === 'ALL_REGISTERED'
          ? eventStudents
          : eventStudents.filter((s) => subByStudent.has(s.student_id));

      if (targets.length === 0) {
        return { ok: true, issuedCount: 0, skippedCount: 0, totalParticipants: 0 } as T;
      }

      const existingSet = new Set(
        store.certificates
          .filter((c) => c.event_id === eventId)
          .map((c) => `${c.student_id}::${c.certificate_type}`)
      );

      const evCode = (eventId.split('-')[1] || 'WS').slice(0, 6);
      const year = new Date().getFullYear();
      const excellenceThreshold = Number(ev.excellence_threshold ?? 80);
      const newlyIssued: CertificateRecord[] = [];
      let skippedCount = 0;

      for (const st of targets) {
        const sub = subByStudent.get(st.student_id);
        const typesToEnsure: string[] = ['Certificate of Participation'];
        if (sub && Number(sub.percentage) >= excellenceThreshold) {
          typesToEnsure.push('Certificate of Excellence');
        }
        if (sub && sub.rank_num !== null && Number(sub.rank_num) > 0 && Number(sub.rank_num) <= 3) {
          typesToEnsure.push('Certificate of Achievement');
        }

        let issuedForStudent = false;
        for (const certType of typesToEnsure) {
          const key = `${st.student_id}::${certType}`;
          if (existingSet.has(key)) continue;
          const cid = `MECI-${evCode}-${year}-${String(store.certificates.length + 1).padStart(4, '0')}${randomCode(3)}`;
          const cert: CertificateRecord = {
            certificate_id: cid,
            student_id: st.student_id,
            event_id: eventId,
            student_name: st.full_name,
            certificate_type: certType,
            issue_date: dateOffset(0),
            verification_token: `ghv_${cid.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
            download_request_count: 0,
            last_download_request: '',
            certificate_status: 'VALID',
          };
          store.certificates.push(cert);
          existingSet.add(key);
          newlyIssued.push(cert);
          issuedForStudent = true;
        }
        if (!issuedForStudent) skippedCount++;
      }

      if (newlyIssued.length > 0) {
        saveStore(store);
        await Promise.all(
          newlyIssued.map((cert) =>
            mirrorStaticRowToGasAsync(store, 'Certificates', 'CertificateID', cert.certificate_id, [
              cert.certificate_id, cert.student_id, cert.event_id, cert.student_name, cert.certificate_type,
              cert.issue_date, cert.verification_token, '', 0, '', 'VALID',
            ])
          )
        );
      }

      return {
        ok: true,
        issuedCount: newlyIssued.length,
        skippedCount,
        totalParticipants: targets.length,
      } as T;
    }
    const certMatch = pathname.match(/^\/api\/admin\/certificates\/([^/]+)$/);
    if (method === 'PATCH' && certMatch) {
      const cid = decodeURIComponent(certMatch[1]);
      const c = store.certificates.find((x) => x.certificate_id === cid);
      if (!c) httpError(404, 'Certificate not found.');
      if (body.studentName !== undefined) c.student_name = String(body.studentName).trim();
      if (body.certificateType !== undefined) c.certificate_type = String(body.certificateType).trim();
      if (body.status === 'REVOKED' || body.status === 'VALID') c.certificate_status = body.status;
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'Certificates', 'CertificateID', cid, [
        c.certificate_id, c.student_id, c.event_id, c.student_name, c.certificate_type,
        c.issue_date, c.verification_token, '', c.download_request_count || 0, c.last_download_request || '', c.certificate_status,
      ]);
      return { ok: true } as T;
    }
    if (method === 'DELETE' && certMatch) {
      const cid = decodeURIComponent(certMatch[1]);
      store.certificates = store.certificates.filter((x) => x.certificate_id !== cid);
      saveStore(store);
      await mirrorStaticDeleteToGasAsync(store, 'Certificates', 'CertificateID', cid);
      return { ok: true } as T;
    }

    const certStatusMatch = pathname.match(/^\/api\/admin\/certificates\/([^/]+)\/status$/);
    if (method === 'PATCH' && certStatusMatch) {
      const cid = decodeURIComponent(certStatusMatch[1]);
      const c = store.certificates.find((x) => x.certificate_id === cid);
      if (c) {
        c.certificate_status = body.status === 'REVOKED' ? 'REVOKED' : 'VALID';
        saveStore(store);
        await mirrorStaticRowToGasAsync(store, 'Certificates', 'CertificateID', cid, [
          c.certificate_id, c.student_id, c.event_id, c.student_name, c.certificate_type,
          c.issue_date, c.verification_token, '', c.download_request_count || 0, c.last_download_request || '', c.certificate_status,
        ]);
      }
      return { ok: true } as T;
    }

    const pollsMatch = pathname.match(/^\/api\/admin\/polls\/([^/]+)$/);
    if (method === 'GET' && pollsMatch) {
      await pullAllStaticGas(store).catch(() => {});
      const evId = decodeURIComponent(pollsMatch[1]);
      return {
        polls: store.polls
          .filter((p) => p.event_id === evId)
          .map((p) => ({
            ...p,
            options_json: JSON.stringify(p.options),
            options: p.options.map((label) => ({
              label,
              count: Object.values(p.votes).filter((v) => v === label).length,
            })),
            totalVotes: Object.keys(p.votes).length,
          })),
      } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/polls') {
      const evId = String(body.eventId || store.defaultEventId);
      const q = String(body.question || '').trim();
      const opts = Array.isArray(body.options) ? body.options.map(String).filter(Boolean) : [];
      if (!evId || !q || opts.length < 2) httpError(400, 'Event, poll question, and at least 2 options are required.');
      store.polls.forEach((p) => { if (p.event_id === evId) p.status = 'CLOSED'; });
      const pollId = `POLL-${Date.now()}`;
      const newPoll: StaticPoll = {
        poll_id: pollId,
        event_id: evId,
        poll_question: q,
        options: opts,
        status: 'OPEN',
        start_time: istNow(),
        votes: {},
      };
      store.polls.unshift(newPoll);
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'LivePolls', 'PollID', pollId, [
        pollId, evId, q, opts.join(' | '), 'OPEN', newPoll.start_time, '',
      ]);
      return { pollId } as T;
    }
    const pollCloseMatch = pathname.match(/^\/api\/admin\/polls\/([^/]+)\/close$/);
    if (method === 'POST' && pollCloseMatch) {
      const pollId = decodeURIComponent(pollCloseMatch[1]);
      const p = store.polls.find((x) => x.poll_id === pollId);
      if (p) {
        p.status = 'CLOSED';
        saveStore(store);
        await mirrorStaticRowToGasAsync(store, 'LivePolls', 'PollID', pollId, [
          p.poll_id, p.event_id, p.poll_question, p.options.join(' | '), 'CLOSED', p.start_time, istNow(),
        ]);
      }
      return { ok: true } as T;
    }
    if (method === 'DELETE' && pollsMatch) {
      const pollId = decodeURIComponent(pollsMatch[1]);
      store.polls = store.polls.filter((x) => x.poll_id !== pollId);
      saveStore(store);
      await mirrorStaticDeleteToGasAsync(store, 'LivePolls', 'PollID', pollId);
      return { ok: true } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/leads') {
      await pullAllStaticGas(store).catch(() => {});
      return { leads: store.leads } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/leads') {
      const studentName = String(body.studentName || '').trim();
      const mobile = normalizeIndianMobile(body.mobile);
      if (!studentName || !mobile) httpError(400, 'Valid name and 10-digit Indian mobile number are required.');
      const leadId = `LEAD-${Date.now()}-${randomCode(2)}`;
      const leadRec: StaticLead = {
        lead_id: leadId,
        student_id: String(body.studentId || ''),
        event_id: String(body.eventId || ''),
        student_name: studentName,
        mobile,
        interested_course: String(body.interestedCourse || 'ADCA'),
        demo_class_date: String(body.demoClassDate || ''),
        consent_status: 'MANUAL_ADMIN',
        lead_status: String(body.leadStatus || 'NEW'),
        follow_up_date: String(body.followUpDate || ''),
        remarks: String(body.remarks || ''),
        created_at: istNow(),
      };
      store.leads.unshift(leadRec);
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'AdmissionLeads', 'LeadID', leadId, [
        leadRec.lead_id, leadRec.student_id, leadRec.event_id, leadRec.student_name, leadRec.mobile,
        leadRec.interested_course, leadRec.demo_class_date, leadRec.consent_status, leadRec.lead_status,
        leadRec.follow_up_date, leadRec.remarks,
      ]);
      return { leadId } as T;
    }
    const leadMatch = pathname.match(/^\/api\/admin\/leads\/([^/]+)$/);
    if (method === 'PATCH' && leadMatch) {
      const lid = decodeURIComponent(leadMatch[1]);
      const lead = store.leads.find((l) => l.lead_id === lid);
      if (!lead) httpError(404, 'Lead not found.');
      if (body.studentName !== undefined) lead.student_name = String(body.studentName).trim();
      if (body.mobile !== undefined && String(body.mobile).trim()) {
        const mob = normalizeIndianMobile(body.mobile);
        if (!mob) httpError(400, 'Invalid 10-digit Indian mobile number.');
        lead.mobile = mob;
      }
      if (body.interestedCourse !== undefined) lead.interested_course = String(body.interestedCourse);
      if (body.demoClassDate !== undefined) lead.demo_class_date = String(body.demoClassDate);
      if (body.leadStatus !== undefined) lead.lead_status = String(body.leadStatus);
      if (body.followUpDate !== undefined) lead.follow_up_date = String(body.followUpDate);
      if (body.remarks !== undefined) lead.remarks = String(body.remarks);
      saveStore(store);
      await mirrorStaticRowToGasAsync(store, 'AdmissionLeads', 'LeadID', lid, [
        lead.lead_id, lead.student_id, lead.event_id, lead.student_name, lead.mobile,
        lead.interested_course, lead.demo_class_date, lead.consent_status, lead.lead_status,
        lead.follow_up_date, lead.remarks,
      ]);
      return { ok: true } as T;
    }
    if (method === 'DELETE' && leadMatch) {
      const lid = decodeURIComponent(leadMatch[1]);
      store.leads = store.leads.filter((l) => l.lead_id !== lid);
      saveStore(store);
      await mirrorStaticDeleteToGasAsync(store, 'AdmissionLeads', 'LeadID', lid);
      return { ok: true } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/analytics/charts') {
      await pullAllStaticGas(store).catch(() => {});
      const subs = store.submissions;
      const dist = [0, 0, 0, 0, 0];
      subs.forEach((s) => {
        if (s.percentage < 40) dist[0]++;
        else if (s.percentage < 60) dist[1]++;
        else if (s.percentage < 75) dist[2]++;
        else if (s.percentage < 90) dist[3]++;
        else dist[4]++;
      });
      const courseCounts: Record<string, number> = {};
      store.students.forEach((s) => {
        const key = s.interested_course || 'Not Decided';
        courseCounts[key] = (courseCounts[key] || 0) + 1;
      });
      return {
        scoreDistribution: {
          labels: ['0-39%', '40-59%', '60-74%', '75-89%', '90-100%'],
          values: dist,
        },
        courseInterest: {
          labels: Object.keys(courseCounts),
          values: Object.values(courseCounts),
        },
        eventParticipation: {
          labels: store.events.map((e) => e.event_id),
          registered: store.events.map((e) => store.students.filter((s) => s.event_id === e.event_id).length),
          submitted: store.events.map((e) => store.submissions.filter((s) => s.event_id === e.event_id).length),
        },
        knowledgeLevels: {
          labels: ['Beginner', 'Basic Knowledge', 'Intermediate', 'Advanced'],
          values: ['Beginner', 'Basic Knowledge', 'Intermediate', 'Advanced'].map(
            (lvl) => store.students.filter((s) => s.knowledge_level === lvl).length
          ),
        },
      } as T;
    }

    if (method === 'POST' && pathname === '/api/admin/demo/clear') {
      const before = store.events.length;
      store.events = store.events.filter((e) => !e.event_id.startsWith('DEMO-'));
      store.students = store.students.filter((s) => !s.event_id.startsWith('DEMO-'));
      store.submissions = store.submissions.filter((s) => !s.event_id.startsWith('DEMO-'));
      store.certificates = store.certificates.filter((c) => !c.event_id.startsWith('DEMO-'));
      saveStore(store);
      return { removedEvents: before - store.events.length } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/gas-files-preview') {
      return {
        fileList: ['Code.gs', 'Index.html', 'README.md'],
        deploymentGuideHi: 'GitHub Pages मोड सक्रिय है। फुल बैकएंड एक्सपोर्ट हेतु Node.js सर्वर उपयोग करें।',
        readmeEn: 'Running in GitHub Pages static mode with browser persistence.',
        testingChecklist: 'All public, student, quiz, certificate, leaderboard, and admin demo features are live.',
      } as T;
    }

    return { ok: true } as T;
  }

  httpError(404, `Endpoint not available in static GitHub Pages mode: ${pathname}`);
}

export function exportStaticDownload(url: string, fallbackFilename: string): void {
  const store = loadStore();
  let content = '';
  let mime = 'text/csv;charset=utf-8;';

  if (url.includes('/backup')) {
    content = JSON.stringify(store, null, 2);
    mime = 'application/json;charset=utf-8;';
  } else if (url.includes('/students')) {
    const header = 'Student ID,Event ID,Full Name,Mobile,Institution,Course,Interested Course\n';
    content =
      header +
      store.students
        .map((s) =>
          [s.student_id, s.event_id, s.full_name, s.mobile_number, s.institution, s.course, s.interested_course]
            .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
            .join(',')
        )
        .join('\n');
  } else if (url.includes('/results')) {
    const header = 'Submission ID,Student ID,Event ID,Score,Total,Percentage,Time Seconds,Performance\n';
    content =
      header +
      store.submissions
        .map((s) =>
          [s.submission_id, s.student_id, s.event_id, s.obtained_marks, s.total_marks, s.percentage, s.time_taken_seconds, s.performance]
            .join(',')
        )
        .join('\n');
  } else {
    content = JSON.stringify(store.leads, null, 2);
    mime = 'application/json;charset=utf-8;';
  }

  const blob = new Blob([content], { type: mime });
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
}
