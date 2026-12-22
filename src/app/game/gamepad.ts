import type { InputFrame } from './input';

/** Buttons of the browser's "standard" layout, by their names on a PS5 controller. */
export const PAD = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, create: 8, options: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, touch: 17 } as const;
const DEAD = 0.4, TAP = 0.24;

/** Every connected controller. Browsers hide them until a button is pressed. */
export function pads(): Gamepad[] {
  try { return [...navigator.getGamepads()].filter((p): p is Gamepad => !!p?.connected && p.buttons.length > 9); } catch { return []; }
}

/** Which controller each player holds, by the browser's own number for it. */
const seats: [number | null, number | null] = [null, null];
/**
 * The controller of player 1 (0) or player 2 (1). The first to press a button is player 1. A seat stays taken while its controller is asleep
 * or out of range, so the other player never ends up steering the wrong fighter; it is given away only to a new controller.
 */
export function padOf(slot: number): Gamepad | undefined {
  const all = pads();
  for (const p of all) {
    if (seats.includes(p.index)) continue;
    const free = seats.findIndex((s) => s === null), gone = seats.findIndex((s) => !all.some((q) => q.index === s));
    if (free >= 0) seats[free] = p.index; else if (gone >= 0) seats[gone] = p.index;
  }
  return all.find((p) => p.index === seats[slot]);
}

/** One controller, with what was pressed since the last `endFrame`. */
export class PadReader {
  private held = new Set<number>();
  private hit = new Set<number>();
  private x = 0; private y = 0;
  private sideP = 0;
  private dashP = false; private running = false;
  private lastX = 0; private lastXAt = -1;

  constructor(private readonly slot: number) {}

  poll(now = performance.now() / 1000): boolean {
    const p = padOf(this.slot);
    if (!p) { this.held.clear(); this.x = this.y = 0; this.running = false; return false; }
    const held = new Set<number>();
    p.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.4) held.add(i); });
    for (const b of held) if (!this.held.has(b)) this.hit.add(b);
    this.held = held;
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    // the stick counts for one direction at a time, or walking forward would keep sidestepping
    const x = held.has(PAD.left) ? -1 : held.has(PAD.right) ? 1 : Math.abs(ax) > DEAD && Math.abs(ax) >= Math.abs(ay) * 0.6 ? Math.sign(ax) : 0;
    const y = held.has(PAD.up) ? -1 : held.has(PAD.down) ? 1 : Math.abs(ay) > 0.6 && Math.abs(ay) > Math.abs(ax) ? Math.sign(ay) : 0;
    if (y && y !== this.y) this.sideP = y;
    if (x !== this.x) {
      // twice quickly the same way is a dash, and running for as long as it is held
      if (x && x === this.lastX && now - this.lastXAt < TAP) { this.dashP = true; this.running = true; }
      if (x) { this.lastX = x; this.lastXAt = now; } else this.running = false;
    }
    this.x = x; this.y = y;
    return true;
  }
  pressed(b: number): boolean { return this.hit.has(b); }
  /** Direction for menus: only on the moment it changes. */
  get stick(): { x: number; y: number } { return { x: this.x, y: this.y }; }

  /** Adds this controller to what the keyboard says. */
  into(f: InputFrame): InputFrame {
    const h = (b: number): boolean => this.held.has(b), p = (b: number): boolean => this.hit.has(b);
    f.mx = f.mx || this.x; f.my = f.my || this.y; f.sideP = f.sideP || this.sideP;
    f.light ||= p(PAD.square); f.heavy ||= p(PAD.triangle); f.shoot ||= p(PAD.circle); f.block ||= h(PAD.cross);
    f.dash ||= p(PAD.r1) || this.dashP; f.dashH ||= h(PAD.r1) || this.running;
    f.jump ||= h(PAD.l1); f.jumpP ||= p(PAD.l1);
    f.special ||= p(PAD.r2); f.climb ||= h(PAD.l2); f.climbP ||= p(PAD.l2);
    f.prowl ||= h(PAD.l3); f.taunt ||= p(PAD.create) || p(PAD.touch) || p(PAD.r3);
    return f;
  }
  endFrame(): void { this.hit.clear(); this.sideP = 0; this.dashP = false; }

  rumble(strong: number, weak: number, ms: number): void {
    // not every browser can, and it does not matter if this one cannot
    void padOf(this.slot)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => undefined);
  }
}
