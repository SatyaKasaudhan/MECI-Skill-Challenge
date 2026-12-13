/**
 * MECI Skill Challenge — Global Configuration
 * Marvellous Education Computer Institute (MECI), Birdpur, Siddharthnagar, UP
 */
const CONFIG = {
  APP_NAME: 'MECI Skill Challenge',
  INSTITUTE_NAME: 'Marvellous Education Computer Institute (MECI)',
  TAGLINE: 'Learn. Participate. Achieve.',
  LOCATION: 'Birdpur, Siddharthnagar, Uttar Pradesh, India',
  DIRECTOR: 'Satya Kasaudhan',
  TIMEZONE: 'Asia/Kolkata',
  CACHE_TTL_SECONDS: 60,
  LOCK_TIMEOUT_MS: 20000,
  SHEETS: {
    EVENTS: 'Events',
    STUDENTS: 'Students',
    QUESTIONS: 'Questions',
    EVENT_QUESTIONS: 'EventQuestions',
    QUIZ_SUBMISSIONS: 'QuizSubmissions',
    STUDENT_ANSWERS: 'StudentAnswers',
    CERTIFICATES: 'Certificates',
    ADMISSION_LEADS: 'AdmissionLeads',
    LIVE_POLLS: 'LivePolls',
    POLL_RESPONSES: 'PollResponses',
    SETTINGS: 'Settings',
    ACTIVITY_LOGS: 'ActivityLogs',
    SESSIONS: '_PrivateSessions',
    ATTEMPTS: '_PrivateQuizAttempts',
  },
};

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    return SpreadsheetApp.openById(ssId);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  const created = SpreadsheetApp.create('MECI Skill Challenge Database');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function istNow_() {
  return Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss') + ' IST';
}

function sanitizeCell_(val) {
  const str = String(val === null || val === undefined ? '' : val).replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

/**
 * Optional: Run once from the Apps Script editor to set a shared webhook secret.
 * Paste the exact same secret into MECI Admin -> Google Sheets & Reports -> Apps Script Sync Secret.
 */
function setSyncSecret(secret) {
  if (!secret || String(secret).trim().length < 8) {
    throw new Error('Sync secret must be at least 8 characters.');
  }
  PropertiesService.getScriptProperties().setProperty('SYNC_SECRET', String(secret).trim());
  Logger.log('MECI SYNC_SECRET saved securely in Script Properties.');
}
