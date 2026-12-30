// Cloudflare Worker entrypoint for ShareInAir
import { onRequest } from './functions/api/[[route]]';

function withEdgeHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');

  if (pathname.startsWith('/assets/')) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (
    response.headers.get('content-type')?.includes('text/html') ||
    pathname === '/' ||
    pathname === '/index.html'
  ) {
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    headers.delete('Access-Control-Allow-Origin');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    const url = new URL(request.url);

    // Canonicalize apex domain shareinair.com -> www.shareinair.com for page requests (preserve /api/* for webhooks/clients)
    if (
      url.hostname === 'shareinair.com' &&
      !url.pathname.startsWith('/api/') &&
      (request.method === 'GET' || request.method === 'HEAD')
    ) {
      url.hostname = 'www.shareinair.com';
      return Response.redirect(url.toString(), 301);
    }

    // Route /api/* requests to our edge API handler
    if (url.pathname.startsWith('/api/')) {
      return onRequest({ request, env, ctx });
    }

    // Serve static assets if env.ASSETS is bound (Wrangler static assets)
    if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const assetRes = await env.ASSETS.fetch(request);
      return withEdgeHeaders(assetRes, url.pathname);
    }

    return new Response('Not found', { status: 404 });
  },
};
