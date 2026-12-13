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

/** Build a shareable full URL (for QR codes, copy-link buttons, and verification links). */
export function buildPublicAppUrl(path: string): string {
  if (typeof window === 'undefined') return path;
  const normalized = normalizeRoute(path);
  if (IS_STATIC_GH_PAGES) {
    const basePathname = window.location.pathname.endsWith('/')
      ? window.location.pathname
      : `${window.location.pathname}/`;
    return `${window.location.origin}${basePathname}#${normalized}`;
  }
  return `${window.location.origin}${normalized}`;
}

/** Build an <a href="..."> value for internal links. */
export function buildAppHref(path: string): string {
  const normalized = normalizeRoute(path);
  return IS_STATIC_GH_PAGES ? `#${normalized}` : normalized;
}
