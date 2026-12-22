/**
 * Online fights on Cloudflare Workers + Durable Objects. No accounts, no names, nothing is stored.
 *
 * GET /room/:code  → WebSocket. A room holds two players. The first one in is the host.
 *   server → client  {t:"wait"}              nobody else is here yet
 *                    {t:"peer", host}        both are here
 *                    {t:"left"}              the other one is gone
 *                    {t:"full"}              two are already playing here
 *   Everything else a player sends goes to the other one as it is.
 * GET /quick       → WebSocket. Whoever waits here is paired with the next one: {t:"room", code}, then both go to that room.
 *
 * The match itself runs on both players' computers (see src/app/game/net.ts): this only carries button presses.
 */
export interface Env { ROOM: DurableObjectNamespace; QUEUE: DurableObjectNamespace; ALLOWED_ORIGINS: string }

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** Longest message, and how many a second one player may send. A match needs about 32. */
const MAX_SIZE = 600, MAX_RATE = 120;

const allowed = (origin: string, env: Env): boolean => env.ALLOWED_ORIGINS.split(' ').includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
const newCode = (): string => [...crypto.getRandomValues(new Uint8Array(5))].map((n) => LETTERS[n % LETTERS.length]).join('');

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname, room = path.match(/^\/room\/([A-Z0-9]{5})$/)?.[1];
    if (path === '/') return new Response('gargoyles-online ok');
    if (!room && path !== '/quick') return new Response('not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (!allowed(req.headers.get('Origin') ?? '', env)) return new Response('bad origin', { status: 403 });
    return room ? env.ROOM.get(env.ROOM.idFromName(room)).fetch(req) : env.QUEUE.get(env.QUEUE.idFromName('all')).fetch(req);
  },
};

const send = (ws: WebSocket, m: object): void => { try { ws.send(JSON.stringify(m)); } catch { /* already gone */ } };
const close = (ws: WebSocket, why: string): void => { try { ws.close(1000, why); } catch { /* already gone */ } };
function accept(state: DurableObjectState, seat: string): [Response, WebSocket] {
  const pair = new WebSocketPair();
  state.acceptWebSocket(pair[1], [seat]);
  return [new Response(null, { status: 101, webSocket: pair[0] }), pair[1]];
}

export class Room implements DurableObject {
  /** Messages in the current second. Forgetting this when the room sleeps does no harm. */
  private readonly rate = new WeakMap<WebSocket, { sec: number; n: number }>();
  constructor(private readonly state: DurableObjectState) {
    // answered by Cloudflare itself, so an open tab that waits for a friend costs nothing
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(): Promise<Response> {
    const here = this.players();
    const [res, ws] = accept(this.state, here.length < 2 ? 'player' : 'extra');
    if (here.length >= 2) { send(ws, { t: 'full' }); close(ws, 'full'); return res; }
    if (here.length) { send(here[0], { t: 'peer', host: true }); send(ws, { t: 'peer', host: false }); } else send(ws, { t: 'wait' });
    return res;
  }
  webSocketMessage(ws: WebSocket, m: string | ArrayBuffer): void {
    const now = Math.floor(Date.now() / 1000), r = this.rate.get(ws);
    if (r?.sec === now) r.n++; else this.rate.set(ws, { sec: now, n: 1 });
    if (typeof m !== 'string' || m.length > MAX_SIZE || (r?.sec === now && r.n > MAX_RATE)) { close(ws, 'too much'); this.left(ws); return; }
    for (const o of this.players()) if (o !== ws) try { o.send(m); } catch { /* already gone */ }
  }
  webSocketClose(ws: WebSocket): void { close(ws, 'bye'); this.left(ws); }
  webSocketError(ws: WebSocket): void { this.left(ws); }
  private left(ws: WebSocket): void { if (!this.state.getTags(ws).includes('extra')) for (const o of this.players()) if (o !== ws) send(o, { t: 'left' }); }
  private players(): WebSocket[] { return this.state.getWebSockets('player').filter((w) => w.readyState === 1); }
}

export class Queue implements DurableObject {
  constructor(private readonly state: DurableObjectState) { state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(): Promise<Response> {
    const other = this.state.getWebSockets().find((w) => w.readyState === 1);
    const [res, ws] = accept(this.state, 'player');
    if (other) { const code = newCode(); for (const w of [other, ws]) { send(w, { t: 'room', code }); close(w, 'paired'); } } else send(ws, { t: 'wait' });
    return res;
  }
  webSocketMessage(): void { /* nothing to say here */ }
  webSocketClose(ws: WebSocket): void { close(ws, 'bye'); }
}
