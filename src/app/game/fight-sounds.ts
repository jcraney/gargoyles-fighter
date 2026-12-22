import type { Fighter, FighterState, MoveDef } from './fighter';
import { TARN_SHOUT, growl, sound, type JetSound, type Voice } from './sound';

interface Memory { state: FighterState; move: MoveDef | null; t: number; swung: boolean; step: number; hovering: boolean; fell: boolean }

/** Listens to what the fighters do and makes the matching noise, so gameplay code stays free of it. */
export class FightSounds {
  private readonly memory: Memory[] = [];
  private readonly voices: (Voice | null)[] = [];
  private readonly engines: (JetSound | null)[] = [];
  private tick = 0;

  constructor(private readonly fighters: readonly Fighter[]) {
    for (const f of fighters) {
      this.memory.push({ state: f.state, move: null, t: 0, swung: true, step: 0, hovering: false, fell: false });
      const v = f.def.id === 'tarn' ? TARN_SHOUT : f.def.wings !== 'none' ? growl(f.def.scale) : null;
      this.voices.push(v);
      this.engines.push(f.def.jets ? sound.jets() : null);
      if (v) sound.prepare(v);
    }
  }

  /** `pan` tells how far left (-1) or right (1) each fighter is on screen. */
  update(dt: number, pan: (f: Fighter) => number): void {
    const beat = (this.tick += dt) > 0.05;
    if (beat) this.tick = 0;
    this.fighters.forEach((f, i) => {
      if (beat) this.engines[i]?.set(f.thrust, pan(f));
      const m = this.memory[i], p = pan(f), weight = f.def.scale * f.def.build.width, wings = f.def.wings === 'bat';
      if (f.state !== m.state || f.stateT < m.t) this.changed(f, m, i, p, weight);
      if (f.state === 'ko' && f.onGround && !m.fell) { m.fell = true; sound.land(1.5 * weight, p); }
      if (f.state === 'attack' && f.move && !m.swung && f.stateT >= f.move.startup * 0.7) {
        m.swung = true;
        if (f.move.id === 'shot') sound.shot(p); else sound.swing(f.move.kind, p);
      }
      // quicker feet on the run, claws on stone, four paws at a gallop
      const pace = { run: 0.2, prowl: 0.17, seek: 0.12, climb: 0.13 }[f.state as string];
      if (pace && (f.state === 'climb' || Math.hypot(f.vel.x, f.vel.z) > 0.5) && (m.step -= dt) <= 0) { m.step = pace; sound.foot(weight * 0.8, p); if (f.state === 'climb') sound.swing('light', p); }
      if (f.state === 'glide' && !f.jetting && m.state !== 'glide' && m.state !== 'attack') sound.wind(1.6, 0.8, p);
      if (f.state === 'walk' && (m.step -= dt * f.def.stats.speed) <= 0) { m.step = 0.27; sound.foot(weight, p); }
      if (f.hovering && !m.hovering && wings) { if (f.def.jets) sound.ignite(p); else sound.wind(0.9, 0.4, p); }
      m.hovering = f.hovering;
      m.state = f.state; m.t = f.stateT; m.move = f.move;
    });
  }

  private changed(f: Fighter, m: Memory, i: number, p: number, weight: number): void {
    switch (f.state) {
      case 'chase': case 'dash': sound.dash(p); if (f.def.jets) sound.ignite(p); break;
      case 'spool': sound.lock(p); break;
      case 'jet': if (m.state === 'spool' || m.state === 'air') sound.ignite(p); if (m.state === 'air') sound.lock(p); break;
      case 'glide': if (f.jetting && m.state === 'jet') sound.ignite(p); break;
      case 'step': sound.swing('light', p); break;
      case 'down': sound.land(1.3 * weight, p); break;
      case 'air':
        if (m.state !== 'attack' && f.vel.y > 5) { sound.jump(p); if (f.def.wings === 'bat' && !f.def.jets) sound.flap(0.7, 0.45, p); }
        break;
      case 'idle':
        if (m.state === 'air' || m.state === 'jet' || (m.state === 'attack' && m.move?.id === 'air')) sound.land(0.7 * weight, p);
        break;
      case 'attack': {
        m.swung = false;
        const v = this.voices[i];
        if (f.move?.kind === 'special' && v) sound.roar(v, 0.75, p);
      }
    }
    m.step = 0.1;
  }
}
