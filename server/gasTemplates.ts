import { QUESTION_BANK_100 } from './questionBankData.ts';
import { sanitizeSpreadsheetCell } from './db.ts';

function csvEscape(v: unknown): string {
  const safe = sanitizeSpreadsheetCell(v);
  if (/[",\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildQuestionBankCsv(): string {
  const header = [
    'QuestionID', 'Category', 'QuestionEnglish', 'QuestionHindi',
    'OptionAEnglish', 'OptionAHindi', 'OptionBEnglish', 'OptionBHindi',
    'OptionCEnglish', 'OptionCHindi', 'OptionDEnglish', 'OptionDHindi',
    'CorrectOption', 'ExplanationEnglish', 'ExplanationHindi', 'Difficulty', 'Marks', 'Status',
  ];
  const lines = [header.join(',')];
  for (const q of QUESTION_BANK_100) {
    lines.push([
      q.questionId, q.category, q.questionEn, q.questionHi,
      q.optionAEn, q.optionAHi, q.optionBEn, q.optionBHi,
      q.optionCEn, q.optionCHi, q.optionDEn, q.optionDHi,
      q.correctOption, q.explanationEn, q.explanationHi, q.difficulty, q.marks, 'ACTIVE',
    ].map(csvEscape).join(','));
  }
  return lines.join('\n');
}

export function getGasProjectFiles(): Record<string, string> {
  return {
    'appsscript.json': JSON.stringify(
      {
        timeZone: 'Asia/Kolkata',
        dependencies: {},
        exceptionLogging: 'STACKDRIVER',
        runtimeVersion: 'V8',
        webapp: {
          executeAs: 'USER_DEPLOYING',
          access: 'ANYONE_ANONYMOUS',
        },
      },
      null,
      2
    ),

    'Config.gs': `/**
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
  const str = String(val === null || val === undefined ? '' : val).replace(/\\r?\\n/g, ' ').trim();
  if (/^[=+\\-@\\t\\r]/.test(str)) {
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
`,

    'Database.gs': `/**
 * Automatic Google Sheets Database Setup & Batch Helpers
 * Run setupDatabase() ONCE from the Apps Script editor after creating your project.
 */
const SHEET_SCHEMAS = {
  Events: ['EventID','EventName','InstitutionName','EventDate','Duration','Instructor','RegistrationStatus','WorkshopStatus','QuizStatus','CertificateStatus','CreatedAt'],
  Students: ['StudentID','EventID','FullName','MobileNumber','Email','Institution','Course','Semester','City','InterestedCourse','KnowledgeLevel','RegistrationTime','PrivacyConsent','MarketingConsent'],
  Questions: ['QuestionID','Category','QuestionEnglish','QuestionHindi','OptionAEnglish','OptionAHindi','OptionBEnglish','OptionBHindi','OptionCEnglish','OptionCHindi','OptionDEnglish','OptionDHindi','CorrectOption','ExplanationEnglish','ExplanationHindi','Difficulty','Marks','Status'],
  EventQuestions: ['EventID','QuestionID','DisplayOrder','TimeLimit','ReleaseStatus'],
  QuizSubmissions: ['SubmissionID','StudentID','EventID','TotalQuestions','Attempted','Correct','Incorrect','Unattempted','ObtainedMarks','TotalMarks','Percentage','StartTime','SubmissionTime','TimeTaken','Rank','Performance'],
  StudentAnswers: ['SubmissionID','StudentID','EventID','QuestionID','SelectedOption','CorrectOption','IsCorrect','MarksAwarded'],
  Certificates: ['CertificateID','StudentID','EventID','StudentName','CertificateType','IssueDate','VerificationToken','PDFFileID','DownloadRequestCount','LastDownloadRequest','CertificateStatus'],
  AdmissionLeads: ['LeadID','StudentID','EventID','StudentName','Mobile','InterestedCourse','DemoClassDate','ConsentStatus','LeadStatus','FollowUpDate','Remarks'],
  LivePolls: ['PollID','EventID','PollQuestion','Options','Status','StartTime','EndTime'],
  PollResponses: ['PollID','StudentID','SelectedOption','ResponseTime'],
  Settings: ['SettingKey','SettingValue'],
  ActivityLogs: ['LogID','EventID','Action','ActorID','Timestamp','Details'],
  _PrivateSessions: ['TokenHash','Role','ActorID','EventID','ExpiresAtMs','CreatedAt'],
  _PrivateQuizAttempts: ['AttemptID','StudentID','EventID','QuestionOrderJSON','SavedAnswersJSON','StartedAtMs','DeadlineAtMs','Status'],
};

function setupDatabase() {
  const ss = getSpreadsheet_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    const headers = SHEET_SCHEMAS[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#101014').setFontColor('#FFFFFF');
    }
  });

  // Events sheet starts clean; create workshops dynamically from the MECI Admin Console or directly in this sheet.

  // Seed default settings with updated institute contact details
  const setSheet = ss.getSheetByName(CONFIG.SHEETS.SETTINGS);
  if (setSheet.getLastRow() < 2) {
    setSheet.getRange(2, 1, 8, 2).setValues([
      ['instituteName', CONFIG.INSTITUTE_NAME],
      ['directorName', CONFIG.DIRECTOR],
      ['location', CONFIG.LOCATION],
      ['phone', '+91-9260933792, +91-8081737022'],
      ['whatsapp', '919260933792'],
      ['websiteUrl', 'https://marvellous-eucation.odoo.com/'],
      ['QuizDurationMinutes', '10'],
      ['TotalQuestions', '15'],
    ]);
  }

  Logger.log('MECI Skill Challenge Database initialized successfully: ' + ss.getUrl());
  return { ok: true, spreadsheetUrl: ss.getUrl() };
}

/**
 * Clean all old/demo rows across every data sheet while preserving your Settings & AdminPassword,
 * and update institute contact numbers to +91-9260933792, +91-8081737022.
 */
function cleanOldDataAndReset() {
  const ss = getSpreadsheet_();
  const dataTabs = [
    'Events', 'Students', 'EventQuestions', 'QuizSubmissions', 'StudentAnswers',
    'Certificates', 'AdmissionLeads', 'LivePolls', 'PollResponses', 'ActivityLogs',
  ];
  dataTabs.forEach(function (name) {
    const headers = SHEET_SCHEMAS[name];
    if (headers) {
      replaceSheetRowsLocked_(name, [headers]);
    }
  });
  upsertRowByKeyLocked_(CONFIG.SHEETS.SETTINGS, 'SettingKey', 'phone', ['phone', '+91-9260933792, +91-8081737022']);
  upsertRowByKeyLocked_(CONFIG.SHEETS.SETTINGS, 'SettingKey', 'whatsapp', ['whatsapp', '919260933792']);
  Logger.log('Old data cleaned and updated phone numbers saved in: ' + ss.getUrl());
  return { ok: true, spreadsheetUrl: ss.getUrl() };
}

function getSheetRowsAsObjects_(sheetName) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'sheet_' + sheetName;
  const cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) {}
  }
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = data[i][j];
    }
    rows.push(obj);
  }
  try {
    const serialized = JSON.stringify(rows);
    if (serialized.length < 95000) {
      cache.put(cacheKey, serialized, CONFIG.CACHE_TTL_SECONDS);
    }
  } catch (e) {}
  return rows;
}

function invalidateCache_(sheetName) {
  CacheService.getScriptCache().remove('sheet_' + sheetName);
}

const SHEET_PRIMARY_KEYS = {
  Events: 'EventID',
  Students: 'StudentID',
  Questions: 'QuestionID',
  QuizSubmissions: 'SubmissionID',
  Certificates: 'CertificateID',
  AdmissionLeads: 'LeadID',
  LivePolls: 'PollID',
  Settings: 'SettingKey',
  ActivityLogs: 'LogID',
};

function ensureSheetInitialized_(sheetName) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(sheetName);
  const headers = SHEET_SCHEMAS[sheetName];
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (headers && sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#101014').setFontColor('#FFFFFF');
  }
  return sheet;
}

function appendRowLocked_(sheetName, rowValues) {
  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const sheet = ensureSheetInitialized_(sheetName);
    const sanitized = rowValues.map(sanitizeCell_);
    sheet.appendRow(sanitized);
    invalidateCache_(sheetName);
  } finally {
    lock.releaseLock();
  }
}

function upsertRowByKeyLocked_(sheetName, keyColName, keyValue, rowValues) {
  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const sheet = ensureSheetInitialized_(sheetName);
    const sanitized = rowValues.map(sanitizeCell_);
    const headers = SHEET_SCHEMAS[sheetName] || sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const keyIdx = keyColName ? headers.indexOf(keyColName) : 0;
    const targetKey = String(keyValue !== undefined && keyValue !== null && keyValue !== '' ? keyValue : sanitized[keyIdx >= 0 ? keyIdx : 0]);

    if (sheet.getLastRow() >= 2 && keyIdx >= 0 && targetKey) {
      const data = sheet.getDataRange().getValues();
      for (let r = 1; r < data.length; r++) {
        if (String(data[r][keyIdx]) === targetKey) {
          const width = Math.max(headers.length, sanitized.length);
          const padded = sanitized.slice();
          while (padded.length < width) padded.push('');
          sheet.getRange(r + 1, 1, 1, width).setValues([padded]);
          invalidateCache_(sheetName);
          return { ok: true, mode: 'UPDATED', rowNumber: r + 1 };
        }
      }
    }
    sheet.appendRow(sanitized);
    invalidateCache_(sheetName);
    return { ok: true, mode: 'INSERTED', rowNumber: sheet.getLastRow() };
  } finally {
    lock.releaseLock();
  }
}

function deleteRowByKeyLocked_(sheetName, keyColName, keyValue) {
  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const sheet = getSpreadsheet_().getSheetByName(sheetName);
    if (!sheet || sheet.getLastRow() < 2) return { ok: true, deleted: 0 };
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const keyIdx = keyColName ? headers.indexOf(keyColName) : 0;
    if (keyIdx < 0) return { ok: false, error: 'Unknown key column: ' + keyColName };
    const targetKey = String(keyValue || '');
    let deleted = 0;
    for (let r = data.length - 1; r >= 1; r--) {
      if (String(data[r][keyIdx]) === targetKey) {
        sheet.deleteRow(r + 1);
        deleted++;
      }
    }
    if (deleted > 0) invalidateCache_(sheetName);
    return { ok: true, deleted: deleted };
  } finally {
    lock.releaseLock();
  }
}

function replaceSheetRowsLocked_(sheetName, matrixRows) {
  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const sheet = ensureSheetInitialized_(sheetName);
    const safeRows = (matrixRows || []).map(function (row) {
      return (row || []).map(sanitizeCell_);
    });
    sheet.clearContents();
    if (safeRows.length > 0 && safeRows[0].length > 0) {
      const width = safeRows[0].length;
      const normalized = safeRows.map(function (row) {
        const copy = row.slice(0, width);
        while (copy.length < width) copy.push('');
        return copy;
      });
      sheet.getRange(1, 1, normalized.length, width).setValues(normalized);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#101014').setFontColor('#FFFFFF');
    }
    invalidateCache_(sheetName);
    return Math.max(0, safeRows.length - 1);
  } finally {
    lock.releaseLock();
  }
}

function getSheetMatrix_(sheetName) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() === 0) return [];
  return sheet.getDataRange().getDisplayValues();
}

function logActivity_(eventId, action, actorId, details) {
  appendRowLocked_(CONFIG.SHEETS.ACTIVITY_LOGS, [
    'LOG-' + Date.now(),
    eventId || '',
    action,
    actorId || 'SYSTEM',
    istNow_(),
    details || '',
  ]);
}
`,

    'Authentication.gs': `/**
 * Server-Validated Admin Authentication & Participant Session Tokens
 * Set ADMIN_EMAILS and ADMIN_PASSPHRASE_HASH in Apps Script -> Project Settings -> Script Properties.
 */
function sha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input));
  return digest.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

function generateSecureToken_() {
  return sha256Hex_(Utilities.getUuid() + '-' + Date.now() + '-' + Math.random());
}

/**
 * Run once from Apps Script editor to configure your Admin Passphrase securely in Script Properties.
 */
function setAdminPassphrase(plainPassphrase) {
  if (!plainPassphrase || plainPassphrase.length < 8) {
    throw new Error('Passphrase must be at least 8 characters.');
  }
  const salt = Utilities.getUuid();
  const hash = sha256Hex_(salt + ':' + plainPassphrase);
  PropertiesService.getScriptProperties().setProperties({
    ADMIN_SALT: salt,
    ADMIN_HASH: hash,
  });
  Logger.log('Admin passphrase configured securely in Script Properties.');
}

function verifyAdminLogin_(passphrase) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('ADMIN_SALT');
  const expected = props.getProperty('ADMIN_HASH');
  if (!salt || !expected) {
    return { ok: false, error: 'Admin passphrase not configured in Script Properties.' };
  }
  const actual = sha256Hex_(salt + ':' + String(passphrase || ''));
  if (actual !== expected) {
    return { ok: false, error: 'Invalid credentials.' };
  }
  const token = generateSecureToken_();
  createSession_(token, 'ADMIN', 'ADMIN', '');
  return { ok: true, token: token };
}

function createSession_(rawToken, role, actorId, eventId) {
  const expiresMs = Date.now() + 12 * 60 * 60 * 1000;
  appendRowLocked_(CONFIG.SHEETS.SESSIONS, [
    sha256Hex_(rawToken),
    role,
    actorId,
    eventId || '',
    expiresMs,
    istNow_(),
  ]);
}

function verifySession_(rawToken, expectedRole) {
  if (!rawToken) return null;
  const targetHash = sha256Hex_(rawToken);
  const rows = getSheetRowsAsObjects_(CONFIG.SHEETS.SESSIONS);
  const now = Date.now();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].TokenHash === targetHash && Number(rows[i].ExpiresAtMs) > now) {
      if (!expectedRole || rows[i].Role === expectedRole) {
        return rows[i];
      }
    }
  }
  return null;
}
`,

    'Code.gs': `/**
 * MECI Skill Challenge — HTTP Web App Router (doGet / doPost)
 * Supports standalone Google Apps Script deployment AND JSON Webhook sync from the React/Express app.
 */
function doGet(e) {
  const page = (e && e.parameter && e.parameter.page) || 'index';
  const token = (e && e.parameter && e.parameter.token) || '';

  if (page === 'verify' || token) {
    const t = HtmlService.createTemplateFromFile('Verify');
    t.token = token;
    return t.evaluate().setTitle('Verify Certificate — MECI Skill Challenge')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  if (page === 'admin') {
    return HtmlService.createTemplateFromFile('Admin').evaluate()
      .setTitle('Admin Dashboard — MECI Skill Challenge')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  if (page === 'presenter') {
    return HtmlService.createTemplateFromFile('Presenter').evaluate()
      .setTitle('Projector Mode — MECI Skill Challenge')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('MECI Skill Challenge — Learn. Participate. Achieve.')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = payload.action || '';
    let result = { ok: false, error: 'Unknown action' };

    switch (action) {
      // Public & Student API actions
      case 'REGISTER_STUDENT':
        result = registerStudentApi_(payload.data || {});
        break;
      case 'SUBMIT_QUIZ':
        result = submitQuizApi_(payload.token, payload.data || {});
        break;
      case 'VERIFY_CERTIFICATE':
        result = verifyCertificateApi_(payload.token);
        break;
      case 'CREATE_LEAD':
        result = createLeadApi_(payload.data || {});
        break;

      // CRUD Synchronization Webhook Actions (Protected by optional SYNC_SECRET)
      case 'PING':
        result = handleSyncPing_(payload);
        break;
      case 'SYNC_ROW':
      case 'UPSERT_ROW':
        result = syncUpsertRow_(payload);
        break;
      case 'DELETE_ROW':
        result = syncDeleteRow_(payload);
        break;
      case 'READ_SHEET':
        result = syncReadSheet_(payload);
        break;
      case 'READ_ALL':
        result = syncReadAllSheets_(payload);
        break;
      case 'BATCH_SYNC':
        result = syncBatchAll_(payload);
        break;
      case 'VERIFY_ADMIN_SHEET_PASSWORD':
        result = verifyAdminSheetPassword_(payload);
        break;

      // Direct Entity CRUD Actions for Students, Quiz Results & Certificates
      case 'UPDATE_STUDENT':
        result = verifySyncOrAdmin_(payload) ? updateStudentApi_(payload.studentId, payload.data || {}) : { ok: false, error: 'Unauthorized' };
        break;
      case 'DELETE_STUDENT':
        result = verifySyncOrAdmin_(payload) ? deleteStudentApi_(payload.studentId) : { ok: false, error: 'Unauthorized' };
        break;
      case 'DELETE_RESULT':
        result = verifySyncOrAdmin_(payload) ? deleteQuizSubmissionApi_(payload.submissionId) : { ok: false, error: 'Unauthorized' };
        break;
      case 'UPDATE_CERTIFICATE':
        result = verifySyncOrAdmin_(payload) ? updateCertificateApi_(payload.certificateId, payload.data || {}) : { ok: false, error: 'Unauthorized' };
        break;
      case 'DELETE_CERTIFICATE':
        result = verifySyncOrAdmin_(payload) ? deleteCertificateApi_(payload.certificateId) : { ok: false, error: 'Unauthorized' };
        break;
      case 'LOG_CERTIFICATE_DOWNLOAD':
        result = verifySyncOrAdmin_(payload) ? logCertificateDownloadApi_(payload.certificateId) : { ok: false, error: 'Unauthorized' };
        break;
      default:
        result = { ok: false, error: 'Unsupported action: ' + action };
    }

    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getAllowedPublicSheets_() {
  return Object.keys(SHEET_SCHEMAS).filter(function (k) { return k.charAt(0) !== '_'; });
}

function verifySyncOrAdmin_(payload) {
  if (payload && payload.adminToken && verifySession_(payload.adminToken, 'ADMIN')) {
    return true;
  }
  const configuredSecret = PropertiesService.getScriptProperties().getProperty('SYNC_SECRET');
  if (!configuredSecret) {
    return true;
  }
  return String(payload && payload.secret || '') === String(configuredSecret);
}

function handleSyncPing_(payload) {
  if (!verifySyncOrAdmin_(payload)) {
    return { ok: false, error: 'Invalid Apps Script sync secret.' };
  }
  const ss = getSpreadsheet_();
  const counts = {};
  ['Events', 'Students', 'QuizSubmissions', 'Certificates', 'AdmissionLeads', 'Questions'].forEach(function (name) {
    const sh = ss.getSheetByName(name);
    counts[name] = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
  });
  return {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    spreadsheetTitle: ss.getName(),
    secretConfigured: Boolean(PropertiesService.getScriptProperties().getProperty('SYNC_SECRET')),
    counts: counts,
    serverTime: istNow_(),
  };
}

/**
 * Receives verified CRUD upsert payloads from the hosted MECI Web App.
 */
function syncUpsertRow_(payload) {
  if (!verifySyncOrAdmin_(payload)) {
    return { ok: false, error: 'Unauthorized sync request.' };
  }
  const allowedSheets = getAllowedPublicSheets_();
  if (allowedSheets.indexOf(payload.sheetName) === -1 || !Array.isArray(payload.row)) {
    return { ok: false, error: 'Invalid sheet or row payload' };
  }
  const keyCol = payload.keyColumn || SHEET_PRIMARY_KEYS[payload.sheetName] || '';
  if (keyCol) {
    return upsertRowByKeyLocked_(payload.sheetName, keyCol, payload.keyValue, payload.row);
  }
  appendRowLocked_(payload.sheetName, payload.row);
  return { ok: true, mode: 'APPENDED' };
}

/**
 * Receives verified CRUD delete payloads from the hosted MECI Web App.
 */
function syncDeleteRow_(payload) {
  if (!verifySyncOrAdmin_(payload)) {
    return { ok: false, error: 'Unauthorized sync request.' };
  }
  const allowedSheets = getAllowedPublicSheets_();
  if (allowedSheets.indexOf(payload.sheetName) === -1) {
    return { ok: false, error: 'Invalid sheet name' };
  }
  const keyCol = payload.keyColumn || SHEET_PRIMARY_KEYS[payload.sheetName] || '';
  if (!keyCol || !payload.keyValue) {
    return { ok: false, error: 'keyColumn and keyValue are required for delete' };
  }
  return deleteRowByKeyLocked_(payload.sheetName, keyCol, payload.keyValue);
}

function syncReadSheet_(payload) {
  if (!verifySyncOrAdmin_(payload)) {
    return { ok: false, error: 'Unauthorized sync request.' };
  }
  const allowedSheets = getAllowedPublicSheets_();
  if (allowedSheets.indexOf(payload.sheetName) === -1) {
    return { ok: false, error: 'Invalid sheet name' };
  }
  return { ok: true, sheetName: payload.sheetName, rows: getSheetMatrix_(payload.sheetName) };
}

function syncReadAllSheets_(payload) {
  if (!verifySyncOrAdmin_(payload)) {
    return { ok: false, error: 'Unauthorized sync request.' };
  }
  const allowedSheets = getAllowedPublicSheets_();
  const requested = Array.isArray(payload.sheetNames) && payload.sheetNames.length > 0
    ? payload.sheetNames.filter(function (n) { return allowedSheets.indexOf(n) !== -1; })
    : ['Events', 'Students', 'QuizSubmissions', 'Certificates', 'Questions', 'AdmissionLeads', 'LivePolls', 'Settings'];
  const sheets = {};
  requested.forEach(function (name) {
    sheets[name] = getSheetMatrix_(name);
  });
  const ss = getSpreadsheet_();
  return {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    sheets: sheets,
    fetchedAt: istNow_(),
  };
}

function findAdminPasswordInSettingsSheet_() {
  const rows = getSheetMatrix_(CONFIG.SHEETS.SETTINGS);
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || '').trim();
    const lower = key.toLowerCase();
    if (lower === 'adminpassword' || lower === 'admin_password' || lower === 'password') {
      const val = String(rows[i][1] || '').trim();
      if (val) return { key: key, value: val };
    }
  }
  return null;
}

function verifyAdminSheetPassword_(payload) {
  if (!verifySyncOrAdmin_(payload)) {
    return { ok: false, error: 'Unauthorized password verification request.' };
  }
  const candidate = String(payload && payload.password || '');
  if (!candidate) {
    return { ok: true, valid: false, hasSheetPassword: Boolean(findAdminPasswordInSettingsSheet_()) };
  }
  const sheetCred = findAdminPasswordInSettingsSheet_();
  if (sheetCred) {
    // Constant-length hash comparison to avoid timing leaks
    const valid = sha256Hex_(candidate) === sha256Hex_(sheetCred.value);
    return { ok: true, valid: valid, hasSheetPassword: true, source: 'SETTINGS_SHEET' };
  }
  // Fallback to Script Properties ADMIN_HASH if configured
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('ADMIN_SALT');
  const expected = props.getProperty('ADMIN_HASH');
  if (salt && expected) {
    const actual = sha256Hex_(salt + ':' + candidate);
    return { ok: true, valid: actual === expected, hasSheetPassword: true, source: 'SCRIPT_PROPERTIES' };
  }
  return { ok: true, valid: false, hasSheetPassword: false };
}

function syncBatchAll_(payload) {
  if (!verifySyncOrAdmin_(payload)) {
    return { ok: false, error: 'Unauthorized sync request.' };
  }
  const sheetsMap = payload.sheets || {};
  const allowedSheets = getAllowedPublicSheets_();
  const syncedCounts = {};

  // Preserve any existing AdminPassword row in Settings so clean-and-sync never wipes login credentials
  const existingAdminCred = findAdminPasswordInSettingsSheet_();

  Object.keys(sheetsMap).forEach(function (name) {
    if (allowedSheets.indexOf(name) !== -1 && Array.isArray(sheetsMap[name])) {
      let rowsToWrite = sheetsMap[name];
      if (name === CONFIG.SHEETS.SETTINGS && existingAdminCred) {
        const hasIncomingPwd = rowsToWrite.slice(1).some(function (r) {
          const k = String(r && r[0] || '').trim().toLowerCase();
          return k === 'adminpassword' || k === 'admin_password' || k === 'password';
        });
        if (!hasIncomingPwd) {
          rowsToWrite = rowsToWrite.concat([[existingAdminCred.key, existingAdminCred.value]]);
        }
      }
      syncedCounts[name] = replaceSheetRowsLocked_(name, rowsToWrite);
    }
  });

  // When cleanAll is requested, ensure any omitted public tabs are also wiped clean (headers only)
  if (payload.cleanAll) {
    allowedSheets.forEach(function (name) {
      if (name !== CONFIG.SHEETS.SETTINGS && !Object.prototype.hasOwnProperty.call(sheetsMap, name) && SHEET_SCHEMAS[name]) {
        syncedCounts[name] = replaceSheetRowsLocked_(name, [SHEET_SCHEMAS[name]]);
      }
    });
  }

  const ss = getSpreadsheet_();
  logActivity_('', 'GAS_BATCH_SYNC', 'WEBHOOK', JSON.stringify(syncedCounts));
  return {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    syncedCounts: syncedCounts,
    syncedAt: istNow_(),
  };
}
`,

    'Registration.gs': `/**
 * Student Registration with Indian Mobile Validation & Duplicate Prevention
 */
function registerStudentApi_(data) {
  const eventsList = getSheetRowsAsObjects_(CONFIG.SHEETS.EVENTS);
  const fallbackEvId = eventsList.length > 0 ? String(eventsList[0].EventID || '') : 'MECI-2026-001';
  const eventId = String(data.eventId || fallbackEvId).trim();
  const fullName = String(data.fullName || '').trim();
  const mobile = String(data.mobile || '').replace(/\\D/g, '');
  if (!fullName || fullName.length < 2) {
    return { ok: false, error: 'Please enter your full name.' };
  }
  if (!/^[6-9]\\d{9}$/.test(mobile)) {
    return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS);
    for (let i = 0; i < existing.length; i++) {
      if (existing[i].EventID === eventId && String(existing[i].MobileNumber) === mobile) {
        return { ok: false, error: 'This mobile number is already registered for this workshop.' };
      }
    }
    const year = new Date().getFullYear();
    const studentId = 'MECI-' + year + '-' + ('00000' + (existing.length + 1)).slice(-5);
    const sheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.STUDENTS);
    sheet.appendRow([
      studentId, eventId, fullName, mobile, data.email || '',
      data.institution || '', data.course || '', data.semester || '',
      data.city || '', data.interestedCourse || 'Not Decided',
      data.knowledgeLevel || 'Beginner', istNow_(),
      data.privacyConsent ? 'YES' : 'NO', data.marketingConsent ? 'YES' : 'NO',
    ].map(sanitizeCell_));
    invalidateCache_(CONFIG.SHEETS.STUDENTS);

    const token = generateSecureToken_();
    createSession_(token, 'STUDENT', studentId, eventId);
    logActivity_(eventId, 'STUDENT_REGISTERED', studentId, fullName);
    return { ok: true, studentId: studentId, token: token };
  } finally {
    lock.releaseLock();
  }
}

function updateStudentApi_(studentId, data) {
  const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).filter(function (s) {
    return String(s.StudentID) === String(studentId);
  })[0];
  if (!existing) return { ok: false, error: 'Student not found.' };
  const fullName = data.fullName !== undefined ? String(data.fullName).trim() : String(existing.FullName);
  const res = upsertRowByKeyLocked_(CONFIG.SHEETS.STUDENTS, 'StudentID', studentId, [
    studentId,
    existing.EventID,
    fullName,
    data.mobileNumber !== undefined ? String(data.mobileNumber).replace(/\\D/g, '') : existing.MobileNumber,
    data.email !== undefined ? data.email : existing.Email,
    data.institution !== undefined ? data.institution : existing.Institution,
    data.course !== undefined ? data.course : existing.Course,
    data.semester !== undefined ? data.semester : existing.Semester,
    data.city !== undefined ? data.city : existing.City,
    data.interestedCourse !== undefined ? data.interestedCourse : existing.InterestedCourse,
    data.knowledgeLevel !== undefined ? data.knowledgeLevel : existing.KnowledgeLevel,
    existing.RegistrationTime,
    existing.PrivacyConsent,
    existing.MarketingConsent,
  ]);
  // Sync updated name onto student's certificates
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES).filter(function (c) {
    return String(c.StudentID) === String(studentId);
  });
  certs.forEach(function (c) {
    upsertRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', c.CertificateID, [
      c.CertificateID, c.StudentID, c.EventID, fullName, c.CertificateType, c.IssueDate,
      c.VerificationToken, c.PDFFileID, c.DownloadRequestCount, c.LastDownloadRequest, c.CertificateStatus,
    ]);
  });
  logActivity_(existing.EventID, 'STUDENT_UPDATED', 'ADMIN', studentId + ' -> ' + fullName);
  return res;
}

function deleteStudentApi_(studentId) {
  const delStudent = deleteRowByKeyLocked_(CONFIG.SHEETS.STUDENTS, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.QUIZ_SUBMISSIONS, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.STUDENT_ANSWERS, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.POLL_RESPONSES, 'StudentID', studentId);
  logActivity_('', 'STUDENT_DELETED', 'ADMIN', studentId);
  return delStudent;
}
`,

    'Events.gs': `/**
 * Event CRUD & Dynamic Workshop Controls
 */
function getPublicEvent(eventId) {
  const events = getSheetRowsAsObjects_(CONFIG.SHEETS.EVENTS);
  const found = events.filter(function (e) { return e.EventID === eventId; })[0] || events[0];
  if (!found) return null;
  const students = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).filter(function (s) {
    return s.EventID === found.EventID;
  });
  found.RegisteredCount = students.length;
  return found;
}

function updateEventStatus(adminToken, eventId, field, value) {
  if (!verifySession_(adminToken, 'ADMIN')) return { ok: false, error: 'Unauthorized' };
  const sheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.EVENTS);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const colIdx = headers.indexOf(field);
  if (colIdx === -1) return { ok: false, error: 'Invalid field' };
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === eventId) {
      sheet.getRange(i + 1, colIdx + 1).setValue(sanitizeCell_(value));
      invalidateCache_(CONFIG.SHEETS.EVENTS);
      logActivity_(eventId, 'EVENT_UPDATED', 'ADMIN', field + '=' + value);
      return { ok: true };
    }
  }
  return { ok: false, error: 'Event not found' };
}
`,

    'Quiz.gs': `/**
 * Server-Authoritative Bilingual Quiz Scoring (Never exposes correct answers before submission)
 */
function getQuizQuestionsForStudent(studentToken) {
  const session = verifySession_(studentToken, 'STUDENT');
  if (!session) return { ok: false, error: 'Invalid session' };
  const allQuestions = getSheetRowsAsObjects_(CONFIG.SHEETS.QUESTIONS)
    .filter(function (q) { return q.Status === 'ACTIVE'; })
    .slice(0, 15)
    .map(function (q) {
      return {
        questionId: q.QuestionID,
        category: q.Category,
        questionEn: q.QuestionEnglish,
        questionHi: q.QuestionHindi,
        options: {
          A: { en: q.OptionAEnglish, hi: q.OptionAHindi },
          B: { en: q.OptionBEnglish, hi: q.OptionBHindi },
          C: { en: q.OptionCEnglish, hi: q.OptionCHindi },
          D: { en: q.OptionDEnglish, hi: q.OptionDHindi },
        },
        marks: Number(q.Marks || 1),
      };
    });
  return { ok: true, questions: allQuestions };
}

function submitQuizApi_(studentToken, data) {
  const session = verifySession_(studentToken, 'STUDENT');
  if (!session) return { ok: false, error: 'Unauthorized session' };

  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const subs = getSheetRowsAsObjects_(CONFIG.SHEETS.QUIZ_SUBMISSIONS);
    const already = subs.some(function (s) {
      return s.StudentID === session.ActorID && s.EventID === session.EventID;
    });
    if (already) return { ok: false, error: 'Quiz already submitted for this event.' };

    const qMap = {};
    getSheetRowsAsObjects_(CONFIG.SHEETS.QUESTIONS).forEach(function (q) {
      qMap[q.QuestionID] = q;
    });

    const answers = data.answers || {};
    const questionIds = Object.keys(qMap).slice(0, 15);
    let attempted = 0, correct = 0, incorrect = 0, obtained = 0, totalMarks = 0;
    const subId = 'SUB-' + Date.now();
    const answerRows = [];

    questionIds.forEach(function (qid) {
      const q = qMap[qid];
      const marks = Number(q.Marks || 1);
      totalMarks += marks;
      const sel = answers[qid] || '';
      const isCorrect = sel && sel === q.CorrectOption;
      if (sel) {
        attempted++;
        if (isCorrect) { correct++; obtained += marks; } else { incorrect++; }
      }
      answerRows.push([subId, session.ActorID, session.EventID, qid, sel, q.CorrectOption, isCorrect ? 'TRUE' : 'FALSE', isCorrect ? marks : 0]);
    });

    const unattempted = questionIds.length - attempted;
    const pct = totalMarks > 0 ? Math.round((obtained / totalMarks) * 10000) / 100 : 0;
    const perf = pct >= 90 ? 'Outstanding' : pct >= 75 ? 'Excellent' : pct >= 60 ? 'Very Good' : pct >= 40 ? 'Good' : 'Keep Learning';

    const subSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.QUIZ_SUBMISSIONS);
    subSheet.appendRow([
      subId, session.ActorID, session.EventID, questionIds.length,
      attempted, correct, incorrect, unattempted, obtained, totalMarks,
      pct, data.startTime || istNow_(), istNow_(), Number(data.timeTaken || 0), '', perf,
    ].map(sanitizeCell_));

    const ansSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.STUDENT_ANSWERS);
    if (answerRows.length > 0) {
      ansSheet.getRange(ansSheet.getLastRow() + 1, 1, answerRows.length, 8).setValues(answerRows);
    }
    invalidateCache_(CONFIG.SHEETS.QUIZ_SUBMISSIONS);

    const cert = issueCertificate_(session.ActorID, session.EventID, 'Certificate of Participation');
    return { ok: true, submissionId: subId, obtained: obtained, totalMarks: totalMarks, percentage: pct, performance: perf, certificate: cert };
  } finally {
    lock.releaseLock();
  }
}
`,

    'Results.gs': `/**
 * Masked Leaderboard Computation (Highest Score -> Lowest Time -> Earliest Submission)
 */
function getPublicLeaderboard(eventId) {
  const subs = getSheetRowsAsObjects_(CONFIG.SHEETS.QUIZ_SUBMISSIONS).filter(function (s) {
    return s.EventID === eventId;
  });
  const students = {};
  getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).forEach(function (st) {
    students[st.StudentID] = st.FullName;
  });

  subs.sort(function (a, b) {
    if (Number(b.ObtainedMarks) !== Number(a.ObtainedMarks)) return Number(b.ObtainedMarks) - Number(a.ObtainedMarks);
    if (Number(a.TimeTaken) !== Number(b.TimeTaken)) return Number(a.TimeTaken) - Number(b.TimeTaken);
    return String(a.SubmissionTime).localeCompare(String(b.SubmissionTime));
  });

  return subs.slice(0, 10).map(function (s, idx) {
    const rawName = String(students[s.StudentID] || 'Participant').trim().split(/\\s+/);
    const masked = rawName.length > 1 ? rawName[0] + ' ' + rawName[rawName.length - 1].charAt(0) + '.' : rawName[0];
    return {
      rank: idx + 1,
      displayName: masked,
      score: Number(s.ObtainedMarks),
      totalMarks: Number(s.TotalMarks),
      percentage: Number(s.Percentage),
      timeTaken: Number(s.TimeTaken),
    };
  });
}

function deleteQuizSubmissionApi_(submissionId) {
  const delSub = deleteRowByKeyLocked_(CONFIG.SHEETS.QUIZ_SUBMISSIONS, 'SubmissionID', submissionId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.STUDENT_ANSWERS, 'SubmissionID', submissionId);
  logActivity_('', 'SUBMISSION_DELETED', 'ADMIN', submissionId);
  return delSub;
}
`,

    'Certificates.gs': `/**
 * Server-Side Certificate Issuance, CRUD Management, Download Logs & Verification
 */
function issueCertificate_(studentId, eventId, certType) {
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES);
  for (let i = 0; i < certs.length; i++) {
    if (certs[i].StudentID === studentId && certs[i].EventID === eventId && certs[i].CertificateType === certType) {
      return certs[i];
    }
  }
  const student = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).filter(function (s) { return s.StudentID === studentId; })[0];
  const certId = 'MECI-' + eventId.split('-')[0] + '-' + new Date().getFullYear() + '-' + ('00000' + (certs.length + 1)).slice(-5);
  const token = generateSecureToken_();
  const issueDate = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  appendRowLocked_(CONFIG.SHEETS.CERTIFICATES, [
    certId, studentId, eventId, student ? student.FullName : 'Participant',
    certType, issueDate, token, '', 0, '', 'VALID',
  ]);
  logActivity_(eventId, 'CERTIFICATE_ISSUED', studentId, certId + ' (' + certType + ')');
  return { CertificateID: certId, VerificationToken: token, CertificateType: certType, IssueDate: issueDate, CertificateStatus: 'VALID' };
}

function updateCertificateApi_(certificateId, data) {
  const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES).filter(function (c) {
    return String(c.CertificateID) === String(certificateId);
  })[0];
  if (!existing) return { ok: false, error: 'Certificate not found.' };
  return upsertRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', certificateId, [
    existing.CertificateID,
    existing.StudentID,
    existing.EventID,
    data.studentName !== undefined ? data.studentName : existing.StudentName,
    data.certificateType !== undefined ? data.certificateType : existing.CertificateType,
    existing.IssueDate,
    existing.VerificationToken,
    existing.PDFFileID,
    existing.DownloadRequestCount,
    existing.LastDownloadRequest,
    data.status === 'REVOKED' ? 'REVOKED' : data.status === 'VALID' ? 'VALID' : existing.CertificateStatus,
  ]);
}

function logCertificateDownloadApi_(certificateId) {
  const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES).filter(function (c) {
    return String(c.CertificateID) === String(certificateId);
  })[0];
  if (!existing) return { ok: false, error: 'Certificate not found.' };
  const nextCount = Number(existing.DownloadRequestCount || 0) + 1;
  const now = istNow_();
  const res = upsertRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', certificateId, [
    existing.CertificateID, existing.StudentID, existing.EventID, existing.StudentName,
    existing.CertificateType, existing.IssueDate, existing.VerificationToken,
    existing.PDFFileID, nextCount, now, existing.CertificateStatus,
  ]);
  logActivity_(existing.EventID, 'CERTIFICATE_DOWNLOAD_REQUESTED', existing.StudentID, certificateId);
  return res;
}

function deleteCertificateApi_(certificateId) {
  logActivity_('', 'CERTIFICATE_DELETED', 'ADMIN', certificateId);
  return deleteRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', certificateId);
}

function verifyCertificateApi_(token) {
  if (!token) return { ok: false, status: 'INVALID' };
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES);
  const cert = certs.filter(function (c) { return c.VerificationToken === token; })[0];
  if (!cert) return { ok: false, status: 'NOT_FOUND' };
  const ev = getPublicEvent(cert.EventID);
  return {
    ok: cert.CertificateStatus === 'VALID',
    status: cert.CertificateStatus,
    certificateId: cert.CertificateID,
    studentName: cert.StudentName,
    certificateType: cert.CertificateType,
    workshopName: ev ? ev.EventName : cert.EventID,
    institutionName: ev ? ev.InstitutionName : '',
    issueDate: cert.IssueDate,
    issuingInstitute: CONFIG.INSTITUTE_NAME,
  };
}
`,

    'Analytics.gs': `/**
 * Admin Analytics Aggregations
 */
function getAdminAnalytics(adminToken) {
  if (!verifySession_(adminToken, 'ADMIN')) return { ok: false, error: 'Unauthorized' };
  const events = getSheetRowsAsObjects_(CONFIG.SHEETS.EVENTS);
  const students = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS);
  const subs = getSheetRowsAsObjects_(CONFIG.SHEETS.QUIZ_SUBMISSIONS);
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES);
  const leads = getSheetRowsAsObjects_(CONFIG.SHEETS.ADMISSION_LEADS);

  let totalScore = 0, highest = 0;
  subs.forEach(function (s) {
    const p = Number(s.Percentage || 0);
    totalScore += p;
    if (p > highest) highest = p;
  });

  return {
    ok: true,
    totalEvents: events.length,
    totalStudents: students.length,
    quizSubmissions: subs.length,
    certificatesIssued: certs.length,
    averageScore: subs.length ? Math.round((totalScore / subs.length) * 10) / 10 : 0,
    highestScore: highest,
    admissionLeads: leads.length,
  };
}
`,

    'Leads.gs': `/**
 * Optional Consent-Based Admission Enquiries & Free Demo Class Bookings
 */
function createLeadApi_(data) {
  const name = String(data.studentName || '').trim();
  const mobile = String(data.mobile || '').replace(/\\D/g, '');
  if (!name || !/^[6-9]\\d{9}$/.test(mobile)) {
    return { ok: false, error: 'Please provide a valid name and 10-digit Indian mobile number.' };
  }
  const leadId = 'LEAD-' + Date.now();
  appendRowLocked_(CONFIG.SHEETS.ADMISSION_LEADS, [
    leadId, data.studentId || '', data.eventId || '', name, mobile,
    data.interestedCourse || 'ADCA', data.demoClassDate || '',
    'EXPLICIT_ENQUIRY', 'NEW', '', data.remarks || '',
  ]);
  logActivity_(data.eventId || '', 'ADMISSION_LEAD_CREATED', leadId, name);
  return { ok: true, leadId: leadId };
}
`,

    'Index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MECI Skill Challenge — Marvellous Education Computer Institute</title>
  <?!= include('Styles'); ?>
</head>
<body>
  <main class="container">
    <header class="card">
      <h1>MECI Skill Challenge</h1>
      <p>Marvellous Education Computer Institute (MECI) · Birdpur, Siddharthnagar, UP</p>
      <p><strong>Learn. Participate. Achieve.</strong></p>
    </header>
    <section class="card" id="app-root">
      <p>Loading workshop details...</p>
    </section>
  </main>
  <?!= include('Scripts'); ?>
</body>
</html>
`,

    'Admin.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Admin Dashboard — MECI Skill Challenge</title>
  <?!= include('Styles'); ?>
</head>
<body>
  <main class="container">
    <section class="card">
      <h1>MECI Admin Console (Google Apps Script)</h1>
      <p>Sign in with the passphrase configured via <code>setAdminPassphrase()</code> in Script Properties.</p>
      <input type="password" id="pass" placeholder="Admin Passphrase" />
      <button onclick="loginAdmin()">Sign In</button>
      <div id="admin-out"></div>
    </section>
  </main>
  <script>
    function loginAdmin() {
      const p = document.getElementById('pass').value;
      google.script.run.withSuccessHandler(function(res) {
        document.getElementById('admin-out').innerText = res.ok ? 'Authenticated!' : res.error;
      }).verifyAdminLogin_(p);
    }
  </script>
</body>
</html>
`,

    'Presenter.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Projector Presentation — MECI Skill Challenge</title>
  <?!= include('Styles'); ?>
</head>
<body class="dark">
  <main class="presenter">
    <h1>MECI Skill Challenge — Live Workshop</h1>
    <p>Scan the QR code on screen to participate.</p>
    <div id="leaderboard"></div>
  </main>
  <script>
    google.script.run.withSuccessHandler(function(ev) {
      if (!ev) return;
      google.script.run.withSuccessHandler(function(rows) {
        document.getElementById('leaderboard').innerText = JSON.stringify(rows, null, 2);
      }).getPublicLeaderboard(ev.EventID);
    }).getPublicEvent('');
  </script>
</body>
</html>
`,

    'Verify.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Certificate Verification — MECI</title>
  <?!= include('Styles'); ?>
</head>
<body>
  <main class="container">
    <section class="card">
      <h1>Certificate Verification</h1>
      <p>Marvellous Education Computer Institute (MECI)</p>
      <div id="verify-result">Checking certificate token...</div>
    </section>
  </main>
  <script>
    const token = "<?= token ?>";
    google.script.run.withSuccessHandler(function(res) {
      const el = document.getElementById('verify-result');
      if (res && res.ok) {
        el.innerText = 'VALID CERTIFICATE: ' + res.certificateId + ' — ' + res.studentName + ' (' + res.workshopName + ')';
      } else {
        el.innerText = 'Certificate Status: ' + (res ? res.status : 'NOT_FOUND');
      }
    }).verifyCertificateApi_(token);
  </script>
</body>
</html>
`,

    'Styles.html': `<style>
  body { font-family: system-ui, sans-serif; background: #F8FAFC; color: #101014; margin: 0; padding: 24px; }
  body.dark { background: #101014; color: #FFFFFF; }
  .container { max-width: 820px; margin: 0 auto; }
  .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 24px; margin-bottom: 16px; }
  button { background: #DC2626; color: #FFFFFF; border: 0; border-radius: 8px; padding: 12px 20px; font-weight: 600; cursor: pointer; }
  input { padding: 10px 12px; border: 1px solid #CBD5E1; border-radius: 8px; width: 100%; max-width: 320px; }
</style>
`,

    'Scripts.html': `<script>
  google.script.run.withSuccessHandler(function(ev) {
    const el = document.getElementById('app-root');
    if (!ev) { el.innerText = 'No active workshop found. Run setupDatabase() in Apps Script.'; return; }
    el.innerText = ev.EventName + ' @ ' + ev.InstitutionName + ' (' + ev.RegisteredCount + ' registered)';
  }).getPublicEvent('');
</script>
`,

    'CertificateTemplate.html': `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8" /></head>
<body style="font-family: Georgia, serif; text-align: center; border: 8px double #D4AF37; padding: 48px; background: #FFFDF8;">
  <h2 style="color:#DC2626; letter-spacing:2px; margin:0;">MARVELLOUS EDUCATION COMPUTER INSTITUTE</h2>
  <h1 style="color:#101014; margin:16px 0;">CERTIFICATE OF PARTICIPATION</h1>
  <p>This certificate is proudly presented to</p>
  <h2 style="color:#DC2626; font-size:34px; margin:12px 0;">{{STUDENT_NAME}}</h2>
  <p>for successfully participating in the educational workshop on <strong>{{WORKSHOP_TITLE}}</strong></p>
  <p>conducted by Marvellous Education Computer Institute at <strong>{{INSTITUTION_NAME}}</strong> on <strong>{{DATE}}</strong>.</p>
  <p>Certificate ID: {{CERTIFICATE_ID}}</p>
  <p style="margin-top:40px;"><strong>Satya Kasaudhan</strong><br/>Director, Marvellous Education Computer Institute<br/>Birdpur, Siddharthnagar, Uttar Pradesh</p>
</body>
</html>
`,

    'QuestionBank.csv': buildQuestionBankCsv(),

    'README.md': `# MECI Skill Challenge

**Marvellous Education Computer Institute (MECI)**  
*Learn. Participate. Achieve.*  
Birdpur, Siddharthnagar, Uttar Pradesh, India

## Architecture Overview

1. **Hosted Full-Stack Web App (Recommended for 100–500 Participants)**:
   - Express + SQLite backend with server-authoritative timers, scrypt admin authentication, secure random participant session tokens, PDF landscape A4 certificate generation, and optional real-time mirror webhook to Google Sheets.
2. **Google Apps Script + Google Sheets Bundle (Zero-Cost)**:
   - Complete \`.gs\` backend files, 12+ auto-created worksheets, \`LockService\` concurrency control, \`CacheService\` read caching, formula-injection sanitization, and 100 bilingual questions in \`QuestionBank.csv\`.

## Concurrency & Scaling Notice (Google Apps Script vs Managed Backend)

- Google Apps Script Web Apps enforce a platform limit of **~30 simultaneous executions per Google account** and Google Sheets write locks serialize concurrent edits.
- For workshops of **30–120 students** arriving staggered over 2–5 minutes, Apps Script with \`CacheService\` + \`LockService\` and client-side exponential backoff works reliably at zero cost.
- For **200–500 simultaneous students** scanning a projector QR at the exact same second, run the included **Node.js / Express + SQLite (or Cloud SQL / PostgreSQL)** full-stack app and configure the **Google Apps Script Webhook URL** in Admin Settings so rows mirror asynchronously into your private Google Sheet without blocking students.

## Odoo Website Integration (\`/skill-challenge\` & \`/verify-certificate\`)

### Option 1 — Direct External Link (Recommended for Mobile Reliability)
1. In Odoo Website Builder, create a new page at \`/skill-challenge\` (and \`/verify-certificate\`).
2. Add a branded banner with your MECI logo and a prominent button linking directly to your deployed MECI Skill Challenge URL (or set up an Odoo Website Redirect \`302\` from \`/skill-challenge\` -> \`https://your-deployed-app-url\`).
3. This avoids mobile iOS/Android third-party cookie restrictions and guarantees instant PDF certificate downloads.

### Option 2 — Embedded iframe (Where Supported)
\`\`\`html
<iframe
  src="https://your-deployed-app-url"
  style="width: 100%; min-height: 92vh; border: 0;"
  allow="fullscreen"
  title="MECI Skill Challenge"
></iframe>
\`\`\`
*Note: Google Apps Script \`script.google.com\` blocks some cross-origin embeds; for seamless embedding inside Odoo, host the React+Express app on Cloud Run / Render / Railway and sync data to Google Sheets via Webhook.*

## Backup & Recovery
- Export a complete JSON database backup anytime from **Admin Dashboard -> Reports -> Download Full JSON Backup**.
- In Google Sheets, use **File -> Version History** and schedule a weekly Drive copy of your spreadsheet.
`,

    'DeploymentGuide.md': `# MECI Skill Challenge — चरण-दर-चरण डिप्लॉयमेंट गाइड (हिंदी में)

**संस्थान:** मार्वलस एजुकेशन कंप्यूटर इंस्टीट्यूट (MECI), बर्डपुर, सिद्धार्थनगर, उत्तर प्रदेश  
**निदेशक:** सत्य कसौधन

---

## भाग 1: Google Sheets और Google Apps Script सेटअप (जीरो-कॉस्ट)

1. अपने Google अकाउंट से [sheets.google.com](https://sheets.google.com) खोलें और एक नई स्प्रेडशीट बनाएं जिसका नाम **MECI Skill Challenge Database** रखें। (इस शीट को **Private / Restricted** ही रखें।)
2. मेनू में **Extensions -> Apps Script** पर क्लिक करें।
3. इस फोल्डर की सभी \`.gs\` फाइलें (\`Config.gs\`, \`Database.gs\`, \`Authentication.gs\`, \`Code.gs\`, \`Registration.gs\`, \`Events.gs\`, \`Quiz.gs\`, \`Results.gs\`, \`Certificates.gs\`, \`Analytics.gs\`, \`Leads.gs\`) और \`.html\` फाइलें Apps Script एडिटर में जोड़ें।
4. Project Settings में **"Show appsscript.json manifest file in editor"** चालू करें और \`appsscript.json\` का कोड पेस्ट करें।
5. एडिटर में ऊपर फंक्शन चुनें: \`setupDatabase\` और **Run** पर क्लिक करें। पहली बार Google अनुमति (Authorization) मांगेगा — **Review Permissions -> Allow** करें।
   - यह स्वतः सभी 12 वर्कशीट्स (\`Events\`, \`Students\`, \`Questions\`, आदि) और नमूना वर्कशॉप (\`MECI-2026-001\`) बना देगा।
6. \`QuestionBank.csv\` को **Questions** शीट में **File -> Import -> Upload -> Replace data at selected cell (A1)** द्वारा इम्पोर्ट करें। इससे सभी 100 द्विभाषी प्रश्न लोड हो जाएंगे।
7. एडमिन पासवर्ड सेट करने के लिए \`Authentication.gs\` में \`setAdminPassphrase('अपना_मजबूत_पासवर्ड')\` एक बार चलाएं।
8. ऊपर दाईं ओर **Deploy -> New deployment -> Web app** चुनें:
   - **Execute as:** Me (आपका Google अकाउंट)
   - **Who has access:** Anyone (ताकि छात्र बिना Google लॉगिन के QR स्कैन कर सकें)
   - **Deploy** पर क्लिक करें और प्राप्त **Web App URL** को कॉपी करें।

---

## भाग 2: लाइव MECI वेब ऐप को Google Sheets से जोड़ना (सर्वश्रेष्ठ प्रदर्शन)

1. इस MECI Skill Challenge ऐप के **Admin Dashboard -> Settings** में जाएं।
2. **Google Apps Script Webhook URL** बॉक्स में ऊपर कॉपी किया गया \`https://script.google.com/macros/s/.../exec\` लिंक पेस्ट करके **Save Settings** करें।
3. अब हर नया छात्र पंजीकरण, क्विज स्कोर, सर्टिफिकेट रिकॉर्ड और एडमिशन लीड स्वतः आपकी Google Sheet में भी सुरक्षित होता रहेगा।

---

## भाग 3: अपनी Odoo वेबसाइट पर जोड़ना

- **आधिकारिक वेबसाइट:** \`https://marvellous-eucation.odoo.com/\`
- **सुझाया गया लिंक:** \`https://marvellous-eucation.odoo.com/skill-challenge\`
- **सर्टिफिकेट सत्यापन लिंक:** \`https://marvellous-eucation.odoo.com/verify-certificate\`
- Odoo Website -> Configuration -> Redirects में \`/skill-challenge\` से अपने डिप्लॉय किए गए ऐप के URL पर रीडायरेक्ट लगाएं। मोबाइल छात्रों के लिए यह सबसे तेज और भरोसेमंद तरीका है।

---

## भाग 4: भविष्य के नए कॉलेज / स्कूल वर्कशॉप के लिए उपयोग

1. **Admin Dashboard -> Manage Events** में जाएं।
2. **Create Event** या किसी पुराने इवेंट पर **Duplicate** क्लिक करें (जैसे \`COLLEGE-2026-002\` या \`SCHOOL-2026-003\`)।
3. संस्थान का नाम, तारीख और यदि स्कूल के छोटे छात्र हों तो **Minor / Guardian Consent** विकल्प चालू करें।
4. इवेंट का **QR Code PNG** डाउनलोड करें या सीधे **Projector Mode** खोलें!
`,

    'TestingChecklist.md': `# MECI Skill Challenge — Pre-Workshop Verification Checklist

Run through each test case before arriving at the university/college auditorium:

- [ ] **New Registration**: Open event URL, enter English/Hindi name, valid 10-digit Indian mobile (6–9 prefix), confirm name, submit -> Participant ID \`MECI-YYYY-00001\` generated.
- [ ] **Duplicate Registration**: Re-submit the same mobile number on the same event -> Blocked cleanly with clear message and Resume option.
- [ ] **Invalid Mobile Number**: Enter \`1234567890\` or 9 digits -> Rejected both client-side and server-side.
- [ ] **Quiz Locked State**: Before instructor activates quiz, dashboard displays lock notice and polls gently with backoff.
- [ ] **Quiz Activated**: Admin switches Quiz Status to \`ACTIVE\` -> Participant dashboard unlocks automatically.
- [ ] **Network Interruption Recovery**: Toggle offline mode mid-quiz, select answers -> Saved locally and synced automatically upon reconnection.
- [ ] **Quiz Timeout**: When server deadline expires, quiz auto-submits and scores server-side.
- [ ] **Duplicate Submission Prevention**: Second submit call returns existing result cleanly without double-counting.
- [ ] **Score Calculation**: Verify server-side marks, percentage, negative marking (when enabled), and performance category.
- [ ] **Certificate Generation (English, Hindi & Long Names)**: Download A4 Landscape PDF with Hindi Devanagari name and a 38-character name -> Font scales cleanly inside borders.
- [ ] **QR Verification & Revocation**: Scan certificate QR -> Opens \`/verify?token=...\` showing VALID. Revoke in Admin -> Refresh verification page -> Shows REVOKED.
- [ ] **Unauthorized Admin Access**: Request \`/api/admin/overview\` without Bearer token -> Returns HTTP 401.
- [ ] **Multiple Workshop Events**: Duplicate event -> Separate registration link, QR code, leaderboard, and student roster.
- [ ] **Admission Enquiry**: Book Free Demo Class after certificate download -> Appears immediately in Admin -> Admission Leads.
`,
  };
}
