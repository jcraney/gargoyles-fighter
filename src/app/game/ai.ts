import * as THREE from 'three';
import { Fighter } from './fighter';
import { InputFrame, neutralInput } from './input';

/** Small reactive CPU opponent. It emits the same InputFrame a keyboard would. */
export class CpuBrain {
  private wait = 0.4;
  private mx = 0;
  private blockT = 0;
  private jumpT = 0;
  private climbing = false;
  /** Jets: how much longer to keep flying forward. */
  private fly = 0;

  constructor(private readonly level = 0.6) {}

  think(dt: number, me: Fighter, opp: Fighter, right: THREE.Vector3): InputFrame {
    const out = neutralInput();
    this.wait -= dt; this.blockT -= dt; this.jumpT -= dt;
    out.mx = this.mx;
    out.block = this.blockT > 0;
    out.jump = this.jumpT > 0;
    // keys that have to stay down
    if (this.climbing && (me.state === 'seek' || me.state === 'climb')) out.climb = true;
    if (me.state === 'run' || (me.jetting && me.state === 'glide' && this.fly > 0)) out.dashH = true;
    this.fly -= dt;
    if (this.wait > 0) return out;
    this.wait = 0.09 + Math.random() * 0.16 * (1.5 - this.level);

    const dx = opp.pos.x - me.pos.x, dz = opp.pos.z - me.pos.z;
    const dist = Math.hypot(dx, dz);
    const toward = Math.sign(dx * right.x + dz * right.z) || 1;
    const r = Math.random();
    const canSpecial = me.energy >= me.specialCost;
    const projectile = me.def.special.kind === 'projectile' || me.def.special.kind === 'toss';
    this.mx = 0;

    if (me.state === 'seek' || me.state === 'climb') return out;
    this.climbing = false;
    if (me.state === 'spool') { out.mx = 0; return out; }
    if (me.state === 'jet') {
      // shoots from up there, circles, dives in, and comes down before the tank is dry
      this.mx = dist > 6 ? toward : dist < 3 ? -toward : 0;
      const up = me.stateT > 0.9;
      if (r < 0.12) out.shoot = true;
      else if (r < 0.15 && canSpecial) out.special = true;
      else if (r < 0.2 && up && dist < 7) { if (r < 0.175) out.light = true; else out.heavy = true; }
      else if (r > 0.2 && r < 0.25 && up) { out.dash = out.dashH = true; this.fly = 0.7 + Math.random(); }
      else if (r > 0.25 && r < 0.45 && me.pos.y < 3) this.jumpT = 0.4;
      else if (r > 0.99 || me.fuel < 2) out.climbP = true;
      out.mx = this.mx;
      return out;
    }
    if (me.state === 'perch') { this.mx = 0; out.mx = 0; if (r < 0.2) out.jumpP = true; return out; }
    if (me.state === 'glide') {
      this.mx = out.mx = 0;
      const over = me.pos.y - opp.pos.y;
      if (dist < 4.2 && over < 3) { if (r < 0.32) out.light = true; else if (r < 0.62) out.heavy = true; else if (r < 0.75) { out.heavy = true; out.my = -1; } else if (r < 0.9) out.dash = true; }
      else if (dist < 4.5 && r < 0.4) out.block = true;                // high above: wings shut, fists first
      return out;
    }
    if (me.def.gadgets && me.state !== 'attack' && opp.state !== 'ko' && opp.state !== 'down' && opp.state !== 'launched') {
      const use = (k: 'light' | 'heavy' | 'shoot'): InputFrame => { out.block = true; out[k] = true; this.mx = out.mx = 0; return out; };
      const near = me.reach * 1.6 + opp.radius, far = dist > 4.2, open = opp.dazed <= 0 && opp.shocked <= 0;
      const wave = me.ready('shoot');
      if (open && dist < near && r < 0.22 && me.ready('heavy') === 'taser') return use('heavy');
      if (open && dist < 5 && r < 0.2 && wave === 'sonic') return use('shoot');
      if (dist < 3 && r < 0.12 && me.ready('light') === 'gas') return use('light');
      if (far && r < 0.14 && wave === 'wrist' && !opp.low) return use('shoot');
    }
    // out of the gas
    if (me.choking > 0 && me.state !== 'attack' && r < 0.5) { out.sideP = Math.random() < 0.5 ? -1 : 1; return out; }
    if (me.canFire && dist > 4.2 && !opp.low && opp.state !== 'ko' && opp.state !== 'down' && r < 0.3) { out.shoot = true; return out; }
    if (opp.state === 'down' && dist > 2 && Math.random() < 0.06) { out.taunt = true; return out; }
    if (me.state === 'taunt') return out;
    if (me.def.jets && me.onGround && me.fuel > 7 && dist > 2.6 && opp.state !== 'ko' && r > 0.92) { out.climbP = true; this.mx = out.mx = 0; return out; }
    if (me.def.companion && dist > 2.5 && r < 0.12) { out.climbP = true; return out; }
    if (me.wild && dist > 4.2 && opp.state !== 'ko' && Math.random() < 0.05) { this.climbing = true; out.climb = true; this.mx = out.mx = 0; return out; }
    if (me.state === 'attack') { if (r < 0.45 + 0.2 * this.level) out.light = true; else if (r < 0.66 + 0.2 * this.level) out.heavy = true; return out; }
    if (opp.state === 'ko' || opp.state === 'down') { this.mx = dist > 2.6 ? toward : 0; return out; }

    const threatened = opp.attacking && dist < 3.2;
    if (threatened && r < this.level * 0.75) {
      if (Math.random() < 0.72) this.blockT = 0.35; else out.sideP = Math.random() < 0.5 ? -1 : 1;
    } else if (dist > 5) {
      this.mx = toward;
      if (canSpecial && projectile && r < 0.3) out.special = true;
      else if (canSpecial && !projectile && dist < 7.5 && r < 0.16) out.special = true;
      else if (r > 0.86) { out.dash = true; out.dashH = true; }
    } else if (dist > me.reach * 1.6 + opp.radius) {
      this.mx = toward;
      if (r < 0.07) { out.jumpP = true; this.jumpT = 0.5; }
      else if (r < 0.16) out.dash = true;
      else if (canSpecial && r < 0.26) out.special = true;
    } else if (r < 0.48) out.light = true;
    else if (r < 0.68) out.heavy = true;
    else if (r < 0.76 && canSpecial) out.special = true;
    else if (r < 0.85) out.sideP = Math.random() < 0.5 ? -1 : 1;
    else if (r < 0.93) this.blockT = 0.3;
    else this.mx = -toward;
    out.mx = this.mx;
    out.block = this.blockT > 0;
    return out;
  }
}
