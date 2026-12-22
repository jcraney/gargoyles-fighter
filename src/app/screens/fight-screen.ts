import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { GameStore, MatchSetup } from '../game-store';
import { FightEngine, HudState } from '../game/engine';
import { GADGET_NAMES, GadgetKey, getCharacter } from '../game/roster';
import { SPECIAL_COST } from '../game/fighter';
import { PadMenu } from '../pad-menu';
import { Online } from '../online';

declare global {
  interface Window {
    /** Agent/test surface: read match state and press keys without a keyboard. */
    rooftopClash?: { snapshot: () => unknown; key: (code: string, down: boolean) => void; pause: (p: boolean) => void; advance: (seconds: number) => void; net: () => object | null };
  }
}

@Component({
  selector: 'app-fight-screen',
  templateUrl: './fight-screen.html',
  styleUrl: './fight-screen.css',
  host: { '(window:keydown.escape)': 'togglePause()' },
})
export class FightScreen {
  readonly setup = input.required<MatchSetup>();
  private readonly store = inject(GameStore);
  protected readonly pad = inject(PadMenu);
  protected readonly online = inject(Online);
  /** Online there is no pause: this only asks whether to leave. */
  protected readonly leaving = signal(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private engine: FightEngine | null = null;

  protected readonly hud = signal<HudState | null>(null);
  protected readonly fighters = computed(() => [getCharacter(this.setup().p1), getCharacter(this.setup().p2)] as const);
  protected readonly labels = computed<[string, string]>(() => {
    const m = this.setup().mode;
    if (m === 'online') return this.setup().net?.side === 1 ? ['Rival', 'You'] : ['You', 'Rival'];
    return [m === 'demo' ? 'CPU 1' : 'P1', m === 'versus' ? 'P2' : m === 'demo' ? 'CPU 2' : 'CPU'];
  });
  protected readonly result = computed(() => {
    const h = this.hud();
    if (!h || h.phase !== 'over') return null;
    return h.winner === null ? 'Draw' : `${this.fighters()[h.winner].name} wins`;
  });
  /** Online, which fighter is this player's. */
  protected readonly me = computed(() => this.setup().net?.side ?? 0);
  protected readonly costs = computed(() => this.fighters().map((f) => f.special.cost ?? SPECIAL_COST));
  /** What the climb key does for each player, if anything. */
  protected readonly extras = computed(() => this.fighters().map((f) => ({ wild: !!f.eyes && f.wings !== 'none', falcon: f.companion === 'falcon', jets: !!f.jets, gadgets: (['light', 'heavy', 'shoot'] as GadgetKey[]).flatMap((k) => { const id = f.gadgets?.[k]; return id ? [{ key: k, name: GADGET_NAMES[id] }] : []; }), ranged: f.ranged ? (f.ranged.style === 'cast' ? 'magic' : f.ranged.style === 'arm' ? 'wrist laser' : 'shoot') : '' })));

  /** The controller's buttons for one fighter, laid out as in the Budokai games: punch, kick, guard and energy under the thumb. */
  protected readonly padMoves = computed(() => this.fighters().map((f, i) => {
    const e = this.extras()[i], sign = { light: '□', heavy: '△', shoot: '○' };
    return [
      ['□', 'punch'], ['△', 'kick'], ['→ △', 'launcher'], ['✕', 'guard (just in time: parry)'], ['○', e.ranged || f.special.name],
      ['□ or △ after a launch', 'chase and juggle, smash down'], ['R1 or → →', 'dash, hold to run'], ['stick ↑ ↓', 'sidestep'], ['L1', 'jump'], ['R2', f.special.name],
      ...(e.wild ? [['L2', 'climb a tower'], ['L1 in the air', 'glide'], ['□ △ R1 ✕ gliding', 'claws, talons, spin, dive bomb'], ['L3', 'all fours']] : []),
      ...(e.jets ? [['L2', 'jets: take off or land'], ['R1 flying', 'full speed']] : []), ...(e.falcon ? [['L2', 'send the falcon']] : []),
      ...e.gadgets.map((g) => [`✕ + ${sign[g.key]}`, g.name]), ['touchpad', 'taunt'], ['Options', this.setup().net ? 'leave' : 'pause'],
    ];
  }));
  /** Whose buttons to explain: everyone who holds a controller. */
  protected readonly padders = computed(() => { const s = this.setup(), n = this.pad.count(); return !n || s.mode === 'demo' ? [] : s.net ? [s.net.side] : s.mode === 'versus' && n > 1 ? [0, 1] : [0]; });

  /** Which key goes with block. */
  protected readonly gadgetKeys = [{ light: 'F', heavy: 'G', shoot: 'R' }, { light: 'J', heavy: 'K', shoot: 'Y' }] as const;

  constructor() {
    let shown = 0;
    afterNextRender(() => { shown = this.setup().n ?? 0; this.boot(); });
    effect(() => { const n = this.setup().n ?? 0; if (shown && n !== shown) { shown = n; this.teardown(); this.hud.set(null); this.leaving.set(false); this.boot(); } }); // a rematch
    inject(DestroyRef).onDestroy(() => this.teardown());
  }

  private boot(): void {
    const [a, b] = this.fighters();
    this.engine = new FightEngine(this.canvas().nativeElement, [a, b], this.setup().mode, (h) => this.hud.set(h), this.setup().net ?? null);
    const engine = this.engine;
    window.rooftopClash = { snapshot: () => engine.snapshot(), key: (c, d) => engine.injectKey(c, d), pause: (p) => engine.setPaused(p), advance: (s) => engine.advance(s), net: () => engine.netInfo };
  }

  private teardown(): void {
    this.engine?.dispose();
    this.engine = null;
    delete window.rooftopClash;
  }

  protected togglePause(): void {
    const h = this.hud();
    if (this.setup().net) { this.leaving.update((l) => !l && h?.phase !== 'over'); return; }
    if (this.engine && h && h.phase !== 'over') this.engine.setPaused(!this.engine.isPaused);
  }
  protected rematch(): void { if (this.setup().net) { this.online.again(); return; } this.teardown(); this.hud.set(null); this.boot(); }
  protected quit(): void { this.online.leave(); this.store.backToSelect(); }
}
