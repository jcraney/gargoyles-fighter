import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { GameStore } from '../game-store';
import { CharacterDef, FACTIONS, Faction, ROSTER, getCharacter } from '../game/roster';
import { SelectPreview } from '../game/preview';
import { MatchMode } from '../game/engine';
import { Online } from '../online';

@Component({
  selector: 'app-select-screen',
  imports: [NgOptimizedImage],
  templateUrl: './select-screen.html',
  styleUrl: './select-screen.css',
})
export class SelectScreen {
  private readonly store = inject(GameStore);
  protected readonly online = inject(Online);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private preview: SelectPreview | null = null;

  protected readonly factions = FACTIONS;
  protected readonly modes: { id: MatchMode; label: string }[] = [
    { id: 'cpu', label: 'Player vs CPU' },
    { id: 'versus', label: '2 Players' },
    { id: 'online', label: 'Online' },
    { id: 'demo', label: 'Watch CPU vs CPU' },
  ];
  protected readonly mode = signal<MatchMode>(this.online.invited ? 'online' : 'cpu');
  protected readonly room = signal(this.online.invited);
  protected readonly roomOk = computed(() => /^[A-Z0-9]{5}$/.test(this.room()));
  protected readonly copied = signal(false);
  protected readonly picks = signal<[string | null, string | null]>([null, null]);
  protected readonly hover = signal<string | null>(null);

  /** Slot currently being chosen, or null once both are locked in. */
  protected readonly active = computed<0 | 1 | null>(() => {
    const [a, b] = this.picks();
    return a === null ? 0 : b === null && this.mode() !== 'online' ? 1 : null;
  });
  protected readonly shown = computed<[CharacterDef | null, CharacterDef | null]>(() => {
    const p = this.picks(), a = this.active(), h = this.hover();
    const at = (i: 0 | 1) => { const id = p[i] ?? (a === i ? h : null); return id ? getCharacter(id) : null; };
    return [at(0), at(1)];
  });
  protected readonly slotLabels = computed<[string, string]>(() => {
    const m = this.mode();
    if (m === 'online') return ['You', 'Online'];
    return [m === 'demo' ? 'CPU 1' : 'Player 1', m === 'versus' ? 'Player 2' : m === 'demo' ? 'CPU 2' : 'CPU'];
  });
  protected readonly prompt = computed(() => {
    const a = this.active();
    if (this.mode() === 'online') return a === 0 ? 'Choose your fighter, then find somebody to fight' : 'Ready. Find somebody to fight';
    return a === null ? 'Both fighters locked in' : `${this.slotLabels()[a]}: choose a fighter`;
  });

  constructor() {
    afterNextRender(() => {
      this.preview = new SelectPreview(this.canvas().nativeElement);
      const [a, b] = this.shown();
      this.preview.setCharacter(0, a);
      this.preview.setCharacter(1, b);
    });
    effect(() => {
      const [a, b] = this.shown();
      this.preview?.setCharacter(0, a);
      this.preview?.setCharacter(1, b);
    });
    inject(DestroyRef).onDestroy(() => this.preview?.dispose());
  }

  protected byFaction(f: Faction): CharacterDef[] { return ROSTER.filter((c) => c.faction === f); }
  protected pickedBy(id: string): string {
    const [a, b] = this.picks(), l = this.slotLabels();
    return [a === id ? l[0] : '', b === id ? l[1] : ''].filter(Boolean).join(' + ');
  }

  protected pick(id: string): void {
    const a = this.active();
    if (a === null) return;
    this.picks.update(([p, q]) => (a === 0 ? [id, q] : [p, id]));
  }
  protected random(): void { this.pick(ROSTER[Math.floor(Math.random() * ROSTER.length)].id); }
  protected clear(slot: 0 | 1): void { this.picks.update(([p, q]) => (slot === 0 ? [null, q] : [p, null])); }

  protected setMode(m: MatchMode): void { if (m !== 'online') this.online.leave(); this.mode.set(m); }
  protected typed(e: Event): void { this.room.set((e.target as HTMLInputElement).value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)); }
  protected seek(how: 'quick' | 'new' | 'join'): void {
    const me = this.picks()[0];
    if (!me || (how === 'join' && !this.roomOk())) return;
    if (how === 'new') this.online.open(me); else this.online.find(me, how === 'join' ? this.room() : null);
  }
  protected async copy(): Promise<void> {
    try { await navigator.clipboard.writeText(this.online.link()); this.copied.set(true); setTimeout(() => this.copied.set(false), 2000); } catch { /* the link is on the screen as well */ }
  }

  protected start(): void {
    const [p1, p2] = this.picks();
    if (p1 && p2) this.store.start({ p1, p2, mode: this.mode() });
  }
}
