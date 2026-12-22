import * as THREE from 'three';
import type { BarrageHost } from './barrage';
import { MOVES, type Fighter } from './fighter';
import { shotMesh } from './ranged';
import { WRIST_LASER } from './roster';
import { sound } from './sound';
import type { Tower } from './stage';
import type { Wreckage } from './wreckage';

/** A burst from the wrist, a sprint, a throw. All in seconds from the first hit. */
const SHOTS = 16, GAP = 0.11, FIRE_AT = 0.42;
const DASH_AT = FIRE_AT + SHOTS * GAP + 0.22, GRAB_AT = DASH_AT + 0.36;
/** Inside the `toss` clip of scripts/styles/upright.py: hands close, feet start to turn, they let go. */
const HELD = 0.14, SWING = 0.28, LET_GO = 0.92, TOSS = 1.25;
const THROW_AT = GRAB_AT + LET_GO, HIT_AT = THROW_AT + 0.42, SLIDE_AT = HIT_AT + 0.75, DOWN_AT = SLIDE_AT + 0.62;
/** How far apart they stand while he fires, and how high up the tower the body hits. */
const RANGE = 5.6, HEIGHT = 3.4, FLOOR = 8.4;
const lerp = THREE.MathUtils.lerp, step = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const W = new THREE.Vector3();

interface Bolt { mesh: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number }

/** Coyote's special: a long burst from the wrist laser, a dash, and the opponent goes into a castle tower hard enough to crack it. Holds both fighters until it is over. */
export class TowerToss {
  t = 0;
  over = false;
  gone = false;
  readonly shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), rate: 6 };
  private shots = 0;
  private struckAt = 0;
  private held = false; private thrown = false; private crashed = false; private dashed = false;
  private readonly dir = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly aStart = new THREE.Vector3();
  private readonly vStart = new THREE.Vector3();
  private readonly vFire = new THREE.Vector3();
  private readonly aFire = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  /** Where the body meets the stone, where it lands, and the way out from the middle of the roof to the tower. */
  private readonly wall = new THREE.Vector3();
  private readonly floor = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private turn = 0; private yaw = 0;
  private readonly bolts: Bolt[] = [];

  constructor(private readonly a: Fighter, private readonly v: Fighter, private readonly host: BarrageHost, private readonly tower: Tower, private readonly wreckage: Wreckage, camera: THREE.Vector3) {
    this.dir.copy(v.pos).sub(a.pos).setY(0);
    if (this.dir.lengthSq() < 1e-4) this.dir.set(a.face.x, 0, a.face.y);
    this.dir.normalize();
    this.side.set(-this.dir.z, 0, this.dir.x);
    if (this.side.dot(W.copy(camera).sub(a.pos)) < 0) this.side.negate();
    this.aStart.copy(a.pos); this.vStart.copy(v.pos);
    // room to shoot: both slide apart, staying on the roof
    const mid = a.pos.clone().add(v.pos).multiplyScalar(0.5).setY(0), half = RANGE / 2;
    const most = Math.max(0, FLOOR - half);
    if (mid.length() > most) mid.setLength(most);
    this.aFire.copy(mid).addScaledVector(this.dir, -half); this.vFire.copy(mid).addScaledVector(this.dir, half);
    for (const f of [a, v]) { f.vel.set(0, 0, 0); f.move = null; f.onGround = true; }
    a.face.set(this.dir.x, this.dir.z); v.face.set(-this.dir.x, -this.dir.z);
    this.out.copy(tower.apex).setY(0).normalize();
    this.across.set(-this.out.z, 0, this.out.x);
    if (this.across.dot(W.copy(camera)) < 0) this.across.negate();
    const face = tower.face[Math.min(tower.face.length - 1, Math.round(HEIGHT / tower.step))];
    this.wall.copy(this.out).multiplyScalar(face).setY(HEIGHT);
    this.floor.copy(this.out).multiplyScalar(FLOOR);
    a.act = { cue: { name: 'shoot', time: 0.17, fade: 0.12 }, mood: 'alert', pitch: 0, bank: 0, glow: false };
    v.act = { cue: { name: 'hit', time: 0.08, fade: 0.05 }, mood: 'flare', pitch: 0, bank: 0, glow: false };
    this.shot.pos.copy(camera);
  }

  update(dt: number): void {
    this.t += dt;
    if (!this.over) this.play();
    this.fly(dt);
    if (this.over && !this.bolts.length) this.gone = true;
  }

  private play(): void {
    const { a, v, t } = this;
    if (t < DASH_AT) this.burst(t);
    else if (t < GRAB_AT) this.dash((t - DASH_AT) / (GRAB_AT - DASH_AT));
    else if (t < THROW_AT) this.swing(t - GRAB_AT);
    else this.land(t);
    if (t < DOWN_AT) return;
    a.act = v.act = null;
    this.over = true;
    a.stateT = 0;
    // the last of it goes with the drop back onto the roof
    a.face.set(-this.across.x, -this.across.z);
    this.host.finish(MOVES.tower);
    a.face.set(v.pos.x - a.pos.x, v.pos.z - a.pos.z).normalize();
  }

  private burst(t: number): void {
    const { a, v, shot } = this, act = a.act!, vic = v.act!, u = 1 - (1 - Math.min(1, t / 0.36)) ** 2, since = t - FIRE_AT;
    a.pos.lerpVectors(this.aStart, this.aFire, u).setY(this.aStart.y * (1 - u));
    v.pos.lerpVectors(this.vStart, this.vFire, u).setY(this.vStart.y * (1 - u)).addScaledVector(this.dir, 0.5 * step(since, 0, SHOTS * GAP));
    while (this.shots < SHOTS && since >= this.shots * GAP) this.fire(this.shots++);
    act.cue = { name: 'shoot', time: since > 0 && since < SHOTS * GAP ? since % GAP : 0.17, fade: 0.12 };
    vic.cue = { name: 'hit', time: t - this.struckAt < 0.12 ? 0.05 + (t - this.struckAt) * 0.7 : 0.15, fade: 0.05 };
    // past his shoulder first, then low beside the one being shot
    const k = step(since, SHOTS * GAP * 0.42, SHOTS * GAP * 0.62);
    shot.look.copy(a.pos).lerp(v.pos, lerp(0.62, 0.8, k)).setY(1.45);
    shot.pos.copy(a.pos).addScaledVector(this.dir, lerp(-2.3, 1.6, k)).addScaledVector(this.side, lerp(1.7, 4.2, k)).setY(lerp(2.25, 1.2, k));
    shot.rate = 6;
  }

  private fire(i: number): void {
    const mesh = shotMesh(WRIST_LASER), from = this.host.muzzle(mesh.position) ? mesh.position.clone() : mesh.position.copy(this.a.pos).addScaledVector(this.dir, 0.9).setY(1.6 * this.a.def.scale).clone();
    const to = this.v.pos.clone().addScaledVector(this.dir, -this.v.radius * 0.7).addScaledVector(this.side, 0.3 * Math.sin(i * 2.4)).setY((0.95 + 0.85 * ((i * 5) % 8) / 8) * this.v.def.scale);
    mesh.lookAt(to);
    this.host.scene.add(mesh);
    this.bolts.push({ mesh, from, to, t: 0, dur: Math.max(0.04, from.distanceTo(to) / WRIST_LASER.speed) });
    sound.fire('laser', 0);
  }
  private fly(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      b.mesh.position.lerpVectors(b.from, b.to, Math.min(1, b.t / b.dur));
      if (b.t < b.dur) continue;
      this.bolts.splice(i, 1);
      this.host.scene.remove(b.mesh);
      b.mesh.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      if (this.over) continue;
      this.struckAt = this.t;
      this.a.combo++; this.a.comboT = 2.2;
      this.host.hurt(this.v, { ...MOVES.bolt, dmg: 8 }, b.to, true);
      this.host.shake(0.07);
    }
  }

  private dash(u: number): void {
    const { a, v, shot } = this;
    if (!this.dashed) { this.dashed = true; sound.rush(0); }
    const near = W.copy(v.pos).addScaledVector(this.dir, -this.gap);
    a.pos.lerpVectors(this.aFire, near, u * u * (1.6 - 0.6 * u));
    a.act!.cue = { name: 'dash', time: Math.min(0.18, u * 0.3), fade: 0.05 };
    v.act!.cue = { name: 'hit', time: 0.16, fade: 0.1 };
    shot.look.copy(a.pos).lerp(v.pos, 0.6).setY(1.4);
    shot.pos.copy(v.pos).addScaledVector(this.dir, 0.6).addScaledVector(this.side, 4.6).setY(1.25);
    shot.rate = 8;
  }
  private get gap(): number { return this.a.radius + this.v.radius + 0.12; }

  /** Once round and on to the tower, faster and faster. */
  private swing(k: number): void {
    const { a, v, shot } = this;
    if (!this.held) {
      this.held = true;
      this.yaw = Math.atan2(this.dir.x, this.dir.z);
      const aim = Math.atan2(this.wall.x - a.pos.x, this.wall.z - a.pos.z);
      this.turn = Math.PI * 2 + Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw));
      this.host.hurt(v, { ...MOVES.heavy, dmg: 15 }, W.copy(v.pos).setY(1.4), true);
      this.host.shake(0.25);
    }
    const u = clamp((k - SWING) / (LET_GO - SWING), 0, 1), yaw = this.yaw + this.turn * u ** 1.7, lift = step(k, HELD, SWING + 0.12);
    a.face.set(Math.sin(yaw), Math.cos(yaw));
    a.act!.cue = { name: 'toss', time: k, fade: 0.05 };
    v.pos.copy(a.pos).add(W.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(this.gap + 0.25 * u)).setY(0.55 * lift + 0.35 * u);
    v.face.set(-Math.sin(yaw), -Math.cos(yaw));
    v.act!.cue = { name: lift > 0.2 ? 'launched' : 'hit', time: lift > 0.2 ? 0.16 : 0.12, fade: 0.1 };
    // the camera backs off to the far side, so the throw goes away from it into the tower
    const s = step(k, HELD, LET_GO * 0.85);
    shot.look.copy(a.pos).setY(1.5);
    shot.pos.copy(a.pos).addScaledVector(this.out, -4.6 * s).addScaledVector(this.across, 2.6 * s).addScaledVector(this.side, 4.4 * (1 - s)).setY(lerp(1.3, 1.7, s));
    shot.rate = 7;
  }

  private land(t: number): void {
    const { a, v, shot } = this, k = t - THROW_AT;
    if (!this.thrown) { this.thrown = true; this.from.copy(v.pos); sound.dash(0); }
    const body = this.v.radius * 0.75;
    // he turns his back on it and looks at his watch
    const clip = GRAB_AT + TOSS;
    if (t < clip || !a.model.clips?.has('emote')) a.act!.cue = { name: 'toss', time: t - GRAB_AT, fade: 0.08 };
    else a.act!.cue = { name: 'emote', time: (t - clip) * 1.1, fade: 0.2 };
    if (t < HIT_AT) {
      const u = k / (HIT_AT - THROW_AT);
      v.pos.lerpVectors(this.from, this.wall, u).setY(lerp(this.from.y, HEIGHT - 1, u) + 1.5 * 4 * 0.25 * u * (1 - u)).addScaledVector(this.out, -body * u);
      v.act!.cue = { name: 'launched', time: 0.16 + k, fade: 0.05 };
    } else if (t < DOWN_AT) {
      if (!this.crashed) {
        this.crashed = true;
        this.host.hurt(v, { ...MOVES.heavy, dmg: 60 }, W.copy(this.wall), true);
        this.wreckage.crackTower(this.tower, HEIGHT);
        this.host.shake(0.6);
        sound.crash(1.5); sound.crack(1.2);
      }
      // stuck in the dent for a moment, then down the wall
      const f = clamp((t - SLIDE_AT) / (DOWN_AT - SLIDE_AT), 0, 1), slip = 0.25 * step(t, HIT_AT + 0.3, SLIDE_AT);
      v.pos.copy(this.wall).addScaledVector(this.out, -body).setY((HEIGHT - 1 - slip) * (1 - f * f));
      const r = Math.hypot(v.pos.x, v.pos.z);
      v.pos.addScaledVector(this.out, Math.min(0, FLOOR - r) * Math.min(1, f * 1.6));
      v.act!.cue = f > 0.05 ? { name: 'launched', time: 0.5, fade: 0.2 } : { name: 'hit', time: 0.14, fade: 0.06 };
    }
    // behind him while it flies, then close on the wall, with him in front of the picture
    const near = step(t, HIT_AT - 0.12, HIT_AT + 0.35), back = step(t, SLIDE_AT - 0.1, DOWN_AT);
    W.copy(a.pos).lerp(this.wall, 0.62).setY(0);
    shot.look.copy(this.wall).setY(lerp(2.1, HEIGHT - 0.5, near)).lerp(W.copy(a.pos).lerp(this.floor, 0.6).setY(1.4), back);
    shot.pos.copy(this.wall).addScaledVector(this.out, lerp(-9.5, -5.6, near)).addScaledVector(this.across, lerp(2.6, 3.2, near)).setY(lerp(1.7, 2.6, near));
    shot.pos.lerp(W.copy(a.pos).addScaledVector(this.out, -4.4).addScaledVector(this.across, 3.2).setY(1.7), back);
    shot.rate = 7;
  }
}

/** The tower a throw goes to: far enough off for a proper flight, and not the one behind the camera. */
export function pickTower(towers: readonly Tower[], from: THREE.Vector3, camera: THREE.Vector3): Tower {
  const view = from.clone().sub(camera).setY(0).normalize();
  const worth = (t: Tower): number => { W.copy(t.apex).sub(from).setY(0); const far = W.length(); return W.normalize().dot(view) - (far < 6 ? 0.8 : 0) - far * 0.02; };
  return [...towers].sort((a, b) => worth(b) - worth(a))[0];
}
