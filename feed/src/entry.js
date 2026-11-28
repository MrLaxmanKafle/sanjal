// Worker entry: serves the page and static files, and routes /api/* to the API.
// ASSETS is filled in by build.py from feed/public/.
import { handleApi } from './api.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'content-security-policy':
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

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
    const asset = ASSETS[url.pathname] || ASSETS['/index.html'];
    return new Response(asset.body, {
      headers: { 'content-type': asset.type, 'cache-control': 'no-cache', ...SECURITY_HEADERS },
    });
  },
};
