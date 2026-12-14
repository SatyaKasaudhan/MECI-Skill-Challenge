import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  DownloadCloud,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import { apiRequest, safeHttpUrl } from '../utils/api';
import { PublicSettings } from '../types';

interface GoogleSheetsPanelProps {
  adminToken: string;
  settings: PublicSettings | null;
  onSettingsUpdated: () => Promise<void>;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
  onAskConfirm: (config: {
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  }) => void;
}

interface GasPingStatus {
  spreadsheetId: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  counts?: Record<string, number>;
  serverTime?: string;
}

// Single self-contained Copy-Paste Google Apps Script (Code.gs) — no extra files needed
const SINGLE_FILE_APPS_SCRIPT = `/**
 * MECI Skill Challenge — All-in-One Google Sheets Connector (Code.gs)
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Delete existing code, paste this full script, and click Save
 * 3. Click Deploy -> New deployment -> Web app -> Who has access: Anyone -> Deploy
 * 4. Copy the Web App URL and paste it in MECI Admin -> Google Sheets -> Connect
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
};

const PRIMARY_KEYS = {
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

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    try { return SpreadsheetApp.openById(savedId); } catch (e) {}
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
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss') + ' IST';
}

function sanitizeCell_(val) {
  const str = String(val === null || val === undefined ? '' : val).replace(/\\r?\\n/g, ' ').trim();
  return /^[=+\\-@\\t\\r]/.test(str) ? "'" + str : str;
}

function sha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input));
  return digest.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

function ensureSheet_(sheetName) {
  const ss = getSpreadsheet_();
  let sh = ss.getSheetByName(sheetName);
  const headers = SHEET_SCHEMAS[sheetName];
  if (!sh) sh = ss.insertSheet(sheetName);
  if (headers && sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#101014').setFontColor('#FFFFFF');
  }
  return sh;
}

function setupSheet() {
  Object.keys(SHEET_SCHEMAS).forEach(ensureSheet_);
  const setSh = ensureSheet_('Settings');
  if (setSh.getLastRow() < 2) {
    setSh.getRange(2, 1, 6, 2).setValues([
      ['instituteName', 'Marvellous Education Computer Institute (MECI)'],
      ['directorName', 'Satya Kasaudhan'],
      ['location', 'Birdpur, Siddharthnagar, Uttar Pradesh, India'],
      ['phone', '+91-9260933792, +91-8081737022'],
      ['whatsapp', '919260933792'],
      ['websiteUrl', 'https://marvellous-eucation.odoo.com/'],
    ]);
  }
  return { ok: true, spreadsheetUrl: getSpreadsheet_().getUrl() };
}

function getMatrix_(sheetName) {
  const sh = getSpreadsheet_().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() === 0) return [];
  return sh.getDataRange().getDisplayValues();
}

function findAdminPassword_() {
  const rows = getMatrix_('Settings');
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || '').trim();
    const low = key.toLowerCase();
    if (low === 'adminpassword' || low === 'admin_password' || low === 'password') {
      const val = String(rows[i][1] || '').trim();
      if (val) return { key: key, value: val };
    }
  }
  return null;
}

function replaceRows_(sheetName, matrixRows) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = ensureSheet_(sheetName);
    const safeRows = (matrixRows || []).map(function (r) { return (r || []).map(sanitizeCell_); });
    sh.clearContents();
    if (safeRows.length > 0 && safeRows[0].length > 0) {
      const width = safeRows[0].length;
      const normalized = safeRows.map(function (r) {
        const copy = r.slice(0, width);
        while (copy.length < width) copy.push('');
        return copy;
      });
      sh.getRange(1, 1, normalized.length, width).setValues(normalized);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#101014').setFontColor('#FFFFFF');
    }
    return Math.max(0, safeRows.length - 1);
  } finally {
    lock.releaseLock();
  }
}

function upsertRow_(sheetName, keyCol, keyVal, rowValues) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = ensureSheet_(sheetName);
    const sanitized = rowValues.map(sanitizeCell_);
    const headers = SHEET_SCHEMAS[sheetName] || sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const keyIdx = keyCol ? headers.indexOf(keyCol) : 0;
    const target = String(keyVal !== undefined && keyVal !== null && keyVal !== '' ? keyVal : sanitized[keyIdx >= 0 ? keyIdx : 0]);
    if (sh.getLastRow() >= 2 && keyIdx >= 0 && target) {
      const data = sh.getDataRange().getValues();
      for (let r = 1; r < data.length; r++) {
        if (String(data[r][keyIdx]) === target) {
          const width = Math.max(headers.length, sanitized.length);
          const padded = sanitized.slice();
          while (padded.length < width) padded.push('');
          sh.getRange(r + 1, 1, 1, width).setValues([padded]);
          return { ok: true, mode: 'UPDATED' };
        }
      }
    }
    sh.appendRow(sanitized);
    return { ok: true, mode: 'INSERTED' };
  } finally {
    lock.releaseLock();
  }
}

function deleteRow_(sheetName, keyCol, keyVal) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSpreadsheet_().getSheetByName(sheetName);
    if (!sh || sh.getLastRow() < 2) return { ok: true, deleted: 0 };
    const data = sh.getDataRange().getValues();
    const keyIdx = keyCol ? data[0].indexOf(keyCol) : 0;
    if (keyIdx < 0) return { ok: false, error: 'Unknown key column' };
    let deleted = 0;
    for (let r = data.length - 1; r >= 1; r--) {
      if (String(data[r][keyIdx]) === String(keyVal || '')) {
        sh.deleteRow(r + 1);
        deleted++;
      }
    }
    return { ok: true, deleted: deleted };
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'MECI Google Sheets Sync', time: istNow_() }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = payload.action || '';
    const ss = getSpreadsheet_();
    let result = { ok: false, error: 'Unsupported action: ' + action };

    if (action === 'PING') {
      setupSheet();
      const counts = {};
      ['Events','Students','QuizSubmissions','Certificates','AdmissionLeads','Questions'].forEach(function (name) {
        const sh = ss.getSheetByName(name);
        counts[name] = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
      });
      result = {
        ok: true,
        spreadsheetId: ss.getId(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetTitle: ss.getName(),
        counts: counts,
        serverTime: istNow_(),
      };
    } else if (action === 'VERIFY_ADMIN_SHEET_PASSWORD') {
      const cred = findAdminPassword_();
      const candidate = String(payload.password || '');
      result = {
        ok: true,
        hasSheetPassword: Boolean(cred),
        valid: Boolean(cred && candidate && sha256Hex_(candidate) === sha256Hex_(cred.value)),
      };
    } else if (action === 'UPSERT_ROW' || action === 'SYNC_ROW') {
      if (!SHEET_SCHEMAS[payload.sheetName] || !Array.isArray(payload.row)) {
        result = { ok: false, error: 'Invalid sheet or row' };
      } else {
        const kCol = payload.keyColumn || PRIMARY_KEYS[payload.sheetName] || '';
        result = upsertRow_(payload.sheetName, kCol, payload.keyValue, payload.row);
      }
    } else if (action === 'DELETE_ROW') {
      if (!SHEET_SCHEMAS[payload.sheetName]) {
        result = { ok: false, error: 'Invalid sheet name' };
      } else {
        const kCol = payload.keyColumn || PRIMARY_KEYS[payload.sheetName] || '';
        result = deleteRow_(payload.sheetName, kCol, payload.keyValue);
      }
    } else if (action === 'READ_SHEET') {
      result = SHEET_SCHEMAS[payload.sheetName]
        ? { ok: true, sheetName: payload.sheetName, rows: getMatrix_(payload.sheetName) }
        : { ok: false, error: 'Invalid sheet name' };
    } else if (action === 'READ_ALL') {
      const tabs = Array.isArray(payload.sheetNames) && payload.sheetNames.length > 0
        ? payload.sheetNames.filter(function (n) { return Boolean(SHEET_SCHEMAS[n]); })
        : ['Events','Students','QuizSubmissions','Certificates','Questions','AdmissionLeads','LivePolls','Settings'];
      const sheets = {};
      tabs.forEach(function (n) { sheets[n] = getMatrix_(n); });
      result = { ok: true, spreadsheetId: ss.getId(), spreadsheetUrl: ss.getUrl(), sheets: sheets, fetchedAt: istNow_() };
    } else if (action === 'BATCH_SYNC') {
      const sheetsMap = payload.sheets || {};
      const syncedCounts = {};
      const existingPwd = findAdminPassword_();
      Object.keys(sheetsMap).forEach(function (name) {
        if (SHEET_SCHEMAS[name] && Array.isArray(sheetsMap[name])) {
          let rows = sheetsMap[name];
          if (name === 'Settings' && existingPwd) {
            const hasPwd = rows.slice(1).some(function (r) {
              const k = String(r && r[0] || '').trim().toLowerCase();
              return k === 'adminpassword' || k === 'admin_password' || k === 'password';
            });
            if (!hasPwd) rows = rows.concat([[existingPwd.key, existingPwd.value]]);
          }
          syncedCounts[name] = replaceRows_(name, rows);
        }
      });
      if (payload.cleanAll) {
        Object.keys(SHEET_SCHEMAS).forEach(function (name) {
          if (name !== 'Settings' && !Object.prototype.hasOwnProperty.call(sheetsMap, name)) {
            syncedCounts[name] = replaceRows_(name, [SHEET_SCHEMAS[name]]);
          }
        });
      }
      result = { ok: true, spreadsheetId: ss.getId(), spreadsheetUrl: ss.getUrl(), syncedCounts: syncedCounts, syncedAt: istNow_() };
    }

    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  }
}`;

export function GoogleSheetsPanel({
  adminToken,
  settings,
  onSettingsUpdated,
  onFlash,
  onError,
  onAskConfirm,
}: GoogleSheetsPanelProps) {
  const [urlInput, setUrlInput] = useState(settings?.gasWebhookUrl || '');
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState<GasPingStatus | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (settings?.gasWebhookUrl !== undefined && !urlInput) {
      setUrlInput(settings.gasWebhookUrl);
    }
  }, [settings?.gasWebhookUrl, urlInput]);

  const isConnected = Boolean((settings?.gasWebhookUrl || '').trim());
  const autoPullEnabled = settings?.googleSheetsAutoPull !== '0';

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned) {
      onError('Please paste your Google Apps Script Web App URL first.');
      return;
    }
    setBusy('Connecting & verifying your Google Sheet...');
    try {
      const ping = await apiRequest<GasPingStatus>('/api/admin/gas/test', {
        method: 'POST',
        token: adminToken,
        body: { gasWebhookUrl: cleaned },
      });
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: { settings: { gasWebhookUrl: cleaned, googleSheetsAutoPull: '1' } },
      });
      setStatus(ping);
      await onSettingsUpdated();
      onFlash(`Connected to Google Sheet "${ping.spreadsheetTitle || 'MECI Database'}" successfully!`);
    } catch (err) {
      setStatus(null);
      onError(err instanceof Error ? err.message : 'Unable to connect to that URL. Check that Web App access is set to "Anyone".');
    } finally {
      setBusy('');
    }
  };

  const handleDisconnect = async () => {
    setBusy('Disconnecting Google Sheet...');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: { settings: { gasWebhookUrl: '' } },
      });
      setUrlInput('');
      setStatus(null);
      await onSettingsUpdated();
      onFlash('Google Sheet disconnected.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to disconnect.');
    } finally {
      setBusy('');
    }
  };

  const handleCleanAndSync = () => {
    onAskConfirm({
      title: 'Clean Old Google Sheet Data & Sync Updated Data?',
      message:
        'This will wipe all old/demo rows in your Google Sheet and replace them with fresh updated website data (including updated phone numbers). Any AdminPassword row in Settings is kept safe.',
      confirmLabel: 'Clean & Sync Now',
      onConfirm: async () => {
        setBusy('Cleaning old rows & syncing updated data to Google Sheet...');
        try {
          const res = await apiRequest<{
            spreadsheetId: string;
            spreadsheetUrl: string;
            syncedCounts: Record<string, number>;
            syncedAt: string;
          }>('/api/admin/gas/sync-all', {
            method: 'POST',
            token: adminToken,
            body: { cleanAll: true },
          });
          setStatus((prev) => ({
            spreadsheetId: res.spreadsheetId,
            spreadsheetUrl: res.spreadsheetUrl,
            spreadsheetTitle: prev?.spreadsheetTitle || 'MECI Skill Challenge Database',
            counts: res.syncedCounts,
            serverTime: res.syncedAt,
          }));
          onFlash('Google Sheet cleaned and updated with fresh website data!');
        } catch (err) {
          onError(err instanceof Error ? err.message : 'Sync failed.');
        } finally {
          setBusy('');
        }
      },
    });
  };

  const handlePullLive = async () => {
    setBusy('Fetching latest data from Google Sheet...');
    try {
      const res = await apiRequest<{ importedCounts: Record<string, number> }>('/api/admin/gas/pull-all', {
        method: 'POST',
        token: adminToken,
      });
      await onSettingsUpdated();
      const summary = Object.entries(res.importedCounts || {})
        .filter(([, count]) => count > 0)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      onFlash(`Live data pulled from Google Sheet! ${summary || 'Everything is up to date.'}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to pull data from Google Sheet.');
    } finally {
      setBusy('');
    }
  };

  const handleToggleAutoPull = async (enabled: boolean) => {
    setBusy(enabled ? 'Enabling Auto Live Sync...' : 'Pausing Auto Live Sync...');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: { settings: { googleSheetsAutoPull: enabled ? '1' : '0' } },
      });
      await onSettingsUpdated();
      onFlash(enabled ? 'Auto Live Sync enabled.' : 'Auto Live Sync paused.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update setting.');
    } finally {
      setBusy('');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(SINGLE_FILE_APPS_SCRIPT);
      setCopied(true);
      onFlash('Apps Script code copied! Paste it in Extensions → Apps Script.');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      onError('Could not copy automatically. Please select the code and press Ctrl+C.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* 1. SIMPLE PASTE URL & CONNECT */}
      <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Google Sheets Connection</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Paste your Apps Script Web App URL below and click Connect — done.
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-md text-xs font-bold ${
              isConnected
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900'
                : 'bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800'
            }`}
          >
            {isConnected ? 'Connected' : 'Not Connected'}
          </span>
        </div>

        {busy && (
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#DC2626]" />
            <span>{busy}</span>
          </div>
        )}

        <form onSubmit={handleConnect} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            required
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/YOUR_ID/exec"
            className="flex-1 h-11 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-mono"
          />
          <button
            type="submit"
            disabled={Boolean(busy)}
            className="px-5 py-2.5 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[44px] whitespace-nowrap disabled:opacity-50"
          >
            <Link2 className="w-4 h-4" />
            <span>{isConnected ? 'Reconnect URL' : 'Connect Google Sheet'}</span>
          </button>
          {isConnected && (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={handleDisconnect}
              className="px-3.5 py-2.5 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] rounded-lg text-xs font-semibold text-slate-600 dark:text-zinc-300 min-h-[44px] whitespace-nowrap"
            >
              Disconnect
            </button>
          )}
        </form>

        {isConnected && (
          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 space-y-4">
            {status && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60">
                <div className="text-xs">
                  <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Linked Sheet: {status.spreadsheetTitle}
                  </p>
                  {status.counts && (
                    <p className="font-mono text-[11px] text-emerald-900/80 dark:text-emerald-200/80 mt-0.5 tabular-nums">
                      Events: {status.counts.Events ?? 0} · Students: {status.counts.Students ?? 0} · Results: {status.counts.QuizSubmissions ?? 0} · Certificates: {status.counts.Certificates ?? 0}
                    </p>
                  )}
                </div>
                {safeHttpUrl(status.spreadsheetUrl) && (
                  <a
                    href={safeHttpUrl(status.spreadsheetUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 bg-white dark:bg-[#18181E] border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"
                  >
                    <span>Open Google Sheet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={handleCleanAndSync}
                className="px-4 py-2.5 bg-[#101014] dark:bg-white text-white dark:text-[#101014] rounded-lg text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <UploadCloud className="w-4 h-4" /> Clean Old Sheet Data &amp; Push Updated Data
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={handlePullLive}
                className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <DownloadCloud className="w-4 h-4" /> Pull Live Data from Sheet
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPullEnabled}
                onChange={(e) => handleToggleAutoPull(e.target.checked)}
                className="w-4 h-4 accent-[#DC2626]"
              />
              <span>Auto Live Sync (automatically fetches updates from your Google Sheet to the website)</span>
            </label>
          </div>
        )}
      </section>

      {/* 2. ONE-CLICK COPY-PASTE SETUP CODE */}
      <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">Copy-Paste Setup Code (Apps Script)</h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Only 1 file to paste — creates all tabs automatically and syncs everything including AdminPassword.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="px-4 py-2.5 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px] whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Code Copied!' : 'Copy Code'}</span>
          </button>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-700 dark:text-zinc-300">
          <li className="p-3 rounded-lg bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800">
            <strong className="text-[#DC2626]">1.</strong> Open your Google Sheet → click <strong>Extensions → Apps Script</strong>.
          </li>
          <li className="p-3 rounded-lg bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800">
            <strong className="text-[#DC2626]">2.</strong> Delete old code, paste the copied code below into <code>Code.gs</code>, and click <strong>Save</strong>.
          </li>
          <li className="p-3 rounded-lg bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800">
            <strong className="text-[#DC2626]">3.</strong> Click <strong>Deploy → New deployment → Web app</strong> → set <strong>Who has access: Anyone</strong> → <strong>Deploy</strong>.
          </li>
          <li className="p-3 rounded-lg bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800">
            <strong className="text-[#DC2626]">4.</strong> Copy the <strong>Web app URL</strong>, paste it in the box above, and click <strong>Connect Google Sheet</strong>.
          </li>
        </ol>

        <pre className="w-full max-h-80 overflow-auto p-4 rounded-xl bg-[#101014] text-emerald-300 text-[11px] font-mono leading-relaxed border border-zinc-800 select-all">
          {SINGLE_FILE_APPS_SCRIPT}
        </pre>
      </section>
    </div>
  );
}
