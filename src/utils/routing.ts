/**
 * Dual-mode routing and asset-path helpers so the app runs seamlessly both on:
 *  1) Full-stack Node.js/Express servers (History API: /leaderboard, /event/..., /verify)
 *  2) Static GitHub Pages hosting (Hash routing: #/leaderboard, #/event/..., #/verify
 *     + relative base paths so subpaths like /repo-name/ never break images or reloads).
 */

export const IS_STATIC_GH_PAGES = import.meta.env.VITE_STATIC_MODE === 'true';

/** Resolve a public/ or src/assets/ relative path against Vite's configured base URL. */
export function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || '/';
  if (base === './' || base === '.') {
    return `./${clean}`;
  }
  return base.endsWith('/') ? `${base}${clean}` : `${base}/${clean}`;
}

/** Normalize an internal app route path so it always starts with "/". */
function normalizeRoute(path: string): string {
  if (!path) return '/';
  return path.startsWith('/') ? path : `/${path}`;
}

/** Read current SPA route path (supports both History API and GitHub Pages Hash Routing). */
export function getCurrentRoutePath(): string {
  if (typeof window === 'undefined') return '/';
  if (IS_STATIC_GH_PAGES) {
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) return normalizeRoute(hash);
    return '/';
  }
  return window.location.pathname + window.location.search;
}

/** Navigate to an internal SPA route cleanly in both full-stack and GitHub Pages modes. */
export function navigateToRoute(path: string): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizeRoute(path);
  if (IS_STATIC_GH_PAGES) {
    window.location.hash = `#${normalized}`;
  } else {
    window.history.pushState({}, '', normalized);
  }
}

/** Validate that a Google Apps Script Web App URL uses strict HTTPS Google domains. */
export function isValidGasUrl(rawUrl?: string | null): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'script.google.com' || u.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

/**
 * Extract compact query parameter (?s=<deploymentId> or ?gas=<url>) so QR codes
 * scanned on any mobile device auto-connect to the organizer's live Google Sheet.
 */
function buildGasQueryParam(gasWebhookUrl?: string | null): string {
  const url = String(gasWebhookUrl || '').trim();
  if (!isValidGasUrl(url)) return '';
  const match = url.match(/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec\/?$/);
  if (match) {
    return `s=${encodeURIComponent(match[1])}`;
  }
  return `gas=${encodeURIComponent(url)}`;
}

/** Extract and reconstruct a Google Apps Script Web App URL from current route or window query params. */
export function extractGasUrlFromLocation(routePath = ''): string {
  if (typeof window === 'undefined') return '';
  const sources: URLSearchParams[] = [];
  if (routePath) {
    try {
      sources.push(new URL(routePath, window.location.origin).searchParams);
    } catch {
      // ignore malformed routePath
    }
  }
  sources.push(new URLSearchParams(window.location.search));
  if (window.location.hash.includes('?')) {
    const hashQuery = window.location.hash.slice(window.location.hash.indexOf('?'));
    sources.push(new URLSearchParams(hashQuery));
  }

  for (const params of sources) {
    const scriptId = (params.get('s') || '').trim();
    if (scriptId && /^[A-Za-z0-9_-]{15,200}$/.test(scriptId)) {
      return `https://script.google.com/macros/s/${scriptId}/exec`;
    }
    const rawGas = (params.get('gas') || '').trim();
    if (rawGas && isValidGasUrl(rawGas)) {
      return rawGas;
    }
  }
  return '';
}

/** Build a shareable full URL (for QR codes, copy-link buttons, and verification links). */
export function buildPublicAppUrl(path: string, gasWebhookUrl?: string | null): string {
  if (typeof window === 'undefined') return path;
  const normalized = normalizeRoute(path);
  const gasParam = IS_STATIC_GH_PAGES ? buildGasQueryParam(gasWebhookUrl) : '';
  const withGas = gasParam
    ? `${normalized}${normalized.includes('?') ? '&' : '?'}${gasParam}`
    : normalized;

  if (IS_STATIC_GH_PAGES) {
    const basePathname = window.location.pathname.endsWith('/')
      ? window.location.pathname
      : `${window.location.pathname}/`;
    return `${window.location.origin}${basePathname}#${withGas}`;
  }
  return `${window.location.origin}${withGas}`;
}

/** Build an <a href="..."> value for internal links. */
export function buildAppHref(path: string): string {
  const normalized = normalizeRoute(path);
  return IS_STATIC_GH_PAGES ? `#${normalized}` : normalized;
}
