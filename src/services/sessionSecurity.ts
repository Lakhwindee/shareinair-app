// Client-side Security Session & Token Manager for ShareInAir
// Handles HMAC-signed anonymous sessions, per-room host tokens, and room access tokens
// without forcing users to create accounts or altering any existing UX workflows.

const ANON_STORAGE_KEY = 'airshare_anon_user_id';
const HOST_TOKEN_PREFIX = 'airshare_host_token_';
const ROOM_TOKEN_PREFIX = 'airshare_room_token_';

let inFlightAnonPromise: Promise<string> | null = null;
let interceptorInstalled = false;

export function isSignedAnonymousToken(val: string | null | undefined): boolean {
  if (!val || typeof val !== 'string') return false;
  return /^anon_[a-f0-9]{16,40}\.[a-f0-9]{16,64}$/.test(val.trim());
}

export function getCachedSignedAnonymousId(): string {
  try {
    const val = localStorage.getItem(ANON_STORAGE_KEY);
    if (isSignedAnonymousToken(val)) return val!.trim();
  } catch {}
  return '';
}

export function storeRoomTokens(code: string, tokens: { hostToken?: string; roomToken?: string }): void {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm) return;
  try {
    if (tokens.hostToken && typeof tokens.hostToken === 'string') {
      sessionStorage.setItem(`${HOST_TOKEN_PREFIX}${norm}`, tokens.hostToken);
    }
    if (tokens.roomToken && typeof tokens.roomToken === 'string') {
      sessionStorage.setItem(`${ROOM_TOKEN_PREFIX}${norm}`, tokens.roomToken);
    }
  } catch {}
}

export function getRoomHostToken(code: string): string {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm) return '';
  try {
    return sessionStorage.getItem(`${HOST_TOKEN_PREFIX}${norm}`) || '';
  } catch {
    return '';
  }
}

export function getRoomAccessToken(code: string): string {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm) return '';
  try {
    return sessionStorage.getItem(`${ROOM_TOKEN_PREFIX}${norm}`) || '';
  } catch {
    return '';
  }
}

export function getRoomAuthHeaders(code: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const hostToken = getRoomHostToken(code);
  const roomToken = getRoomAccessToken(code);
  if (hostToken) headers['x-host-token'] = hostToken;
  if (roomToken) headers['x-room-token'] = roomToken;
  const anon = getCachedSignedAnonymousId();
  if (anon) headers['x-anonymous-user-id'] = anon;
  return headers;
}

/**
 * Ensures the browser holds a genuine HMAC-signed anonymous user token issued by the server.
 * Automatically replaces unsigned legacy local IDs so uploads & quotas never fail anti-spoofing checks.
 */
export async function ensureSignedAnonymousUserId(rawFetch?: typeof window.fetch): Promise<string> {
  const cached = getCachedSignedAnonymousId();
  if (cached) return cached;

  if (inFlightAnonPromise) return inFlightAnonPromise;

  const fetchFn = rawFetch || window.fetch.bind(window);
  inFlightAnonPromise = (async () => {
    try {
      const res = await fetchFn('/api/anonymous/session', {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const token = data?.anonymousUserId || data?.anonymousId || data?.user?.id || '';
        if (isSignedAnonymousToken(token)) {
          try {
            localStorage.setItem(ANON_STORAGE_KEY, token);
          } catch {}
          return token;
        }
      }
    } catch {}
    return '';
  })().finally(() => {
    inFlightAnonPromise = null;
  });

  return inFlightAnonPromise;
}

/**
 * Validates that an ETag returned by R2 is genuine and never a fabricated fallback string.
 */
export function isValidRealEtag(etag: string | null | undefined): boolean {
  if (!etag || typeof etag !== 'string') return false;
  const clean = etag.trim().replace(/^W\//i, '').replace(/^"+|"+$/g, '');
  if (!clean || /^part-\d+$/i.test(clean)) return false;
  return /^[a-fA-F0-9]{16,64}(-\d+)?$/.test(clean);
}

function buildAuthWrappedFetch(originalFetch: typeof window.fetch): typeof window.fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;

    // Only intercept same-origin /api/* requests (never modify external R2/Firebase/Cashfree fetches)
    let isApiRequest = false;
    let pathname = '';
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/')) {
        isApiRequest = true;
        pathname = parsed.pathname;
      }
    } catch {
      if (rawUrl.startsWith('/api/')) {
        isApiRequest = true;
        pathname = rawUrl.split('?')[0];
      }
    }

    if (!isApiRequest) {
      return originalFetch(input, init);
    }

    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined)
    );

    // Ensure valid signed anonymous token is present on upload/multipart calls
    if (pathname !== '/api/anonymous/session') {
      let anonToken = getCachedSignedAnonymousId();
      if (
        !anonToken &&
        (pathname.startsWith('/api/storage/r2/multipart') ||
          pathname.includes('/upload') ||
          pathname.includes('/chunk-upload'))
      ) {
        anonToken = await ensureSignedAnonymousUserId(originalFetch);
      }
      if (anonToken) {
        const existingAnon = headers.get('x-anonymous-user-id');
        if (!existingAnon || !isSignedAnonymousToken(existingAnon)) {
          headers.set('x-anonymous-user-id', anonToken);
        }
      }
    }

    // Attach room-specific hostToken & roomToken when calling /api/rooms/:code/*
    const roomCodeMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)/);
    let activeCode = roomCodeMatch ? roomCodeMatch[1].toUpperCase() : '';

    // Also inspect JSON body for POST /api/rooms or /api/storage/r2/multipart/*
    if (!activeCode && typeof init?.body === 'string') {
      try {
        const parsedBody = JSON.parse(init.body);
        if (parsedBody?.code) activeCode = String(parsedBody.code).trim().toUpperCase();
        else if (parsedBody?.roomCode) activeCode = String(parsedBody.roomCode).trim().toUpperCase();
      } catch {}
    }

    if (activeCode) {
      const hostToken = getRoomHostToken(activeCode);
      const roomToken = getRoomAccessToken(activeCode);
      if (hostToken && !headers.has('x-host-token')) {
        headers.set('x-host-token', hostToken);
      }
      if (roomToken && !headers.has('x-room-token')) {
        headers.set('x-room-token', roomToken);
      }
    }

    const nextInit: RequestInit = { ...init, headers };
    const response = await originalFetch(input, nextInit);

    // Passively capture server-issued hostToken / roomToken / anonymousId from JSON responses
    const contentType = response.headers.get('content-type') || '';
    if (response.ok && contentType.includes('application/json')) {
      const shouldInspect =
        pathname === '/api/rooms' ||
        pathname === '/api/rooms/' ||
        pathname === '/api/anonymous/session' ||
        /^\/api\/rooms\/[A-Za-z0-9_-]+(\/(settings|regenerate))?$/.test(pathname);

      if (shouldInspect) {
        response
          .clone()
          .json()
          .then((data: any) => {
            if (!data || typeof data !== 'object') return;
            const respAnon = data.anonymousUserId || data.anonymousId;
            if (isSignedAnonymousToken(respAnon)) {
              try {
                localStorage.setItem(ANON_STORAGE_KEY, respAnon);
              } catch {}
            }
            const respCode = String(
              data.newCode || data.room?.code || data.code || activeCode || ''
            )
              .trim()
              .toUpperCase();
            if (respCode && (data.hostToken || data.roomToken)) {
              storeRoomTokens(respCode, {
                hostToken: data.hostToken,
                roomToken: data.roomToken,
              });
            }
          })
          .catch(() => {});
      }
    }

    return response;
  };
}

let cachedOriginalFetch: typeof window.fetch | null = null;
let cachedWrappedFetch: typeof window.fetch | null = null;

/**
 * Authenticated same-origin /api/* fetch wrapper that always works even in environments
 * where window.fetch is defined as a readonly / non-configurable getter.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof window === 'undefined') {
    return fetch(input, init);
  }
  if (!cachedWrappedFetch) {
    cachedOriginalFetch = window.fetch.bind(window);
    cachedWrappedFetch = buildAuthWrappedFetch(cachedOriginalFetch);
  }
  return cachedWrappedFetch(input, init);
}

/**
 * Installs a transparent same-origin /api/* fetch wrapper that:
 * 1) Automatically injects x-host-token, x-room-token, and signed x-anonymous-user-id headers
 * 2) Captures server-issued hostToken / roomToken / anonymousId from API responses
 * Safely handles readonly/getter-only window.fetch in Safari & sandboxed iframes.
 */
export function installApiAuthInterceptor(): void {
  if (typeof window === 'undefined' || interceptorInstalled) return;
  interceptorInstalled = true;

  try {
    const originalFetch = window.fetch.bind(window);
    cachedOriginalFetch = originalFetch;
    const wrappedFetch = buildAuthWrappedFetch(originalFetch);
    cachedWrappedFetch = wrappedFetch;

    // Warm signed anonymous session in background on app load
    ensureSignedAnonymousUserId(originalFetch).catch(() => {});

    // Safely patch window.fetch without ever throwing on readonly/getter-only descriptors
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (!desc || desc.writable) {
      window.fetch = wrappedFetch;
    } else if (desc.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: wrappedFetch,
        writable: true,
        configurable: true,
        enumerable: desc.enumerable ?? true,
      });
    }
  } catch {
    // Gracefully fall back to explicit apiFetch / getRoomAuthHeaders if runtime locks window.fetch
  }
}
