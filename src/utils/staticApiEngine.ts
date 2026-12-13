/**
 * Client-side static engine for GitHub Pages (`VITE_STATIC_MODE=true`).
 * Mirrors the Express + SQLite API contract in localStorage so the entire
 * MECI Skill Challenge platform (Landing, Live Leaderboard + Charts/SmartArt,
 * Registration, Bilingual Quiz, Instant A4 PDF Certificates, QR Verification,
 * Projector Mode, and Admin Dashboard) runs 100% live on GitHub Pages without
 * requiring a separate Node.js server.
 */
import { QUESTION_BANK_100 } from '../../server/questionBankData';
import {
  DEFAULT_DIRECTOR_PHOTO_URL,
  DEFAULT_LOGO_URL,
  DEFAULT_SIGNATURE_URL,
  DEFAULT_WEBSITE_URL,
} from '../i18n';
import type { CertificateRecord, LeaderboardEntry, PublicSettings, WorkshopEvent } from '../types';

const STORAGE_KEY = 'meci_gh_pages_store_v1';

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
    phone: '+91-9999999999',
    whatsapp: '919999999999',
    websiteUrl: DEFAULT_WEBSITE_URL,
    mapsUrl: 'https://maps.google.com/?q=Birdpur+Siddharthnagar+Uttar+Pradesh',
    privacyNotice: 'Participant details are used strictly for workshop administration, quiz evaluation, and QR-verified digital certificates.',
    dataRetentionDays: '365',
    defaultEventId: 'DEMO-SVC-2026',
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

function createSeededStore(): StaticStore {
  const year = new Date().getFullYear();
  const seeds = [
    {
      eventId: 'DEMO-SVC-2026',
      eventName: 'AI, Digital Skills & Future Career Opportunities',
      institutionName: 'Swami Vivekananda Inter College, Bansi',
      daysOffset: 0,
      registrationStatus: 'OPEN' as const,
      workshopStatus: 'LIVE' as const,
      quizStatus: 'ACTIVE' as const,
      reviewReleased: 0,
      leaderboardFinalized: 0,
      minorConsentRequired: 1,
      qIds: ['Q001','Q004','Q011','Q012','Q014','Q021','Q022','Q023','Q033','Q042','Q044','Q051','Q062','Q071','Q082'],
      poll: {
        pollId: 'POLL-DEMO-SVC-01',
        question: 'Which digital skill are you most excited to learn after today’s workshop?',
        options: ['AI & ChatGPT Tools', 'Advanced Excel', 'Graphic Design & Video Editing', 'Web Development & Coding'],
        status: 'OPEN' as const,
      },
      students: [
        { id: 'MECI-SVC-00001', name: 'Ananya Mishra', mobile: '9839110001', course: 'Class 12 (Science)', sem: '2025-26', city: 'Bansi', ic: 'ADCA', correct: 14, sec: 265 },
        { id: 'MECI-SVC-00002', name: 'Rohan Yadav', mobile: '9839110002', course: 'Class 12 (Maths)', sem: '2025-26', city: 'Bansi', ic: 'Artificial Intelligence', correct: 13, sec: 292 },
        { id: 'MECI-SVC-00003', name: 'Khushi Srivastava', mobile: '9839110003', course: 'Class 11 (Commerce)', sem: '2025-26', city: 'Khesraha', ic: 'Tally Prime with GST', correct: 12, sec: 318 },
        { id: 'MECI-SVC-00004', name: 'Aditya Kumar Verma', mobile: '9839110004', course: 'Class 12 (Arts)', sem: '2025-26', city: 'Bansi', ic: 'CCC', correct: 10, sec: 360 },
        { id: 'MECI-SVC-00005', name: 'Shreya Tripathi', mobile: '9839110005', course: 'Class 11 (Science)', sem: '2025-26', city: 'Bansi', ic: 'Graphic Designing', correct: 9, sec: 410 },
        { id: 'MECI-SVC-00006', name: 'Harshvardhan Pandey', mobile: '9839110006', course: 'Class 12 (Science)', sem: '2025-26', city: 'Bansi', ic: 'Web Development' },
      ],
    },
    {
      eventId: 'DEMO-KDC-2026',
      eventName: 'Practical MS Office, Excel & Workplace Productivity',
      institutionName: 'Kapilvastu Degree College, Naugarh',
      daysOffset: -2,
      registrationStatus: 'OPEN' as const,
      workshopStatus: 'LIVE' as const,
      quizStatus: 'ACTIVE' as const,
      reviewReleased: 1,
      leaderboardFinalized: 1,
      minorConsentRequired: 0,
      qIds: ['Q002','Q005','Q011','Q013','Q015','Q031','Q032','Q034','Q041','Q043','Q052','Q061','Q072','Q081','Q091'],
      poll: {
        pollId: 'POLL-DEMO-KDC-01',
        question: 'Which office productivity tool do you use least confidently right now?',
        options: ['MS Excel Formulas & PivotTables', 'PowerPoint Presentations', 'Professional Resume in Word', 'Cloud Storage & Email Etiquette'],
        status: 'OPEN' as const,
      },
      students: [
        { id: 'MECI-KDC-00001', name: 'Vivek Chaudhary', mobile: '9839220001', course: 'B.Sc.', sem: '5th Semester', city: 'Naugarh', ic: 'Advanced Excel', correct: 15, sec: 242 },
        { id: 'MECI-KDC-00002', name: 'Priya Gupta', mobile: '9839220002', course: 'B.Com', sem: '3rd Semester', city: 'Naugarh', ic: 'Tally Prime with GST', correct: 14, sec: 278 },
        { id: 'MECI-KDC-00003', name: 'Saurabh Tiwari', mobile: '9839220003', course: 'BCA', sem: '4th Semester', city: 'Birdpur', ic: 'Web Development', correct: 13, sec: 255 },
        { id: 'MECI-KDC-00004', name: 'Neha Singh', mobile: '9839220004', course: 'B.A.', sem: '2nd Year', city: 'Tetari Bazar', ic: 'ADCA', correct: 11, sec: 334 },
        { id: 'MECI-KDC-00005', name: 'Mohd. Armaan Khan', mobile: '9839220005', course: 'B.Com', sem: '1st Year', city: 'Naugarh', ic: 'DCA', correct: 10, sec: 388 },
        { id: 'MECI-KDC-00006', name: 'Ritu Maurya', mobile: '9839220006', course: 'B.Sc.', sem: '1st Semester', city: 'Usaka Bazar', ic: 'CCC', correct: 8, sec: 425 },
      ],
    },
    {
      eventId: 'DEMO-SBP-2026',
      eventName: 'Cyber Safety, Web Development & AI Productivity Tools',
      institutionName: 'Shastri Polytechnic & Technical Institute, Shohratgarh',
      daysOffset: -7,
      registrationStatus: 'CLOSED' as const,
      workshopStatus: 'ENDED' as const,
      quizStatus: 'CLOSED' as const,
      reviewReleased: 1,
      leaderboardFinalized: 1,
      minorConsentRequired: 0,
      qIds: ['Q003','Q021','Q024','Q025','Q041','Q042','Q045','Q051','Q053','Q061','Q063','Q071','Q073','Q083','Q092'],
      poll: {
        pollId: 'POLL-DEMO-SBP-01',
        question: 'Have you built a live website or portfolio project before today?',
        options: ['Yes, using HTML/CSS', 'Only basic college assignments', 'No, want to build my first one', 'Prefer mobile/video editing'],
        status: 'CLOSED' as const,
      },
      students: [
        { id: 'MECI-SBP-00001', name: 'Deepak Kumar Patel', mobile: '9839330001', course: 'Diploma (CS & Engg)', sem: '4th Semester', city: 'Shohratgarh', ic: 'Web Development', correct: 14, sec: 230 },
        { id: 'MECI-SBP-00002', name: 'Arpita Jaiswal', mobile: '9839330002', course: 'Diploma (IT)', sem: '2nd Semester', city: 'Shohratgarh', ic: 'Artificial Intelligence', correct: 13, sec: 270 },
        { id: 'MECI-SBP-00003', name: 'Nikhil Kumar Shukla', mobile: '9839330003', course: 'Diploma (Electronics)', sem: '6th Semester', city: 'Barhni', ic: 'ADCA', correct: 12, sec: 305 },
        { id: 'MECI-SBP-00004', name: 'Komal Vishwakarma', mobile: '9839330004', course: 'Diploma (CS & Engg)', sem: '2nd Semester', city: 'Shohratgarh', ic: 'Graphic Designing', correct: 11, sec: 345 },
        { id: 'MECI-SBP-00005', name: 'Manish Kumar Gautam', mobile: '9839330005', course: 'Diploma (Electrical)', sem: '4th Semester', city: 'Shohratgarh', ic: 'DCA', correct: 9, sec: 398 },
      ],
    },
    {
      eventId: 'DEMO-GPS-2026',
      eventName: 'Computer Fundamentals, Internet Literacy & Smart Study',
      institutionName: 'Gautam Buddha Public Senior Secondary School, Birdpur',
      daysOffset: -1,
      registrationStatus: 'OPEN' as const,
      workshopStatus: 'LIVE' as const,
      quizStatus: 'ACTIVE' as const,
      reviewReleased: 0,
      leaderboardFinalized: 0,
      minorConsentRequired: 1,
      qIds: ['Q001','Q002','Q006','Q011','Q012','Q016','Q021','Q031','Q041','Q051','Q061','Q071','Q075','Q081','Q095'],
      poll: {
        pollId: 'POLL-DEMO-GPS-01',
        question: 'How do you mostly use computers or smartphones for studying?',
        options: ['Watching educational videos', 'Practicing typing & MS Office', 'Using AI tools for doubts', 'I am just getting started'],
        status: 'OPEN' as const,
      },
      students: [
        { id: 'MECI-GPS-00001', name: 'Aarav Kasaudhan', mobile: '9839440001', course: 'Class 12', sem: '2025-26', city: 'Birdpur', ic: 'ADCA', correct: 13, sec: 280 },
        { id: 'MECI-GPS-00002', name: 'Sakshi Chaudhary', mobile: '9839440002', course: 'Class 11', sem: '2025-26', city: 'Birdpur', ic: 'CCC', correct: 12, sec: 312 },
        { id: 'MECI-GPS-00003', name: 'Prashant Kumar', mobile: '9839440003', course: 'Class 10', sem: '2025-26', city: 'Birdpur', ic: 'DCA', correct: 10, sec: 350 },
        { id: 'MECI-GPS-00004', name: 'Divya Sharma', mobile: '9839440004', course: 'Class 12', sem: '2025-26', city: 'Birdpur', ic: 'Video Editing', correct: 9, sec: 375 },
        { id: 'MECI-GPS-00005', name: 'Yashwant Maurya', mobile: '9839440005', course: 'Class 9', sem: '2025-26', city: 'Birdpur', ic: 'DCA' },
      ],
    },
    {
      eventId: 'DEMO-MMC-2026',
      eventName: 'Digital Careers, Tally Prime & Office Automation Workshop',
      institutionName: 'Mahamaya Mahila Mahavidyalaya, Itwa',
      daysOffset: 1,
      registrationStatus: 'OPEN' as const,
      workshopStatus: 'LIVE' as const,
      quizStatus: 'ACTIVE' as const,
      reviewReleased: 0,
      leaderboardFinalized: 0,
      minorConsentRequired: 0,
      qIds: ['Q001','Q003','Q012','Q014','Q022','Q024','Q032','Q033','Q043','Q052','Q062','Q072','Q082','Q091','Q094'],
      poll: {
        pollId: 'POLL-DEMO-MMC-01',
        question: 'Which career pathway appeals most to you after graduation?',
        options: ['Government & Banking Exams', 'Accounting & GST (Tally Prime)', 'Digital Marketing & Graphic Design', 'Teaching & Office Administration'],
        status: 'OPEN' as const,
      },
      students: [
        { id: 'MECI-MMC-00001', name: 'Pooja Verma', mobile: '9839550001', course: 'B.Com', sem: '4th Semester', city: 'Itwa', ic: 'Tally Prime with GST', correct: 14, sec: 268 },
        { id: 'MECI-MMC-00002', name: 'Aakanksha Pandey', mobile: '9839550002', course: 'B.A.', sem: '3rd Year', city: 'Itwa', ic: 'ADCA', correct: 12, sec: 301 },
        { id: 'MECI-MMC-00003', name: 'Sonal Singh', mobile: '9839550003', course: 'B.Sc.', sem: '2nd Year', city: 'Domariyaganj', ic: 'Advanced Excel', correct: 11, sec: 329 },
        { id: 'MECI-MMC-00004', name: 'Nandini Dubey', mobile: '9839550004', course: 'B.A.', sem: '1st Year', city: 'Itwa', ic: 'CCC', correct: 8, sec: 415 },
        { id: 'MECI-MMC-00005', name: 'Roshni Khatoon', mobile: '9839550005', course: 'B.Com', sem: '2nd Semester', city: 'Itwa', ic: 'Graphic Designing' },
      ],
    },
  ];

  const events: WorkshopEvent[] = [];
  const eventQuestions: Record<string, string[]> = {};
  const students: StaticStudent[] = [];
  const submissions: StaticSubmission[] = [];
  const certificates: CertificateRecord[] = [];
  const polls: StaticPoll[] = [];
  const leads: StaticLead[] = [];

  let certSeq = 1;
  const qMap = new Map(QUESTION_BANK_100.map((q) => [q.questionId, q]));

  seeds.forEach((ev, evIdx) => {
    const evDate = dateOffset(ev.daysOffset);
    const evCode = ev.eventId.split('-')[1] || 'WS';
    events.push({
      event_id: ev.eventId,
      event_name: ev.eventName,
      institution_name: ev.institutionName,
      event_date: evDate,
      duration: '1 Hour',
      instructor: 'Satya Kasaudhan',
      registration_status: ev.registrationStatus,
      workshop_status: ev.workshopStatus,
      quiz_status: ev.quizStatus,
      certificate_status: 'AUTO',
      quiz_mode: 'INDEPENDENT',
      total_questions: ev.qIds.length,
      marks_per_question: 1,
      negative_marking: 0,
      passing_percentage: 40,
      quiz_duration_minutes: 10,
      question_timer_seconds: 45,
      certificate_type: 'Participation',
      excellence_threshold: 80,
      review_released: ev.reviewReleased,
      leaderboard_finalized: ev.leaderboardFinalized,
      minor_consent_required: ev.minorConsentRequired,
      active_question_order: 0,
      reveal_active_answer: 0,
      presenter_slide: 'WELCOME',
      is_archived: 0,
      created_at: `${evDate} 09:00:00 IST`,
      registered_count: ev.students.length,
    });
    eventQuestions[ev.eventId] = ev.qIds;

    const votes: Record<string, string> = {};
    ev.students.forEach((st, sIdx) => {
      students.push({
        student_id: st.id,
        event_id: ev.eventId,
        full_name: st.name,
        mobile_number: st.mobile,
        email: '',
        institution: ev.institutionName,
        course: st.course,
        semester: st.sem,
        city: st.city,
        interested_course: st.ic,
        career_interest: 'Digital Career',
        knowledge_level: 'Intermediate',
        registration_time: `${evDate} 10:${String(10 + sIdx).padStart(2, '0')}:15 IST`,
        marketing_consent: 1,
        guardian_consent: ev.minorConsentRequired,
        guardian_name: '',
        recovery_code: `${100000 + evIdx * 1000 + sIdx + 1}`,
      });
      votes[st.id] = ev.poll.options[sIdx % ev.poll.options.length];

      if (typeof st.correct === 'number') {
        const totalQ = ev.qIds.length;
        const correct = st.correct;
        const unattempted = correct < totalQ - 2 ? 1 : 0;
        const incorrect = Math.max(0, totalQ - correct - unattempted);
        const pct = Number(((correct / totalQ) * 100).toFixed(1));
        const subId = `SUB-${ev.eventId}-${String(sIdx + 1).padStart(3, '0')}`;
        const answers = ev.qIds.map((qid, qi) => {
          const q = qMap.get(qid);
          const correctOpt = q?.correctOption || 'A';
          const wrongOpt = (['A', 'B', 'C', 'D'].find((o) => o !== correctOpt) || 'B');
          if (qi < correct) {
            return { question_id: qid, selected_option: correctOpt, correct_option: correctOpt, is_correct: 1, marks_awarded: 1 };
          }
          if (qi < correct + incorrect) {
            return { question_id: qid, selected_option: wrongOpt, correct_option: correctOpt, is_correct: 0, marks_awarded: 0 };
          }
          return { question_id: qid, selected_option: '', correct_option: correctOpt, is_correct: 0, marks_awarded: 0 };
        });

        submissions.push({
          submission_id: subId,
          student_id: st.id,
          event_id: ev.eventId,
          total_questions: totalQ,
          attempted: correct + incorrect,
          correct,
          incorrect,
          unattempted,
          obtained_marks: correct,
          total_marks: totalQ,
          percentage: pct,
          start_time: `${evDate} 10:30:00 IST`,
          submission_time: `${evDate} 10:${String(35 + sIdx).padStart(2, '0')}:20 IST`,
          submitted_at_ms: Date.now() - Math.abs(ev.daysOffset) * 86400_000 - (10 - sIdx) * 60_000,
          time_taken_seconds: st.sec || 300,
          rank_num: null,
          performance: perfCategory(pct).label,
          answers,
        });

        const partId = `MECI-${evCode}-${year}-${String(certSeq++).padStart(5, '0')}`;
        certificates.push({
          certificate_id: partId,
          student_id: st.id,
          event_id: ev.eventId,
          student_name: st.name,
          certificate_type: 'Certificate of Participation',
          issue_date: evDate,
          verification_token: `ghv_${partId.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
          download_request_count: 1,
          last_download_request: `${evDate} 11:05:00 IST`,
          certificate_status: 'VALID',
        });

        if (pct >= 80) {
          const excId = `MECI-${evCode}-${year}-${String(certSeq++).padStart(5, '0')}`;
          certificates.push({
            certificate_id: excId,
            student_id: st.id,
            event_id: ev.eventId,
            student_name: st.name,
            certificate_type: 'Certificate of Excellence',
            issue_date: evDate,
            verification_token: `ghv_${excId.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
            download_request_count: 1,
            last_download_request: `${evDate} 11:08:00 IST`,
            certificate_status: 'VALID',
          });
        }
      }
    });

    polls.push({
      poll_id: ev.poll.pollId,
      event_id: ev.eventId,
      poll_question: ev.poll.question,
      options: ev.poll.options,
      status: ev.poll.status,
      start_time: `${evDate} 10:15:00 IST`,
      votes,
    });

    // Seed 1 sample lead per institution
    const topSt = ev.students[0];
    leads.push({
      lead_id: `LEAD-${ev.eventId}-01`,
      student_id: topSt.id,
      event_id: ev.eventId,
      student_name: topSt.name,
      mobile: topSt.mobile,
      interested_course: topSt.ic,
      demo_class_date: dateOffset(2),
      consent_status: 'EXPLICIT_ENQUIRY',
      lead_status: 'DEMO_BOOKED',
      follow_up_date: dateOffset(3),
      remarks: `Interested in ${topSt.ic} batch after ${ev.institutionName} workshop.`,
      created_at: `${evDate} 11:20:00 IST`,
    });
  });

  const store: StaticStore = {
    settings: makeDefaultSettings(),
    defaultEventId: 'DEMO-SVC-2026',
    events,
    eventQuestions,
    students,
    submissions,
    certificates,
    polls,
    leads,
    attempts: {},
    studentSessions: {},
    adminTokens: [],
  };

  for (const ev of store.events) {
    recomputeRanks(store, ev.event_id);
  }
  return store;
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
        return parsed;
      }
    }
  } catch {
    // rebuild fresh seed
  }
  const fresh = createSeededStore();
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
  return {
    ...ev,
    registered_count: store.students.filter((s) => s.event_id === ev.event_id).length,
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
    const reqEvId = params.get('eventId') || store.defaultEventId;
    const found =
      store.events.find((e) => e.event_id === reqEvId) ||
      store.events[0] ||
      null;
    return {
      settings: store.settings,
      event: found ? withEventCounts(store, found) : null,
      activeEvents: store.events.map((e) => ({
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
    const tok = (params.get('token') || '').trim();
    const certId = (params.get('certificateId') || '').trim();
    const cert = store.certificates.find(
      (c) => (tok && c.verification_token === tok) || (certId && c.certificate_id.toUpperCase() === certId.toUpperCase())
    );
    if (!cert) {
      return { valid: false, status: 'NOT_FOUND', message: 'No official MECI certificate matches that ID or verification token.' } as T;
    }
    const ev = store.events.find((e) => e.event_id === cert.event_id);
    return {
      valid: cert.certificate_status === 'VALID',
      status: cert.certificate_status,
      certificate: {
        certificateId: cert.certificate_id,
        studentName: cert.student_name,
        certificateType: cert.certificate_type,
        issueDate: cert.issue_date,
        eventName: ev?.event_name || 'MECI Digital Skills Workshop',
        institutionName: ev?.institution_name || store.settings.instituteName,
        eventDate: ev?.event_date || cert.issue_date,
        instructor: ev?.instructor || store.settings.directorName,
        issuer: store.settings.instituteName,
      },
    } as T;
  }

  // 6. PUBLIC REGISTER
  if (method === 'POST' && pathname === '/api/public/register') {
    const eventId = String(body.eventId || store.defaultEventId);
    const fullName = String(body.fullName || '').trim();
    const mobileNumber = String(body.mobileNumber || '').replace(/\D/g, '');
    if (!fullName || mobileNumber.length !== 10) {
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

    const code = ev.event_id.split('-')[1] || 'WS';
    const nextNum = store.students.filter((s) => s.event_id === eventId).length + 1;
    const studentId = `MECI-${code}-${String(nextNum).padStart(5, '0')}`;
    const recoveryCode = String(Math.floor(100000 + Math.random() * 900000));
    const sessToken = `gh_stu_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    store.students.push({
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
    });
    store.studentSessions[sessToken] = { studentId, eventId };
    saveStore(store);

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
    const sid = String(body.studentId || '').trim().toUpperCase();
    const mobile = String(body.mobileNumber || '').replace(/\D/g, '');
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
    const leadId = `LEAD-${Date.now().toString().slice(-6)}`;
    store.leads.unshift({
      lead_id: leadId,
      student_id: String(body.studentId || ''),
      event_id: String(body.eventId || ''),
      student_name: String(body.studentName || ''),
      mobile: String(body.mobile || ''),
      interested_course: String(body.interestedCourse || 'ADCA'),
      demo_class_date: String(body.demoClassDate || ''),
      consent_status: 'EXPLICIT_ENQUIRY',
      lead_status: 'NEW',
      follow_up_date: dateOffset(1),
      remarks: String(body.remarks || ''),
      created_at: istNow(),
    });
    saveStore(store);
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

  // 10. STUDENT POLL VOTE
  if (method === 'POST' && pathname === '/api/student/poll/vote') {
    const { st } = requireStudent();
    const poll = store.polls.find((p) => p.poll_id === String(body.pollId || ''));
    if (!poll || poll.status !== 'OPEN') httpError(400, 'Poll is closed.');
    poll.votes[st.student_id] = String(body.selectedOption || '');
    saveStore(store);
    return { ok: true } as T;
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
    const qMap = new Map(QUESTION_BANK_100.map((q) => [q.questionId, q]));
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
    const qMap = new Map(QUESTION_BANK_100.map((q) => [q.questionId, q]));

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
    const subId = `SUB-${ev.event_id}-${Date.now().toString().slice(-5)}`;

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
    const evCode = ev.event_id.split('-')[1] || 'WS';
    const year = new Date().getFullYear();
    const nextSeq = () => String(store.certificates.length + 1).padStart(5, '0');
    const pCertId = `MECI-${evCode}-${year}-${nextSeq()}`;
    store.certificates.push({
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
    });
    if (pct >= (ev.excellence_threshold || 80)) {
      const eCertId = `MECI-${evCode}-${year}-${nextSeq()}`;
      store.certificates.push({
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
      });
    }

    saveStore(store);
    return { submissionId: subId, percentage: pct } as T;
  }

  // 14. STUDENT RESULT
  if (method === 'GET' && pathname === '/api/student/result') {
    const { st, ev } = requireStudent();
    const sub = store.submissions.find((s) => s.student_id === st.student_id && s.event_id === ev.event_id);
    if (!sub) httpError(404, 'No quiz submission found yet.');
    const perf = perfCategory(sub.percentage);
    const qMap = new Map(QUESTION_BANK_100.map((q) => [q.questionId, q]));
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

  // 16. ADMIN AUTH (Browser Demo Mode for GitHub Pages)
  if (method === 'POST' && pathname === '/api/admin/auth/login') {
    const pwd = String(body.password || '');
    if (pwd !== 'MECI@Admin2026') {
      httpError(401, 'Invalid instructor password. (GitHub Pages Demo Password: MECI@Admin2026)');
    }
    const adminTok = `gh_adm_${Date.now()}`;
    store.adminTokens.push(adminTok);
    saveStore(store);
    return { token: adminTok } as T;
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
      const totalSubs = store.submissions.length;
      const avgScore =
        totalSubs > 0
          ? Number((store.submissions.reduce((a, b) => a + b.percentage, 0) / totalSubs).toFixed(1))
          : 0;
      const highestScore = totalSubs > 0 ? Math.max(...store.submissions.map((s) => s.percentage)) : 0;
      const interestedLeads = store.leads.length;
      return {
        totalEvents: store.events.length,
        totalStudents: store.students.length,
        totalSubmissions: totalSubs,
        averagePercentage: avgScore,
        highestPercentage: highestScore,
        totalCertificates: store.certificates.length,
        totalLeads: interestedLeads,
      } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/settings') {
      return { settings: store.settings } as T;
    }
    if (method === 'PATCH' && pathname === '/api/admin/settings') {
      store.settings = { ...store.settings, ...(body as Partial<PublicSettings>) };
      saveStore(store);
      return { settings: store.settings } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/events') {
      return { events: store.events.map((e) => withEventCounts(store, e)) } as T;
    }
    if (method === 'POST' && pathname === '/api/admin/events') {
      const evId = String(body.eventId || `MECI-WS-${Date.now().toString().slice(-4)}`).toUpperCase();
      const ev: WorkshopEvent = {
        event_id: evId,
        event_name: String(body.eventName || 'AI & Digital Skills Workshop'),
        institution_name: String(body.institutionName || 'Partner Institution'),
        event_date: String(body.eventDate || dateOffset(0)),
        duration: String(body.duration || '1 Hour'),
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
      store.eventQuestions[evId] = QUESTION_BANK_100.slice(0, 15).map((q) => q.questionId);
      saveStore(store);
      return { event: ev } as T;
    }

    const evPatchMatch = pathname.match(/^\/api\/admin\/events\/([^/]+)$/);
    if (method === 'PATCH' && evPatchMatch) {
      const evId = decodeURIComponent(evPatchMatch[1]);
      const ev = store.events.find((e) => e.event_id === evId);
      if (!ev) httpError(404, 'Event not found.');
      Object.assign(ev, body);
      saveStore(store);
      return { event: ev } as T;
    }
    if (method === 'DELETE' && evPatchMatch) {
      const evId = decodeURIComponent(evPatchMatch[1]);
      store.events = store.events.filter((e) => e.event_id !== evId);
      saveStore(store);
      return { ok: true } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/students') {
      const evId = params.get('eventId') || '';
      const q = (params.get('search') || '').toLowerCase();
      const rows = store.students
        .filter((s) => (!evId || s.event_id === evId))
        .filter((s) => !q || `${s.full_name} ${s.student_id} ${s.mobile_number} ${s.course}`.toLowerCase().includes(q));
      return { students: rows } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/questions') {
      const evId = params.get('eventId') || '';
      const cat = params.get('category') || '';
      const linked = (store.eventQuestions[evId] || []).map((question_id) => ({ question_id }));
      const qs = QUESTION_BANK_100.filter((q) => !cat || q.category === cat).map((q) => ({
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

    if (method === 'GET' && pathname === '/api/admin/results') {
      const evId = params.get('eventId') || '';
      const rows = store.submissions
        .filter((s) => !evId || s.event_id === evId)
        .map((s) => {
          const st = store.students.find((x) => x.student_id === s.student_id);
          return { ...s, full_name: st?.full_name || 'Student', mobile_number: st?.mobile_number || '' };
        });
      return { results: rows } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/certificates') {
      const evId = params.get('eventId') || '';
      return {
        certificates: store.certificates.filter((c) => !evId || c.event_id === evId),
      } as T;
    }

    const certStatusMatch = pathname.match(/^\/api\/admin\/certificates\/([^/]+)\/status$/);
    if (method === 'PATCH' && certStatusMatch) {
      const cid = decodeURIComponent(certStatusMatch[1]);
      const c = store.certificates.find((x) => x.certificate_id === cid);
      if (c) {
        c.certificate_status = body.status === 'REVOKED' ? 'REVOKED' : 'VALID';
        saveStore(store);
      }
      return { ok: true } as T;
    }

    const pollsMatch = pathname.match(/^\/api\/admin\/polls\/([^/]+)$/);
    if (method === 'GET' && pollsMatch) {
      const evId = decodeURIComponent(pollsMatch[1]);
      return {
        polls: store.polls
          .filter((p) => p.event_id === evId)
          .map((p) => ({
            ...p,
            options_json: JSON.stringify(p.options),
            totalVotes: Object.keys(p.votes).length,
          })),
      } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/leads') {
      return { leads: store.leads } as T;
    }

    if (method === 'GET' && pathname === '/api/admin/analytics/charts') {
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

    if (method === 'POST' && pathname === '/api/admin/demo/seed') {
      const fresh = createSeededStore();
      fresh.adminTokens = store.adminTokens;
      saveStore(fresh);
      return {
        eventsSeeded: fresh.events.length,
        studentsSeeded: fresh.students.length,
        certificatesSeeded: fresh.certificates.length,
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
