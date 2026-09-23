/**
 * Safe API Utilities with Static Host / Cloudflare Pages awareness.
 * On Cloudflare Pages or static SPA hosts, unknown /api routes return index.html (200 OK with text/html).
 * This utility ensures we NEVER attempt to parse HTML as JSON and gracefully fall back to direct Firebase.
 */

let _isStaticDetected: boolean | null = null;

export function isStaticDeployment(): boolean {
  if (typeof window === 'undefined') return false;
  if (_isStaticDetected !== null) return _isStaticDetected;
  const hostname = window.location.hostname.toLowerCase();

  // Explicit static-only SPA hosts with zero backend
  if (
    hostname.includes('pages.dev') ||
    hostname.includes('workers.dev') ||
    hostname.includes('github.io') ||
    Boolean((window as any).__IS_STATIC_DEPLOY__)
  ) {
    _isStaticDetected = true;
    return true;
  }

  // By default allow server API exploration; if any /api request returns HTML or network failure,
  // safeFetchJson or upload handler will set _isStaticDetected = true.
  return false;
}

export function setStaticDeploymentDetected(isStatic: boolean) {
  _isStaticDetected = isStatic;
}

export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<T | null> {
  try {
    const res = await fetch(input, init);
    if (!res.ok) {
      if (res.status === 404 || res.status === 405) {
        // API route not implemented on host
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('text/html')) {
          setStaticDeploymentDetected(true);
        }
      }
      return null;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      // Returned HTML or plain text (e.g. Cloudflare SPA fallback), not a JSON API
      setStaticDeploymentDetected(true);
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

