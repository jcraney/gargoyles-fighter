import { DOCUMENT, DestroyRef, Service, inject, signal } from '@angular/core';
import { PAD, PadReader, pads } from './game/gamepad';

/** Lets a controller work the menus: the stick or the arrows move the focus, cross presses, circle goes back, options starts. */
@Service()
export class PadMenu {
  /** How many controllers there are. */
  readonly count = signal(0);
  private readonly doc = inject(DOCUMENT);
  private readonly readers = [new PadReader(0), new PadReader(1)];
  private raf = 0;
  /** Per controller: the direction it is holding, and when that counts again. */
  private readonly held = [{ last: '', again: 0 }, { last: '', again: 0 }];

  constructor() {
    const loop = (now: number): void => { this.raf = requestAnimationFrame(loop); this.tick(now / 1000); };
    this.raf = requestAnimationFrame(loop);
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.raf));
  }

  private tick(now: number): void {
    const n = pads().length;
    if (n !== this.count()) this.count.set(n);
    if (!n) return;
    this.readers.forEach((r, i) => { if (r.poll()) this.use(r, now, this.held[i]); });
    for (const r of this.readers) r.endFrame();
  }
  /** During a fight there is no menu, and the engine reads the controller itself. */
  private items(): HTMLElement[] {
    const root = this.doc.querySelector('[role=dialog]') ?? this.doc.querySelector('app-select-screen');
    return root ? [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input[type=radio]')] : [];
  }
  private use(r: PadReader, now: number, h: { last: string; again: number }): void {
    if (r.pressed(PAD.options)) {
      const go = this.doc.querySelector<HTMLButtonElement>('app-select-screen .go');
      if (go) go.click(); else this.doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
      return;
    }
    const items = this.items(), box = this.doc.querySelector('[role=dialog]');
    if (box && !box.contains(this.doc.activeElement)) { this.focus(items[0]); return; }
    if (!items.length) { h.last = ''; return; }
    const at = items.indexOf(this.doc.activeElement as HTMLElement), { x, y } = r.stick, dir = `${x},${y}`;
    if (r.pressed(PAD.cross)) { if (at < 0) this.focus(items[0]); else { items[at].click(); queueMicrotask(() => this.stay(items[at])); } return; }
    if (r.pressed(PAD.circle)) { [...this.doc.querySelectorAll<HTMLElement>('app-select-screen .slot .link')].at(-1)?.click(); return; }
    if (!x && !y) { h.last = ''; return; }
    if (dir === h.last && now < h.again) return;
    h.again = now + (dir === h.last ? 0.11 : 0.34);
    h.last = dir;
    if (at < 0) { this.focus(items[0]); return; }
    const from = items[at].getBoundingClientRect(), cx = from.x + from.width / 2, cy = from.y + from.height / 2;
    let best: HTMLElement | null = null, score = Infinity;
    for (const o of items) {
      const b = o.getBoundingClientRect(), dx = b.x + b.width / 2 - cx, dy = b.y + b.height / 2 - cy, ahead = dx * x + dy * y, aside = Math.abs(dx * y) + Math.abs(dy * x);
      if (o === items[at] || ahead < 4) continue;
      const s = ahead + aside * 2.2;
      if (s < score) { score = s; best = o; }
    }
    if (best) this.focus(best);
  }
  private focus(o: HTMLElement): void { o.focus({ focusVisible: true } as FocusOptions); o.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  /** A button that is no longer there or can no longer be pressed hands the focus on. */
  private stay(o: HTMLElement): void {
    setTimeout(() => {
      if (o.isConnected && !(o as HTMLButtonElement).disabled) return;
      const next = this.doc.querySelector<HTMLElement>('app-select-screen .go:not([disabled])') ?? this.items()[0];
      if (next) this.focus(next);
    }, 60);
  }
}
