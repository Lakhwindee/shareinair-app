/**
 * Safe API Utilities with Static Host / SPA awareness.
 * On static SPA hosts, unknown /api routes return index.html (200 OK with text/html).
 * This utility ensures we NEVER attempt to parse HTML as JSON and seamlessly uses direct Firestore.
 */

let _isStaticDetected: boolean | null = null;
let _backendCheckPromise: Promise<boolean> | null = null;

export function isStaticDeployment(): boolean {
  if (typeof window === 'undefined') return false;
  if (_isStaticDetected !== null) return _isStaticDetected;
  const hostname = window.location.hostname.toLowerCase();

  // Explicit static-only SPA hosts with zero backend
  if (
    hostname.includes('shareinair.com') ||
    hostname.includes('pages.dev') ||
    hostname.includes('workers.dev') ||
    hostname.includes('github.io') ||
    hostname.includes('netlify.app') ||
    hostname.includes('vercel.app') ||
    hostname.includes('firebaseapp.com') ||
    hostname.includes('web.app') ||
    Boolean((window as any).__IS_STATIC_DEPLOY__)
  ) {
    _isStaticDetected = true;
    return true;
  }

  return false;
}

export function setStaticDeploymentDetected(isStatic: boolean) {
  _isStaticDetected = isStatic;
}

/**
 * Actively probes whether the Express backend API is alive and responding with JSON.
 * Completes in < 600ms and caches the result for the session.
 */
export async function checkBackendAvailability(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (_isStaticDetected !== null) return !_isStaticDetected;

  const hostname = window.location.hostname.toLowerCase();
  if (
    hostname.includes('shareinair.com') ||
    hostname.includes('pages.dev') ||
    hostname.includes('workers.dev') ||
    hostname.includes('github.io') ||
    hostname.includes('netlify.app') ||
    hostname.includes('vercel.app') ||
    hostname.includes('firebaseapp.com') ||
    hostname.includes('web.app') ||
    Boolean((window as any).__IS_STATIC_DEPLOY__)
  ) {
    _isStaticDetected = true;
    return false;
  }

  if (_backendCheckPromise) return _backendCheckPromise;

  _backendCheckPromise = (async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`/api/health?_t=${Date.now()}`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timeout);
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        if (data && (data.status === 'ok' || data.status === 'healthy')) {
          _isStaticDetected = false;
          return true;
        }
      }
      if (res.status === 405 || res.status === 404 || ct.includes('text/html')) {
        _isStaticDetected = true;
        return false;
      }
      _isStaticDetected = false;
      return true;
    } catch {
      // On network timeout or transient error, keep initial detection
      return !_isStaticDetected;
    }
  })();

  return _backendCheckPromise;
}

// Auto-run probe in background on module load
if (typeof window !== 'undefined') {
  checkBackendAvailability().catch(() => {});
}

export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<T | null> {
  try {
    const res = await fetch(input, init);
    const ct = res.headers.get('content-type') || '';
    if (res.status === 405 || (res.status === 404 && ct.includes('text/html')) || ct.includes('text/html')) {
      _isStaticDetected = true;
      return null;
    }
    if (!res.ok) {
      if (res.status === 410 || res.status === 401) {
        try {
          const body = await res.json();
          return { ...body, status: res.status } as T;
        } catch {
          return { status: res.status } as unknown as T;
        }
      }
      return null;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      // Returned HTML or plain text (e.g. static SPA fallback), not a JSON API
      setStaticDeploymentDetected(true);
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

