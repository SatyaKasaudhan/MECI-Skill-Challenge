import { IS_STATIC_GH_PAGES } from './routing';
import { exportStaticDownload, handleStaticApiRequest } from './staticApiEngine';

const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
    retries?: number;
  } = {}
): Promise<T> {
  const { method = 'GET', body, token, retries = method === 'GET' ? 2 : 1 } = options;

  // In GitHub Pages static mode (when no external backend URL is provided), serve via in-browser engine
  if (IS_STATIC_GH_PAGES && !API_BASE_URL && url.startsWith('/api/')) {
    try {
      return await handleStaticApiRequest<T>(url, { method, body, token });
    } catch (err) {
      const e = err as Error & { status?: number; data?: Record<string, unknown> };
      throw new ApiError(e.message || 'Request failed', e.status || 400, e.data || {});
    }
  }

  const targetUrl = API_BASE_URL && url.startsWith('/api/') ? `${API_BASE_URL}${url}` : url;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const headers: Record<string, string> = {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(targetUrl, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const text = await res.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = text ? JSON.parse(text) : {};
      } catch {
        parsed = { error: text || 'Unexpected server response' };
      }

      if (!res.ok) {
        throw new ApiError(
          String(parsed.error || `Request failed (${res.status})`),
          res.status,
          parsed
        );
      }
      return parsed as T;
    } catch (err) {
      lastErr = err;
      // Do not retry 4xx client errors
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

export async function downloadAuthenticatedFile(url: string, token: string, fallbackFilename: string) {
  if (IS_STATIC_GH_PAGES && !API_BASE_URL && url.startsWith('/api/')) {
    exportStaticDownload(url, fallbackFilename);
    return;
  }

  const targetUrl = API_BASE_URL && url.startsWith('/api/') ? `${API_BASE_URL}${url}` : url;
  const res = await fetch(targetUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
}

/** Allow only http: or https: URLs for external anchors to prevent script/URI injection. */
export function safeHttpUrl(raw?: string | null, fallback = ''): string {
  const candidate = String(raw || '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return fallback;
}

