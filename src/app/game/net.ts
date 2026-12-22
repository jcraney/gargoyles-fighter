import { InputFrame, neutralInput } from './input';
import { ROSTER } from './roster';

/**
 * Online fights. Both computers run the whole match in even steps of 1/60 s, and only the buttons travel: what a player presses counts a few
 * steps later (`delay`), so that it has reached the other side by then. Same buttons, same steps, same match. Twice a second the host also
 * tells where everybody stands, which irons out the tiny differences between browsers.
 */
export const SERVER = 'wss://gargoyles-online.slab-multiplayer.workers.dev';
/** Raise this when a change makes matches play out differently: players on different versions cannot meet. */
export const VERSION = 1;

const FLAGS = ['jump', 'jumpP', 'light', 'heavy', 'block', 'dash', 'dashH', 'prowl', 'climb', 'climbP', 'special', 'shoot', 'taunt'] as const;
export function pack(f: InputFrame): number {
  let n = f.mx + 1 + (f.my + 1) * 3 + (f.sideP + 1) * 9;
  FLAGS.forEach((k, i) => { if (f[k]) n += 32 << i; });
  return n;
}
export function unpack(n: number): InputFrame {
  const f = neutralInput(), low = Math.min(26, n & 31);
  f.mx = low % 3 - 1; f.my = Math.floor(low / 3) % 3 - 1; f.sideP = Math.floor(low / 9) - 1;
  FLAGS.forEach((k, i) => { f[k] = !!(n & (32 << i)); });
  return f;
}

/** Where both fighters are at one step: x, y, z, health, energy of each, then the clock. */
export type Snap = number[];
type Msg = { t: string } & Record<string, unknown>;
export type NetState = 'connecting' | 'queue' | 'waiting' | 'meeting' | 'playing' | 'left' | 'full' | 'version' | 'failed';
export interface NetMatch { p1: string; p2: string; side: 0 | 1; n: number }

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

export class NetSession {
  state: NetState = 'connecting';
  code = '';
  side: 0 | 1 = 0;
  /** Steps between pressing a button and the fighter reacting. */
  delay = 5;
  /** Round trip to the other player, milliseconds. */
  rtt = 0;
  /** How many times the host had to put something right; near zero when both browsers agree. */
  fixes = 0;
  match: NetMatch | null = null;
  mineAgain = false; theirsAgain = false;
  private ws: WebSocket | null = null;
  private alive = 0;
  private closed = false;
  private theirs = '';
  private pings: number[] = [];
  private readonly mine = new Map<number, number>();
  private readonly other = new Map<number, number>();
  private batch: number[] = []; private batchAt = 0;
  private ready = [false, false];
  private snaps: { f: number; s: Snap }[] = [];
  private readonly past = new Map<number, Snap>();
  private verdict: { winner: number | null } | null = null;

  /** `changed` is called whenever something a screen shows has changed; `begin` when a match is agreed on. */
  constructor(private readonly me: string, private readonly want: string | null, private readonly changed: () => void, private readonly begin: (m: NetMatch) => void, private readonly server = SERVER) {}

  /** To the room that was asked for, or into the queue. */
  connect(): void { if (this.want) this.enter(this.want); else this.queue(); }

  close(): void { this.closed = true; clearInterval(this.alive); this.ws?.close(); this.ws = null; }

  private queue(): void { this.set('queue'); this.open('/quick'); }
  private enter(code: string): void { this.code = code; this.set('connecting'); this.open(`/room/${code}`); }
  private set(s: NetState): void { this.state = s; this.changed(); }
  private open(path: string): void {
    clearInterval(this.alive);
    const ws = new WebSocket(this.server + path);
    this.ws = ws;
    this.alive = window.setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25_000);
    ws.onmessage = (e) => { if (ws === this.ws && e.data !== 'pong') { let m: Msg; try { m = JSON.parse(String(e.data)); } catch { return; } this.on(m); } };
    ws.onclose = () => { if (ws === this.ws && !this.closed && !['left', 'full', 'version'].includes(this.state)) this.set(this.state === 'playing' ? 'left' : 'failed'); };
  }
  private send(m: Msg): void { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  private on(m: Msg): void {
    switch (m.t) {
      case 'wait': this.set(this.code ? 'waiting' : 'queue'); break;
      case 'room': if (typeof m['code'] === 'string' && /^[A-Z0-9]{5}$/.test(m['code'])) this.enter(m['code']); break;
      case 'full': this.set('full'); break;
      case 'left': this.set('left'); break;
      case 'peer':
        this.side = m['host'] === true ? 0 : 1; this.theirs = ''; this.pings = [];
        this.set('meeting');
        this.send({ t: 'me', id: this.me, v: VERSION });
        this.send({ t: 'p', at: performance.now() });
        break;
      case 'me':
        if (m['v'] !== VERSION) { this.set('version'); break; }
        if (ROSTER.some((c) => c.id === m['id'])) { this.theirs = String(m['id']); this.propose(); }
        break;
      case 'p': this.send({ t: 'q', at: num(m['at'], 0, 1e12) ?? 0 }); break;
      case 'q': {
        this.pings.push(performance.now() - (num(m['at'], 0, 1e12) ?? 0));
        this.rtt = [...this.pings].sort((a, b) => a - b)[Math.floor(this.pings.length / 2)];
        if (this.pings.length < 6) this.send({ t: 'p', at: performance.now() }); else this.propose();
        break;
      }
      case 'go': {
        const d = num(m['delay'], 2, 15), n = num(m['n'], 0, 1e6);
        if (this.side === 1 && this.theirs && d !== null && n !== null && m['p1'] === this.theirs && m['p2'] === this.me) this.start(Math.round(d), n);
        break;
      }
      case 'ready': this.ready[1] = m['n'] === this.match?.n; this.changed(); break;
      case 'i': {
        const f = num(m['f'], 0, 1e7), d = m['d'];
        if (f !== null && m['n'] === this.match?.n && Array.isArray(d)) d.slice(0, 20).forEach((x, i) => { const v = num(x, 0, 2 ** 19); if (v !== null) this.other.set(f + i, Math.trunc(v)); });
        break;
      }
      case 's': {
        const f = num(m['f'], 0, 1e7), s = m['s'];
        if (this.side === 1 && f !== null && m['n'] === this.match?.n && Array.isArray(s) && s.length === 11 && s.every((x) => Number.isFinite(x))) this.snaps.push({ f, s: s as Snap });
        break;
      }
      case 'end': if (m['n'] === this.match?.n) this.verdict = { winner: m['w'] === 0 || m['w'] === 1 ? m['w'] : null }; break;
      case 'again': this.theirsAgain = true; this.changed(); this.propose(); break;
    }
  }

  /** The host starts a match as soon as it knows who comes and how far away they are; a rematch when both want one. */
  private propose(): void {
    if (this.side !== 0 || !this.theirs || this.pings.length < 6 || (this.match && !(this.mineAgain && this.theirsAgain))) return;
    const n = (this.match?.n ?? 0) + 1;
    // half the round trip, some room for uneven arrival, and one step because buttons travel in pairs
    const delay = Math.min(14, Math.max(3, Math.ceil((this.rtt / 2 + 18) / (1000 / 60)) + 1));
    this.send({ t: 'go', p1: this.me, p2: this.theirs, delay, n });
    this.start(delay, n);
  }
  private start(delay: number, n: number): void {
    this.delay = delay; this.mineAgain = this.theirsAgain = false; this.ready = [false, false]; this.verdict = null; this.snaps = []; this.past.clear(); this.batch = [];
    this.mine.clear(); this.other.clear();
    for (let f = 0; f < delay; f++) { this.mine.set(f, pack(neutralInput())); this.other.set(f, pack(neutralInput())); }
    this.match = { p1: this.side === 0 ? this.me : this.theirs, p2: this.side === 0 ? this.theirs : this.me, side: this.side, n };
    this.state = 'playing';
    this.begin(this.match);
    this.changed();
  }
  /** Ask for a rematch, or agree to one. */
  again(): void { this.mineAgain = true; this.send({ t: 'again' }); this.changed(); this.propose(); }

  // ---- used by the engine, once per step
  loaded(): void { if (!this.ready[0]) { this.ready[0] = true; this.send({ t: 'ready', n: this.match?.n ?? 0 }); } }
  get bothReady(): boolean { return this.ready[0] && this.ready[1]; }
  /** Are the other player's buttons for this step here? */
  has(f: number): boolean { return this.other.has(f); }
  /** What this player presses now, for the step `delay` further on. */
  press(f: number, input: InputFrame): void {
    const v = pack(input);
    this.mine.set(f + this.delay, v);
    if (!this.batch.length) this.batchAt = f + this.delay;
    this.batch.push(v);
    if (this.batch.length >= 2) this.flush();
  }
  flush(): void { if (this.batch.length) { this.send({ t: 'i', n: this.match?.n, f: this.batchAt, d: this.batch }); this.batch = []; } }
  inputs(f: number): [InputFrame, InputFrame] {
    const a = unpack(this.mine.get(f) ?? 13), b = unpack(this.other.get(f) ?? 13);
    this.mine.delete(f); this.other.delete(f);
    return this.side === 0 ? [a, b] : [b, a];
  }
  /** After a step. The host reports it now and then; the guest gets back by how much it is off, or null. */
  settle(f: number, now: Snap): Snap | null {
    if (this.side === 0) { if (f % 30 === 0) this.send({ t: 's', n: this.match?.n, f, s: now.map((x) => Math.round(x * 1e4) / 1e4) }); return null; }
    this.past.set(f, now); this.past.delete(f - 240);
    let off: Snap | null = null;
    this.snaps = this.snaps.filter(({ f: at, s }) => {
      if (at > f) return true;
      const p = this.past.get(at);
      if (p && s.some((x, i) => Math.abs(x - p[i]) > 0.02)) { off = s.map((x, i) => x - p[i]); this.fixes++; this.past.clear(); }
      return false;
    });
    return off;
  }
  ended(winner: number | null): void { this.flush(); this.send({ t: 'end', n: this.match?.n, w: winner }); }
  /** How the other side says the match ended, if it did. */
  get result(): { winner: number | null } | null { return this.verdict; }
}
