/**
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
