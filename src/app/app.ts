import { Component, inject, signal } from '@angular/core';
import { GameStore } from './game-store';
import { SelectScreen } from './screens/select-screen';
import { FightScreen } from './screens/fight-screen';
import { RigViewer } from './screens/rig-viewer';
import { RigStudio } from './screens/rig-studio';
import { PadMenu } from './pad-menu';
import { sound } from './game/sound';

@Component({
  selector: 'app-root',
  imports: [SelectScreen, FightScreen, RigViewer, RigStudio],
  template: `
    @if (page === 'studio') {
      <app-rig-studio />
    } @else if (page === 'rigs') {
      <app-rig-viewer />
    } @else {
      @if (store.match(); as m) {
        <app-fight-screen [setup]="m" />
      } @else {
        <app-select-screen />
      }
      <div class="full" [class.top]="!store.match()">
        @if (pad.count(); as c) { <p role="status">{{ c === 1 ? 'Controller ready' : c + ' controllers ready' }}</p> }
        @if (note(); as n) { <p role="status">{{ n }}</p> }
        <button type="button" (click)="toggleSound($event)">{{ sounding() ? 'Sound on' : 'Sound off' }}</button>
        <button type="button" (click)="toggleFull($event)">{{ full() ? 'Exit full screen' : 'Full screen' }}</button>
      </div>
    }
  `,
  styles: `
    .full { position: fixed; right: var(--space-4); bottom: var(--space-3); z-index: 20; display: flex; align-items: center; gap: var(--space-3); }
    .full.top { bottom: auto; top: var(--space-4); }
    .full p { margin: 0; padding: var(--space-2) var(--space-3); background: var(--paper); color: var(--ink); font-size: 0.8rem; max-width: 44ch; }
    .full button { font: 700 0.78rem/1 inherit; font-family: inherit; color: var(--paper); background: rgb(7 7 12 / 0.75); border: 1px solid var(--paper-dim); border-radius: var(--radius); padding: var(--space-2) var(--space-3); cursor: pointer; }
    .full button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  `,
  host: { '(document:pointerdown)': 'wake()', '(document:keydown)': 'wake()', '(document:fullscreenchange)': 'full.set(isFull())' },
})
export class App {
  protected readonly store = inject(GameStore);
  protected readonly pad = inject(PadMenu);
  /** Dev pages: ?rigs plays rigged models, ?studio is where a model gets its skeleton. */
  protected readonly page = ['studio', 'rigs'].find((p) => new URLSearchParams(location.search).has(p));
  protected readonly full = signal(false);
  protected readonly note = signal('');
  protected readonly sounding = signal(sound.enabled);

  protected wake(): void { sound.wake(); }
  protected toggleSound(e: Event): void {
    (e.currentTarget as HTMLElement).blur();
    sound.enabled = !sound.enabled;
    this.sounding.set(sound.enabled);
  }

  protected isFull(): boolean { return !!document.fullscreenElement; }
  protected async toggleFull(e: Event): Promise<void> {
    (e.currentTarget as HTMLElement).blur(); // so Space means jump, not "press this button again"
    try {
      const change = this.isFull() ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      // some embedded browsers never answer at all
      await Promise.race([change, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), 1500))]);
      this.note.set('');
    } catch {
      this.note.set(`This window can't go full screen. Open ${location.origin} in Chrome or Edge and press the button there.`);
    }
  }
}
