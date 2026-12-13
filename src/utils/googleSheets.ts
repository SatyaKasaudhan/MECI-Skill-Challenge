import { initializeApp, getApps, FirebaseOptions } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';

// Exact least-privilege scope configured via OAuth setup
export const GOOGLE_SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

const firebaseConfigModules = import.meta.glob<{ default: FirebaseOptions }>(
  '../../firebase-applet-config.json',
  { eager: true }
);
const firebaseConfig: FirebaseOptions | null =
  firebaseConfigModules['../../firebase-applet-config.json']?.default || null;

let authInstance: Auth | null = null;
if (firebaseConfig && firebaseConfig.apiKey) {
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
}

const provider = new GoogleAuthProvider();
GOOGLE_SHEETS_SCOPES.forEach((scope) => provider.addScope(scope));

let isSigningIn = false;
// In-memory token cache ONLY (never persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export function isGoogleSheetsOAuthConfigured(): boolean {
  return authInstance !== null;
}

export function initGoogleSheetsAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  if (!authInstance) {
    cachedAccessToken = null;
    onAuthFailure?.();
    return () => {};
  }
  return onAuthStateChanged(authInstance, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleSheets(): Promise<{ user: User; accessToken: string }> {
  if (!authInstance) {
    throw new Error(
      'Direct Google Sheets sign-in is waiting for Google OAuth confirmation. Confirm the Google Sheets card in chat or use the Google Apps Script Web App connection above.'
    );
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(authInstance, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Sheets access token. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleSheetsAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleSheets(): Promise<void> {
  if (authInstance) {
    await authInstance.signOut();
  }
  cachedAccessToken = null;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return '';
}

export const MECI_SHEET_TABS = [
  'Events',
  'Students',
  'Questions',
  'EventQuestions',
  'QuizSubmissions',
  'StudentAnswers',
  'Certificates',
  'AdmissionLeads',
  'LivePolls',
  'PollResponses',
  'Settings',
  'ActivityLogs',
];

async function sheetsFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Google Sheets API error (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

/** Creates a brand-new Google Spreadsheet with all 12 MECI tabs pre-configured */
export async function createMeciSpreadsheet(accessToken: string, title = 'MECI Skill Challenge Database') {
  const body = {
    properties: { title, timeZone: 'Asia/Kolkata' },
    sheets: MECI_SHEET_TABS.map((name, idx) => ({
      properties: {
        sheetId: idx + 1,
        title: name,
        gridProperties: { frozenRowCount: 1 },
      },
    })),
  };

  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  return created;
}

/** Fetches actual spreadsheet metadata (never hardcodes "Sheet1") */
export async function getSpreadsheetMetadata(accessToken: string, spreadsheetId: string) {
  const meta = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );
  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetUrl: meta.spreadsheetUrl,
    title: meta.properties?.title || 'Google Spreadsheet',
    tabNames: (meta.sheets || []).map((s) => s.properties.title),
  };
}

/** Ensures all 12 MECI tabs exist on an existing spreadsheet */
export async function ensureMeciTabsExist(accessToken: string, spreadsheetId: string): Promise<string[]> {
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const existing = new Set(meta.tabNames);
  const missing = MECI_SHEET_TABS.filter((tab) => !existing.has(tab));

  if (missing.length > 0) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missing.map((title) => ({
            addSheet: {
              properties: { title, gridProperties: { frozenRowCount: 1 } },
            },
          })),
        }),
      }
    );
  }
  return [...meta.tabNames, ...missing];
}

/** Clears ALL old rows across all 12 MECI tabs and batch-writes fresh updated data (preserving any AdminPassword row in Settings) */
export async function syncSnapshotToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetsData: Record<string, string[][]>
) {
  await ensureMeciTabsExist(accessToken, spreadsheetId);

  // Preserve any existing AdminPassword row in the Google Sheet Settings tab
  let preservedAdminPwdRow: [string, string] | null = null;
  try {
    const existingSettings = await readTabFromGoogleSheet(accessToken, spreadsheetId, 'Settings');
    for (let i = 1; i < existingSettings.length; i++) {
      const k = String(existingSettings[i]?.[0] || '').trim();
      const lower = k.toLowerCase();
      if (lower === 'adminpassword' || lower === 'admin_password' || lower === 'password') {
        const v = String(existingSettings[i]?.[1] || '').trim();
        if (v) {
          preservedAdminPwdRow = [k, v];
          break;
        }
      }
    }
  } catch {
    // Settings tab may be empty; continue cleanly
  }

  const tabsToClear = Array.from(new Set([...MECI_SHEET_TABS, ...Object.keys(sheetsData)]));
  // Clear ranges first so ALL old/demo/deleted records are completely removed from Google Sheets
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: tabsToClear.map((t) => `'${t}'!A:Z`),
      }),
    }
  );

  // Batch write updated values
  const tabNames = Object.keys(sheetsData);
  const dataPayload = tabNames.map((tab) => {
    let values = sheetsData[tab];
    if (tab === 'Settings' && preservedAdminPwdRow) {
      const alreadyIncluded = values.slice(1).some((r) => {
        const k = String(r?.[0] || '').trim().toLowerCase();
        return k === 'adminpassword' || k === 'admin_password' || k === 'password';
      });
      if (!alreadyIncluded) {
        values = [...values, preservedAdminPwdRow];
      }
    }
    return {
      range: `'${tab}'!A1`,
      majorDimension: 'ROWS',
      values,
    };
  });

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: dataPayload,
      }),
    }
  );
}

/** Reads live rows from a specific tab in the connected Google Spreadsheet */
export async function readTabFromGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<string[][]> {
  const res = await sheetsFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${tabName}'!A1:Z500`)}`,
    accessToken
  );
  return res.values || [];
}

/** Batch-reads live rows from multiple tabs in one Google Sheets API v4 request */
export async function readAllTabsFromGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  tabNames: string[]
): Promise<Record<string, string[][]>> {
  if (tabNames.length === 0) return {};
  const params = tabNames.map((t) => `ranges=${encodeURIComponent(`'${t}'!A1:Z500`)}`).join('&');
  const res = await sheetsFetch<{
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${params}`,
    accessToken
  );
  const out: Record<string, string[][]> = {};
  const ranges = res.valueRanges || [];
  tabNames.forEach((tab, idx) => {
    out[tab] = ranges[idx]?.values || [];
  });
  return out;
}
