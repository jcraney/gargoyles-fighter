import { Service, computed, inject, signal } from '@angular/core';
import { GameStore } from './game-store';
import { NetSession, NetState } from './game/net';

const SAYS: Record<NetState, string> = {
  connecting: 'Connecting…', queue: 'Looking for somebody to fight. Keep this page open.', waiting: 'Waiting for the other player. Send them the code or the link.',
  meeting: 'Found them. Measuring the connection…', playing: 'Fight!', left: 'The other player left.', full: 'Two players are already fighting in that room.',
  version: 'One of you has an older version of the game. Reload both pages.', failed: 'No connection to the match server. Try again in a moment.',
};

/** Finding somebody to fight online, and the line to them while the match lasts. */
@Service()
export class Online {
  private readonly store = inject(GameStore);
  private session: NetSession | null = null;
  readonly state = signal<NetState | null>(null);
  readonly code = signal('');
  readonly rtt = signal(0);
  readonly mine = signal(false);
  readonly theirs = signal(false);
  readonly message = computed(() => { const s = this.state(); return s ? SAYS[s] : ''; });
  /** Nothing more will happen without the player doing something. */
  readonly over = computed(() => ['left', 'full', 'version', 'failed'].includes(this.state() ?? ''));
  readonly link = computed(() => (this.code() ? `${location.origin}${location.pathname}?room=${this.code()}` : ''));
  /** The room in the address, for somebody who was sent a link. */
  readonly invited = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().match(/^[A-Z0-9]{5}$/)?.[0] ?? '';

  /** `room`: a code, or null to be paired with whoever is looking. */
  find(me: string, room: string | null): void {
    this.leave();
    const s: NetSession = this.session = new NetSession(me, room, () => {
      if (s !== this.session) return;
      this.state.set(s.state); this.code.set(room ? s.code : ''); this.rtt.set(Math.round(s.rtt)); this.mine.set(s.mineAgain); this.theirs.set(s.theirsAgain);
    }, (m) => this.store.start({ p1: m.p1, p2: m.p2, mode: 'online', net: s, n: m.n }), this.server);
    s.connect();
  }
  open(me: string): void { this.find(me, Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 31]).join('')); }
  again(): void { this.session?.again(); }
  leave(): void { this.session?.close(); this.session = null; this.state.set(null); this.code.set(''); this.mine.set(false); this.theirs.set(false); }

  /** On this computer `?server=local` talks to `npm run dev` in server/. */
  private get server(): string | undefined { return location.hostname === 'localhost' && new URLSearchParams(location.search).get('server') === 'local' ? 'ws://127.0.0.1:8799' : undefined; }
}
