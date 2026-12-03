// Hub: one Durable Object per person. It keeps that person's WebSockets open
// (phone, laptop, ...) and forwards events to them. It uses the WebSocket
// Hibernation API, so an idle Hub sleeps without dropping connections.
import { DurableObject } from 'cloudflare:workers';

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Answer keep-alive pings without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/connect') {
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (url.pathname === '/push' && request.method === 'POST') {
      const text = await request.text();
      for (const ws of this.ctx.getWebSockets()) {
        try { ws.send(text); } catch { /* socket already gone */ }
      }
      return new Response('ok');
    }
    return new Response('not found', { status: 404 });
  }

  webSocketMessage() { /* clients only send pings, which are auto-answered */ }
  webSocketClose(ws, code) { try { ws.close(code === 1005 ? 1000 : code); } catch { /* closed */ } }
  webSocketError(ws) { try { ws.close(1011); } catch { /* closed */ } }
}
