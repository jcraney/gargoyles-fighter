import { Service, signal } from '@angular/core';
import { MatchMode } from './game/engine';
import type { NetSession } from './game/net';

export interface MatchSetup { p1: string; p2: string; mode: MatchMode; /** Online: the line to the other player, and the how-manieth match with them this is. */ net?: NetSession; n?: number }

/** Which screen is showing and what match was picked. */
@Service()
export class GameStore {
  readonly match = signal<MatchSetup | null>(null);

  start(setup: MatchSetup): void { this.match.set(setup); }
  backToSelect(): void { this.match.set(null); }
}
