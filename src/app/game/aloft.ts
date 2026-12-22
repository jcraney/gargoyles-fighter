import * as THREE from 'three';
import type { Fighter } from './fighter';
import type { InputFrame } from './input';
import { ARENA_RADIUS, type Tower } from './stage';

/** How far from the stone he hangs, and how high one round of the `climb` clip takes him, for a scale-1 fighter. */
const HANG = 0.56, STRIDE = 1.0;
const CLIMB_SPEED = 5.2, SEEK_SPEED = 9.5;
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const turnBetween = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Up the towers and down on the wind. A gargoyle cannot beat its wings to rise: height is the only fuel, a dive turns it
 * into speed, pulling up turns a little of that back into height, and too slow means the nose drops.
 */
/** As high as the jets carry him. */
export const JET_CEILING = 7.5;

export class Aloft {
  /** Flight: heading (radians, 0 = +Z), speed, and how steeply the path rises. */
  yaw = 0; speed = 0; rise = 0; bank = 0;
  tower: Tower | null = null;
  private readonly out = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private hangT = 0;

  constructor(private readonly f: Fighter, private readonly towers: readonly Tower[]) {}

  /** How hard a strike lands out of the air: faster hurts more. */
  get force(): number { return clamp(this.speed / 9, 0.8, 1.7); }

  /** Sets off for the nearest tower. False when there is nothing tall enough. */
  seek(): boolean {
    const p = this.f.pos;
    this.tower = [...this.towers].sort((a, b) => Math.hypot(a.apex.x - p.x, a.apex.z - p.z) - Math.hypot(b.apex.x - p.x, b.apex.z - p.z))[0] ?? null;
    if (this.tower) this.out.copy(this.tower.apex).setY(0).normalize();
    return !!this.tower;
  }
  /** One frame of running to the foot of the tower. True once he is there. */
  approach(): boolean {
    const f = this.f;
    this.at(0, this.spot).sub(f.pos).setY(0);
    const d = this.spot.length(), v = SEEK_SPEED * f.def.stats.speed;
    if (d < 0.3) { this.hangT = 0; f.vel.set(0, 0, 0); return true; }
    this.spot.divideScalar(d);
    f.face.set(this.spot.x, this.spot.z);
    f.vel.set(this.spot.x * v, 0, this.spot.z * v);
    return false;
  }
  /** Where his feet are, `y` up the tower. */
  private at(y: number, v: THREE.Vector3): THREE.Vector3 {
    const s = this.f.def.scale;
    // hands and feet are apart: stay clear of whichever part of the stone sticks out furthest
    const r = Math.min(this.surface(y + 0.3 * s), this.surface(y + 1.1 * s), this.surface(y + 2 * s) + 0.25);
    return v.copy(this.out).multiplyScalar(r - HANG * s).setY(y);
  }
  private surface(y: number): number {
    const t = this.tower!, i = clamp(y / t.step, 0, t.face.length - 1), a = Math.floor(i);
    return lerp(t.face[a], t.face[Math.min(a + 1, t.face.length - 1)], i - a);
  }
  get climbTime(): number { return (this.f.pos.y / (STRIDE * this.f.def.scale)) % 1; }

  /** How far the stone leans back where he is: he leans with it up the pointed roof. */
  get slope(): number { const y = this.f.pos.y; return this.tower ? clamp(Math.atan(this.surface(y + 1.6) - this.surface(y + 0.4)) , 0, 0.8) : 0; }

  /** Returns 'top' on the point, 'off' when he lets go. */
  climb(dt: number, inp: InputFrame): 'top' | 'off' | null {
    const f = this.f, top = this.tower!.apex.y - 0.3;
    f.vel.set(0, 0, 0);
    f.face.set(this.out.x, this.out.z);
    if (inp.climb) { f.pos.y += CLIMB_SPEED * f.def.stats.speed * dt; this.hangT = 0; } else this.hangT += dt;
    if (inp.jumpP || this.hangT > 2.5) return 'off';
    if (f.pos.y >= top - 1.2 * f.def.scale) return 'top';
    f.pos.lerp(this.at(f.pos.y, this.spot), 1 - Math.exp(-dt * 14));
    return null;
  }
  /** Settles on the very point of the tower. */
  perch(dt: number): void {
    const t = this.tower!.apex;
    this.f.vel.set(0, 0, 0);
    this.f.pos.lerp(this.spot.set(t.x, t.y - 0.3, t.z), 1 - Math.exp(-dt * 9));
  }

  launch(speed: number, rise: number, yaw = Math.atan2(this.f.face.x, this.f.face.y)): void { this.yaw = yaw; this.speed = speed; this.rise = rise; this.bank = 0; }

  /** One frame on the wind. `aim`: a strike is under way, so he steers for the opponent; `drop`: wings shut. */
  glide(dt: number, inp: InputFrame, opp: Fighter, right: THREE.Vector3, aim: boolean, drop: boolean): void {
    const f = this.f, p = f.pos, dx = opp.pos.x - p.x, dz = opp.pos.z - p.z, flat = Math.hypot(dx, dz);
    let want = this.yaw;
    if (inp.mx !== 0 && !aim) want = Math.atan2(right.x * inp.mx, right.z * inp.mx);
    else if (flat > 1.6) want = Math.atan2(dx, dz);
    const r = Math.hypot(p.x, p.z), outward = (p.x * Math.sin(this.yaw) + p.z * Math.cos(this.yaw)) / Math.max(r, 0.01);
    if (r > ARENA_RADIUS - 2.5 && outward > 0) want = Math.atan2(-p.x, -p.z);      // no further than the walls: come about
    const rate = (r > ARENA_RADIUS - 2.5 ? 5 : aim ? 3.6 : 2.7) * dt, turn = clamp(turnBetween(this.yaw, want), -rate, rate);
    this.yaw += turn;
    this.bank += (clamp((-turn / Math.max(dt, 1e-3)) * 0.3, -0.95, 0.95) - this.bank) * (1 - Math.exp(-dt * 7));

    let path = inp.my > 0 ? -0.75 : inp.my < 0 ? 0.42 : inp.jump ? -0.05 : -0.17;
    if (aim && flat < 6.5) path = Math.max(-1.1, Math.atan2(opp.pos.y - 0.2 - p.y, Math.max(flat - 1.1, 0.5)));     // down to where hands and feet can reach
    if (drop) path = -1.15;
    if (f.jetting) {
      // under power he goes where he points, up as fast as down
      if (!aim && !drop) { path = inp.my > 0 ? -0.6 : inp.my < 0 || inp.jump ? 0.6 : 0; if (p.y < 1.2) path = Math.max(path, 0.2); if (p.y > JET_CEILING) path = Math.min(path, -0.1); }
      this.rise += (path - this.rise) * (1 - Math.exp(-dt * (drop || aim ? 11 : 5)));
      this.speed += ((drop ? 20 : 14.5) - this.speed) * (1 - Math.exp(-dt * 2.4));
      const flatSpeed = Math.cos(this.rise) * this.speed;
      f.vel.set(Math.sin(this.yaw) * flatSpeed, Math.sin(this.rise) * this.speed, Math.cos(this.yaw) * flatSpeed);
      f.face.set(Math.sin(this.yaw), Math.cos(this.yaw));
      return;
    }
    if (this.speed < 5.5) path = Math.min(path, -0.35);                              // stalled
    this.rise += (path - this.rise) * (1 - Math.exp(-dt * (drop ? 9 : aim ? 11 : 4.5)));
    this.speed = clamp(this.speed + (-Math.sin(this.rise) * (drop ? 26 : 13) - 0.012 * this.speed * this.speed) * dt, 4, 21);
    const c = Math.cos(this.rise) * this.speed;
    f.vel.set(Math.sin(this.yaw) * c, Math.sin(this.rise) * this.speed - 0.35, Math.cos(this.yaw) * c);
    f.face.set(Math.sin(this.yaw), Math.cos(this.yaw));
  }
  /** How far the body leans forward along the glide path: flat on the wind, head down in a dive. */
  get pitch(): number { return 1.22 - this.rise * 0.9; }
}
