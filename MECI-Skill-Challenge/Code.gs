/**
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
