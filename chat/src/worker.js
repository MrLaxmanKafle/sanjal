// Sanjal chat Worker. Serves the JSON API under /api/* (static files in public/
// are served by Cloudflare directly) and exports the Hub Durable Object, which
// holds each person's live WebSocket connections.
import { handleApi } from './api.js';
export { Hub } from './hub.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env);
      } catch (err) {
        console.error(err);
        return new Response(JSON.stringify({ ok: false, error: 'server_error' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        });
      }
    }
    return env.ASSETS.fetch(request);
  },
};
