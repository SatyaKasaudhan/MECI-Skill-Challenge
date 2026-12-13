import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Code2,
  DownloadCloud,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Link2,
  LogOut,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import {
  createMeciSpreadsheet,
  extractSpreadsheetId,
  getGoogleSheetsAccessToken,
  getSpreadsheetMetadata,
  initGoogleSheetsAuth,
  MECI_SHEET_TABS,
  readAllTabsFromGoogleSheet,
  readTabFromGoogleSheet,
  signInWithGoogleSheets,
  signOutGoogleSheets,
  syncSnapshotToGoogleSheet,
} from '../utils/googleSheets';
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
  secretConfigured: boolean;
  counts: Record<string, number>;
  serverTime: string;
}

const IMPORTABLE_TABS = ['Events', 'Questions', 'Students', 'QuizSubmissions', 'Certificates', 'AdmissionLeads', 'LivePolls', 'Settings'];
const GAS_READABLE_TABS = ['Events', 'Students', 'QuizSubmissions', 'Certificates', 'Questions', 'AdmissionLeads', 'LivePolls', 'Settings'];

export function GoogleSheetsPanel({
  adminToken,
  settings,
  onSettingsUpdated,
  onFlash,
  onError,
  onAskConfirm,
}: GoogleSheetsPanelProps) {
  // Direct Google Sheets OAuth state
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  const [sheetUrlInput, setSheetUrlInput] = useState(settings?.googleSpreadsheetUrl || settings?.googleSpreadsheetId || '');
  const [connectedMeta, setConnectedMeta] = useState<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
    tabNames: string[];
  } | null>(null);
  const [busy, setBusy] = useState('');

  // Live sheet preview state (shared by OAuth Read & GAS Read)
  const [previewSource, setPreviewSource] = useState<'oauth' | 'gas'>('oauth');
  const [previewTab, setPreviewTab] = useState('Students');
  const [previewRows, setPreviewRows] = useState<string[][]>([]);

  // Google Apps Script Backend Webhook state
  const [gasUrlInput, setGasUrlInput] = useState(settings?.gasWebhookUrl || '');
  const [gasSecretInput, setGasSecretInput] = useState('');
  const [gasBusy, setGasBusy] = useState('');
  const [gasStatus, setGasStatus] = useState<GasPingStatus | null>(null);
  const [gasReadTab, setGasReadTab] = useState('Students');

  useEffect(() => {
    if (settings?.googleSpreadsheetUrl && !sheetUrlInput) {
      setSheetUrlInput(settings.googleSpreadsheetUrl);
    }
  }, [settings?.googleSpreadsheetUrl, sheetUrlInput]);

  useEffect(() => {
    if (settings?.gasWebhookUrl !== undefined && !gasUrlInput) {
      setGasUrlInput(settings.gasWebhookUrl);
    }
  }, [settings?.gasWebhookUrl, gasUrlInput]);

  useEffect(() => {
    const unsub = initGoogleSheetsAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, []);

  // Auto-load spreadsheet metadata when authenticated and spreadsheetId is saved
  useEffect(() => {
    const token = getGoogleSheetsAccessToken();
    const savedId = settings?.googleSpreadsheetId;
    if (!needsAuth && token && savedId && !connectedMeta) {
      getSpreadsheetMetadata(token, savedId)
        .then(setConnectedMeta)
        .catch(() => {});
    }
  }, [needsAuth, settings?.googleSpreadsheetId, connectedMeta]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      const res = await signInWithGoogleSheets();
      setGoogleUser(res.user);
      setNeedsAuth(false);
      onFlash(`Signed in to Google Sheets as ${res.user.email || res.user.displayName}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleSheets();
    setGoogleUser(null);
    setNeedsAuth(true);
    setConnectedMeta(null);
    if (previewSource === 'oauth') setPreviewRows([]);
    onFlash('Signed out of Google Sheets.');
  };

  const saveSheetLinkToBackend = async (spreadsheetId: string, spreadsheetUrl: string) => {
    await apiRequest('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      body: {
        settings: {
          googleSpreadsheetId: spreadsheetId,
          googleSpreadsheetUrl: spreadsheetUrl,
        },
      },
    });
    await onSettingsUpdated();
  };

  const handleCreateNewSheet = async () => {
    const token = getGoogleSheetsAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setBusy('Creating new Google Spreadsheet with 12 MECI tabs...');
    try {
      const created = await createMeciSpreadsheet(token, 'MECI Skill Challenge Database');
      const snap = await apiRequest<{ sheets: Record<string, string[][]> }>('/api/admin/sheets/snapshot', {
        token: adminToken,
      });
      await syncSnapshotToGoogleSheet(token, created.spreadsheetId, snap.sheets);
      await saveSheetLinkToBackend(created.spreadsheetId, created.spreadsheetUrl);
      const meta = await getSpreadsheetMetadata(token, created.spreadsheetId);
      setConnectedMeta(meta);
      setSheetUrlInput(created.spreadsheetUrl);
      onFlash(`Created & synced "${meta.title}" in your Google Sheets with all 12 tabs!`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create Google Sheet.');
    } finally {
      setBusy('');
    }
  };

  const handleConnectExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = getGoogleSheetsAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      onError('Please paste a valid Google Sheets URL or Spreadsheet ID.');
      return;
    }
    setBusy('Connecting to Google Spreadsheet...');
    try {
      const meta = await getSpreadsheetMetadata(token, id);
      await saveSheetLinkToBackend(meta.spreadsheetId, meta.spreadsheetUrl);
      setConnectedMeta(meta);
      onFlash(`Connected to "${meta.title}" (${meta.tabNames.length} tabs detected).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not open that Google Spreadsheet. Verify access permissions.');
    } finally {
      setBusy('');
    }
  };

  // Explicit User Confirmation before mutating/overwriting Google Sheet data via OAuth
  const requestSyncPush = () => {
    if (!connectedMeta) return;
    onAskConfirm({
      title: 'Clean Old Google Sheet Data & Sync Updated Data?',
      message: `This will WIPE all old/demo rows across all 12 tabs (${MECI_SHEET_TABS.join(', ')}) inside "${connectedMeta.title}" and replace them with your clean, updated website data (including phone numbers +91-9260933792, +91-8081737022). Any AdminPassword row in the Settings tab will be safely preserved.`,
      confirmLabel: 'Clean Sheet & Sync Updated Data',
      onConfirm: async () => {
        const token = getGoogleSheetsAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        setBusy('Cleaning old rows & syncing all 12 tabs to Google Sheets...');
        try {
          const snap = await apiRequest<{ sheets: Record<string, string[][]> }>('/api/admin/sheets/snapshot', {
            token: adminToken,
          });
          await syncSnapshotToGoogleSheet(token, connectedMeta.spreadsheetId, snap.sheets);
          const refreshed = await getSpreadsheetMetadata(token, connectedMeta.spreadsheetId);
          setConnectedMeta(refreshed);
          onFlash(`Cleaned old data & synced all 12 tabs to "${connectedMeta.title}" successfully!`);
        } catch (err) {
          onError(err instanceof Error ? err.message : 'Google Sheets clean & sync failed.');
        } finally {
          setBusy('');
        }
      },
    });
  };

  const handleLoadLiveTab = async (tabName = previewTab) => {
    const token = getGoogleSheetsAccessToken();
    if (!token || !connectedMeta) return;
    setBusy(`Reading "${tabName}" directly from Google Sheets...`);
    try {
      const rows = await readTabFromGoogleSheet(token, connectedMeta.spreadsheetId, tabName);
      setPreviewSource('oauth');
      setPreviewTab(tabName);
      setPreviewRows(rows);
      onFlash(`Loaded ${Math.max(0, rows.length - 1)} row(s) from Google Sheet tab "${tabName}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Unable to read tab "${tabName}".`);
    } finally {
      setBusy('');
    }
  };

  const requestImportFromSheet = (tabName: string, via: 'oauth' | 'gas') => {
    if (!IMPORTABLE_TABS.includes(tabName)) return;
    onAskConfirm({
      title: `Import "${tabName}" Into MECI App Database?`,
      message: `This will read rows from the "${tabName}" tab in Google Sheets and insert or update matching records in your local MECI database.`,
      confirmLabel: `Import ${tabName}`,
      onConfirm: async () => {
        if (via === 'oauth') {
          const token = getGoogleSheetsAccessToken();
          if (!token || !connectedMeta) {
            setNeedsAuth(true);
            return;
          }
          setBusy(`Importing ${tabName} from Google Sheets...`);
          try {
            const rows = await readTabFromGoogleSheet(token, connectedMeta.spreadsheetId, tabName);
            const res = await apiRequest<{ imported: number }>('/api/admin/sheets/import-rows', {
              method: 'POST',
              token: adminToken,
              body: { sheetName: tabName, rows },
            });
            setPreviewSource('oauth');
            setPreviewTab(tabName);
            setPreviewRows(rows);
            onFlash(`Imported ${res.imported} row(s) from Google Sheets tab "${tabName}".`);
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Import from Google Sheets failed.');
          } finally {
            setBusy('');
          }
        } else {
          setGasBusy(`Pulling & importing ${tabName} via Apps Script...`);
          try {
            const pulled = await apiRequest<{ rows: string[][] }>('/api/admin/gas/pull-sheet', {
              method: 'POST',
              token: adminToken,
              body: { sheetName: tabName },
            });
            const res = await apiRequest<{ imported: number }>('/api/admin/sheets/import-rows', {
              method: 'POST',
              token: adminToken,
              body: { sheetName: tabName, rows: pulled.rows },
            });
            setPreviewSource('gas');
            setPreviewTab(tabName);
            setPreviewRows(pulled.rows);
            onFlash(`Imported ${res.imported} row(s) from Apps Script tab "${tabName}".`);
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Apps Script import failed.');
          } finally {
            setGasBusy('');
          }
        }
      },
    });
  };

  // Google Apps Script Backend handlers
  const handleSaveGasConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setGasBusy('Saving Google Apps Script configuration...');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: {
          settings: {
            gasWebhookUrl: gasUrlInput.trim(),
            ...(gasSecretInput.trim() ? { gasWebhookSecret: gasSecretInput.trim() } : {}),
          },
        },
      });
      setGasSecretInput('');
      await onSettingsUpdated();
      onFlash('Google Apps Script backend URL saved. Auto-CRUD sync is now active.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save Apps Script settings.');
    } finally {
      setGasBusy('');
    }
  };

  const handleTestGasConnection = async () => {
    if (!gasUrlInput.trim()) {
      onError('Paste your deployed Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec) first.');
      return;
    }
    setGasBusy('Pinging Google Apps Script Web App...');
    try {
      const res = await apiRequest<GasPingStatus>('/api/admin/gas/test', {
        method: 'POST',
        token: adminToken,
        body: {
          gasWebhookUrl: gasUrlInput.trim(),
          ...(gasSecretInput.trim() ? { gasWebhookSecret: gasSecretInput.trim() } : {}),
        },
      });
      setGasStatus(res);
      onFlash(`Connected to Apps Script -> "${res.spreadsheetTitle}" (${res.counts?.Students ?? 0} students, ${res.counts?.QuizSubmissions ?? 0} results, ${res.counts?.Certificates ?? 0} certificates).`);
    } catch (err) {
      setGasStatus(null);
      onError(err instanceof Error ? err.message : 'Apps Script connection test failed.');
    } finally {
      setGasBusy('');
    }
  };

  const requestGasBatchSync = () => {
    onAskConfirm({
      title: 'Clean Old Google Sheet Data & Sync Updated Data?',
      message: 'This will WIPE all old/demo rows across every tab in your Google Sheet and replace them with your clean, updated website data (including updated phone numbers +91-9260933792, +91-8081737022). Any AdminPassword row in your Settings tab will be safely preserved.',
      confirmLabel: 'Clean Sheet & Sync Updated Data',
      onConfirm: async () => {
        setGasBusy('Cleaning old Google Sheet data and syncing all 12 tabs...');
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
          setGasStatus((prev) => ({
            spreadsheetId: res.spreadsheetId,
            spreadsheetUrl: res.spreadsheetUrl,
            spreadsheetTitle: prev?.spreadsheetTitle || 'MECI Skill Challenge Database',
            secretConfigured: prev?.secretConfigured ?? settings?.gasWebhookSecretConfigured === '1',
            counts: res.syncedCounts,
            serverTime: res.syncedAt,
          }));
          onFlash(
            `Google Sheet cleaned & updated! ${res.syncedCounts?.Events ?? 0} Events, ${res.syncedCounts?.Students ?? 0} Students, ${res.syncedCounts?.QuizSubmissions ?? 0} Quiz Results, ${res.syncedCounts?.Certificates ?? 0} Certificates synced.`
          );
        } catch (err) {
          onError(err instanceof Error ? err.message : 'Apps Script clean & sync failed.');
        } finally {
          setGasBusy('');
        }
      },
    });
  };

  const handleGasReadTab = async (tabName = gasReadTab) => {
    setGasBusy(`Reading "${tabName}" via Google Apps Script...`);
    try {
      const res = await apiRequest<{ rows: string[][] }>('/api/admin/gas/pull-sheet', {
        method: 'POST',
        token: adminToken,
        body: { sheetName: tabName },
      });
      setPreviewSource('gas');
      setPreviewTab(tabName);
      setPreviewRows(res.rows || []);
      onFlash(`Read ${Math.max(0, (res.rows?.length || 0) - 1)} row(s) from "${tabName}" via Apps Script.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to read "${tabName}" via Apps Script.`);
    } finally {
      setGasBusy('');
    }
  };

  const handleGasPullAllLive = async () => {
    setGasBusy('Fetching all live tabs from Google Sheets into website...');
    try {
      const res = await apiRequest<{
        importedCounts: Record<string, number>;
        spreadsheetId?: string;
        spreadsheetUrl?: string;
        fetchedAt: string;
      }>('/api/admin/gas/pull-all', {
        method: 'POST',
        token: adminToken,
      });
      await onSettingsUpdated();
      const summary = Object.entries(res.importedCounts || {})
        .filter(([, count]) => count > 0)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      onFlash(`Live fetch from Google Sheets complete! ${summary || 'All tabs checked and up to date.'}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to pull all live data from Google Sheets.');
    } finally {
      setGasBusy('');
    }
  };

  const handleToggleAutoPull = async (enabled: boolean) => {
    setGasBusy(enabled ? 'Enabling live auto-sync from Google Sheets...' : 'Pausing live auto-sync...');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: { settings: { googleSheetsAutoPull: enabled ? '1' : '0' } },
      });
      await onSettingsUpdated();
      onFlash(
        enabled
          ? 'Live Auto-Sync enabled: edits in Google Sheets now refresh automatically on the website.'
          : 'Live Auto-Sync paused. You can still pull manually anytime.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update auto-sync setting.');
    } finally {
      setGasBusy('');
    }
  };

  const handleOAuthPullAllLive = async () => {
    const token = getGoogleSheetsAccessToken();
    if (!token || !connectedMeta) {
      setNeedsAuth(true);
      return;
    }
    setBusy('Fetching all live tabs from Google Sheets into website...');
    try {
      const tabsToPull = IMPORTABLE_TABS.filter((t) => connectedMeta.tabNames.includes(t));
      const allData = await readAllTabsFromGoogleSheet(token, connectedMeta.spreadsheetId, tabsToPull);
      const importedSummary: string[] = [];
      for (const tab of tabsToPull) {
        const rows = allData[tab] || [];
        if (rows.length >= 2) {
          const res = await apiRequest<{ imported: number }>('/api/admin/sheets/import-rows', {
            method: 'POST',
            token: adminToken,
            body: { sheetName: tab, rows },
          });
          if (res.imported > 0) importedSummary.push(`${tab}: ${res.imported}`);
        }
      }
      await onSettingsUpdated();
      onFlash(`Live fetch from "${connectedMeta.title}" complete! ${importedSummary.join(', ') || 'No new rows found.'}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to pull all live tabs from Google Sheets.');
    } finally {
      setBusy('');
    }
  };

  const isGasConfigured = Boolean((settings?.gasWebhookUrl || '').trim());
  const autoPullEnabled = settings?.googleSheetsAutoPull !== '0';

  return (
    <div className="space-y-6">
      {/* 1. GOOGLE APPS SCRIPT BACKEND & REAL-TIME CRUD AUTO-SYNC */}
      <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-zinc-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-center shrink-0">
              <Code2 className="w-5 h-5 text-[#DC2626]" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Google Apps Script Backend &amp; Real-Time CRUD Sync</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Automatically synchronizes Create, Update, and Delete actions for Student Registrations, Quiz Results, and Certificate Logs directly to your Google Sheet.
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-md text-xs font-bold ${
              isGasConfigured
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900'
                : 'bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800'
            }`}
          >
            {isGasConfigured ? 'Auto-CRUD Sync Configured' : 'Webhook Not Connected'}
          </span>
        </div>

        {/* Real-Time CRUD Coverage Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800 space-y-1">
            <p className="font-bold text-[#101014] dark:text-white">Students Sheet</p>
            <p className="text-slate-600 dark:text-zinc-400">
              Syncs public registrations, admin add/edit (syncs name to certificates), and cascading deletes.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800 space-y-1">
            <p className="font-bold text-[#101014] dark:text-white">QuizSubmissions Sheet</p>
            <p className="text-slate-600 dark:text-zinc-400">
              Syncs graded quiz results with rank &amp; performance, quiz resets, and submission deletes.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800 space-y-1">
            <p className="font-bold text-[#101014] dark:text-white">Certificates Sheet</p>
            <p className="text-slate-600 dark:text-zinc-400">
              Syncs auto/manual issuance, PDF download logs &amp; counters, edits, revocations, and deletes.
            </p>
          </div>
        </div>

        {gasBusy && (
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#DC2626]" />
            <span>{gasBusy}</span>
          </div>
        )}

        {/* Configure GAS URL + Optional Shared Secret */}
        <form onSubmit={handleSaveGasConfig} className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7">
              <label className="block text-xs font-semibold mb-1">
                Deployed Google Apps Script Web App URL (<code className="font-mono text-[11px]">/exec</code>)
              </label>
              <input
                type="url"
                value={gasUrlInput}
                onChange={(e) => setGasUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-mono"
              />
            </div>
            <div className="lg:col-span-5">
              <label className="flex items-center justify-between text-xs font-semibold mb-1">
                <span className="inline-flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500" /> Shared Sync Secret (Optional)
                </span>
                {settings?.gasWebhookSecretConfigured === '1' && (
                  <span className="text-[11px] font-semibold text-emerald-600 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Configured
                  </span>
                )}
              </label>
              <input
                type="password"
                value={gasSecretInput}
                onChange={(e) => setGasSecretInput(e.target.value)}
                placeholder={
                  settings?.gasWebhookSecretConfigured === '1'
                    ? 'Leave blank to keep existing secret'
                    : 'Matches setSyncSecret(...) in Config.gs'
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={Boolean(gasBusy)}
              className="px-4 py-2.5 bg-[#101014] dark:bg-white text-white dark:text-[#101014] rounded-lg text-xs font-bold disabled:opacity-50"
            >
              Save Apps Script Config
            </button>
            <button
              type="button"
              disabled={Boolean(gasBusy) || !gasUrlInput.trim()}
              onClick={handleTestGasConnection}
              className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Test Connection
            </button>
            <button
              type="button"
              disabled={Boolean(gasBusy) || !isGasConfigured}
              onClick={requestGasBatchSync}
              className="px-4 py-2.5 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <UploadCloud className="w-4 h-4" /> Clean Old Sheet Data &amp; Push Updated Data
            </button>
            <button
              type="button"
              disabled={Boolean(gasBusy) || !isGasConfigured}
              onClick={handleGasPullAllLive}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <DownloadCloud className="w-4 h-4" /> Pull All Live Data Sheet → Website
            </button>
          </div>
          <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
            <strong>Google Sheets Admin Login:</strong> Add a row in your Google Sheet <span className="font-mono font-bold">Settings</span> tab with SettingKey = <span className="font-mono font-bold">AdminPassword</span> and SettingValue = your chosen password (or set it in the Settings tab). Admin login will verify directly from your Google Sheet automatically!
          </div>
          {isGasConfigured && (
            <label className="flex items-center gap-2.5 pt-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPullEnabled}
                onChange={(e) => handleToggleAutoPull(e.target.checked)}
                className="w-4 h-4 accent-[#DC2626]"
              />
              <span>Auto Live Sync from Google Sheet → Website (fetches fresh sheet updates automatically in the background)</span>
            </label>
          )}
        </form>

        {/* GAS Live Status + Read/Import via Apps Script */}
        {isGasConfigured && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800 space-y-3">
            {gasStatus && (
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-zinc-800">
                <div>
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Verified Apps Script Spreadsheet: {gasStatus.spreadsheetTitle}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 mt-1">
                    Students: {gasStatus.counts?.Students ?? 0} · Quiz Results: {gasStatus.counts?.QuizSubmissions ?? 0} · Certificates: {gasStatus.counts?.Certificates ?? 0} · Leads: {gasStatus.counts?.AdmissionLeads ?? 0}
                  </p>
                </div>
                {safeHttpUrl(gasStatus.spreadsheetUrl) && (
                  <a
                    href={safeHttpUrl(gasStatus.spreadsheetUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Open Sheet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400">Read / Pull via Apps Script:</span>
              <select
                value={gasReadTab}
                onChange={(e) => setGasReadTab(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] text-xs font-semibold"
              >
                {GAS_READABLE_TABS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={Boolean(gasBusy)}
                onClick={() => handleGasReadTab(gasReadTab)}
                className="px-3.5 py-2 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] rounded-lg text-xs font-semibold"
              >
                Read Tab
              </button>
              {IMPORTABLE_TABS.includes(gasReadTab) && (
                <button
                  type="button"
                  disabled={Boolean(gasBusy)}
                  onClick={() => requestImportFromSheet(gasReadTab, 'gas')}
                  className="px-3.5 py-2 border border-[#DC2626] text-[#DC2626] rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <DownloadCloud className="w-3.5 h-3.5" /> Pull &amp; Import Into App
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 2. DIRECT GOOGLE SHEETS OAUTH CONNECTION (NO APPS SCRIPT REQUIRED) */}
      <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Direct Google Sheets Connection (OAuth)</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Sign in with Google to create a new 12-tab MECI workbook or sync directly with an existing Google Sheet without deploying Apps Script.
              </p>
            </div>
          </div>

          {needsAuth ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="inline-flex items-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 text-[#1F1F1F] border border-[#747775] rounded-full text-sm font-medium shadow-xs transition-colors min-h-[42px] whitespace-nowrap"
            >
              <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <div className="text-right text-xs">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 justify-end">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Connected to Google
                </p>
                <p className="text-slate-500">{googleUser?.email}</p>
              </div>
              <button
                type="button"
                onClick={handleGoogleSignOut}
                className="px-3 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>

        {busy && (
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#DC2626]" />
            <span>{busy}</span>
          </div>
        )}

        {!needsAuth && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-4">
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={handleCreateNewSheet}
                  className="w-full py-3 px-4 bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Create New MECI Google Sheet</span>
                </button>
              </div>

              <form onSubmit={handleConnectExisting} className="lg:col-span-8 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  placeholder="Or paste an existing Google Sheet URL or Spreadsheet ID..."
                  className="flex-1 h-11 px-3.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={Boolean(busy)}
                  className="px-4 py-2.5 bg-[#101014] dark:bg-white text-white dark:text-[#101014] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[44px] whitespace-nowrap"
                >
                  <Link2 className="w-4 h-4" /> Connect Sheet
                </button>
              </form>
            </div>

            {connectedMeta && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">Linked Spreadsheet</p>
                    <p className="text-sm font-extrabold">{connectedMeta.title}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      ID: {connectedMeta.spreadsheetId} · Tabs: {connectedMeta.tabNames.join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={requestSyncPush}
                      className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <UploadCloud className="w-4 h-4" /> Clean Old Data &amp; Push All 12 Tabs → Sheet
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={handleOAuthPullAllLive}
                      className="px-4 py-2.5 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <DownloadCloud className="w-4 h-4" /> Pull All Live Sheet → Website
                    </button>
                    {safeHttpUrl(connectedMeta.spreadsheetUrl) && (
                      <a
                        href={safeHttpUrl(connectedMeta.spreadsheetUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2.5 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <span>Open in Google Sheets</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center gap-2">
                  <select
                    value={previewTab}
                    onChange={(e) => setPreviewTab(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] text-xs font-semibold"
                  >
                    {connectedMeta.tabNames.map((tName) => (
                      <option key={tName} value={tName}>{tName}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => handleLoadLiveTab(previewTab)}
                    className="px-3.5 py-2 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] rounded-lg text-xs font-semibold"
                  >
                    Read Live Tab
                  </button>
                  {IMPORTABLE_TABS.includes(previewTab) && (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => requestImportFromSheet(previewTab, 'oauth')}
                      className="px-3.5 py-2 border border-[#DC2626] text-[#DC2626] rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <DownloadCloud className="w-3.5 h-3.5" /> Import Tab Into App
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Live Preview Table (from either Apps Script or Direct Google Sheets OAuth) */}
      {previewRows.length > 0 && (
        <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">
              Live Google Sheet Preview: {previewTab}{' '}
              <span className="text-xs font-normal text-slate-500">
                ({Math.max(0, previewRows.length - 1)} rows · via {previewSource === 'gas' ? 'Apps Script' : 'Google Sheets OAuth'})
              </span>
            </h3>
            <button
              type="button"
              onClick={() => setPreviewRows([])}
              className="text-xs font-semibold text-slate-500 hover:text-[#DC2626]"
            >
              Close Preview
            </button>
          </div>
          <div className="overflow-x-auto max-h-72 border border-slate-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#101014]">
            <table className="w-full text-[11px] text-left">
              <thead className="bg-slate-100 dark:bg-zinc-900 sticky top-0">
                <tr>
                  {previewRows[0].map((col, idx) => (
                    <th key={idx} className="px-2.5 py-2 font-bold whitespace-nowrap border-b border-slate-200 dark:border-zinc-800">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {previewRows.slice(1, 51).map((row, rIdx) => (
                  <tr key={rIdx}>
                    {previewRows[0].map((_, cIdx) => (
                      <td key={cIdx} className="px-2.5 py-1.5 whitespace-nowrap max-w-[220px] truncate">
                        {row[cIdx] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
