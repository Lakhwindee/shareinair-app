// Cloudflare Worker entrypoint for ShareInAir
import { onRequest } from './functions/api/[[route]]';

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    const url = new URL(request.url);

    // Route /api/* requests to our edge API handler
    if (url.pathname.startsWith('/api/')) {
      return onRequest({ request, env, ctx });
    }

    // Serve static assets if env.ASSETS is bound (Wrangler static assets)
    if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};
