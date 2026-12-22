import * as THREE from 'three';
import type { AppendageMood } from './appendages';
import type { Fighter } from './fighter';
import { IMPACT } from './glass';
import { TARN_SHOUT, sound } from './sound';
import { MOON, type Stage, type Tower } from './stage';
import type { Wreckage } from './wreckage';

/** Where the camera should be. `rate` is how fast it gets there. */
export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number; rate: number; shake: number }
type Phase = 'leap' | 'bound' | 'rip' | 'turn' | 'hurl' | 'smash' | 'spring' | 'moon' | 'roof';
const LENGTH: Record<Phase, number> = { leap: 0.5, bound: 0.85, rip: 2.8, turn: 1.15, hurl: 1.42, smash: 0.9, spring: 1.15, moon: 8.5, roof: Infinity };
const NEXT: Record<Phase, Phase> = { leap: 'bound', bound: 'rip', rip: 'turn', turn: 'hurl', hurl: 'smash', smash: 'spring', spring: 'moon', moon: 'roof', roof: 'roof' };
/** Moments inside the clips of scripts/rig_tarn.py, seconds: the tower tears loose in `rip`, leaves his hands in `hurl`, his feet leave the roof in `spring`. */
const BREAK = 1.95, RELEASE = 0.95, OFF = 0.46;
/** When he strains or puts a foot down under the load. */
const HEAVES: Partial<Record<Phase, readonly number[]>> = { rip: [0.5, 0.92, 1.5], turn: [0.5, 1.08], hurl: [0.8, 1.38], spring: [OFF] };
/** How far the tower leans in his hands: [seconds, radians], - is back over his head. */
const LEAN: Partial<Record<Phase, readonly (readonly [number, number])[]>> = {
  rip: [[0, 0], [0.62, 0.015], [1.02, -0.015], [1.6, 0.02], [BREAK, 0], [2.3, -0.13], [2.8, -0.05]],
  turn: [[0, -0.05], [0.3, 0.09], [0.6, -0.08], [0.9, 0.05], [1.15, -0.1]],
  hurl: [[0, -0.1], [0.32, -0.62], [0.66, -1.32], [0.8, -1.02], [RELEASE, 0.35]],
};
/** Distance from his middle to the stone he grips, metres. */
const REACH = 0.62;
const { smoothstep, lerp, clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), W = new THREE.Vector3(), U = new THREE.Vector3(), Q = new THREE.Quaternion();

/** A smooth curve through [time, value] pairs. */
function curve(keys: readonly (readonly [number, number])[], t: number): number {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const slope = (k: number) => k <= 0 ? 0 : (keys[Math.min(k + 1, keys.length - 1)][1] - keys[k - 1][1]) / (keys[Math.min(k + 1, keys.length - 1)][0] - keys[k - 1][0]);
  const [t1, a] = keys[i], [t2, b] = keys[i + 1], h = t2 - t1, u = clamp((t - t1) / h, 0, 1);
  return (2 * u ** 3 - 3 * u * u + 1) * a + (3 * u * u - 2 * u ** 3) * b + h * ((u ** 3 - 2 * u * u + u) * slope(i) + (u ** 3 - u * u) * slope(i + 1));
}

/** The winner leaves: bounds to a tower, tears it off with his feet on the roof, hurls it into the camera so the glass breaks, then springs off and glides past the full moon. Owns the fighter and the camera from start to end. */
export class Finale {
  readonly shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 42, rate: 2.2, shake: 0 };
  private phase: Phase = 'leap';
  private t = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly tower: Tower;
  private piece: THREE.Object3D | null = null;
  /** The spot he grips, seen from the tower's tip, and which way he faced when he took hold. */
  private readonly hold = new THREE.Vector3();
  private grabYaw = 0;
  private readonly thrown = new THREE.Vector3();
  private readonly lookFrom = new THREE.Vector3();
  private readonly fall = new THREE.Vector3();
  private turn: [number, number] = [0, 0];
  /** Away from the middle of the roof, toward the tower; and along the wall. */
  private readonly out: THREE.Vector3;
  private readonly along: THREE.Vector3;
  /** Which side of him the camera stays on. */
  private readonly side: number;
  private readonly hands: THREE.Object3D[] = [];

  constructor(private readonly f: Fighter, private readonly stage: Stage, private readonly wreckage: Wreckage, camera: THREE.Vector3, private readonly breakGlass: () => void) {
    // the tower that stands nearest below the moon, so the view only has to tilt up
    const moon = Math.atan2(MOON.z, MOON.x);
    const off = (t: Tower) => { const d = Math.atan2(t.apex.z, t.apex.x) - moon; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
    this.tower = [...stage.towers].sort((a, b) => off(a) - off(b))[0];
    this.out = this.tower.apex.clone().setY(0).normalize();
    this.along = new THREE.Vector3(-this.out.z, 0, this.out.x);
    f.model.root.traverse((o) => { if (/(Left|Right)Hand$/.test(o.name)) this.hands.push(o); });
    this.side = camera.dot(this.along) < 0 ? -1 : 1;
    this.from.copy(f.pos);
    this.shot.pos.copy(camera);
    this.aim(this.tower.apex);
    f.act = { cue: { name: 'leap', time: 0, fade: 0.1 }, mood: 'flare', pitch: 0, bank: 0, glow: true };
  }

  private aim(at: THREE.Vector3): void {
    const x = at.x - this.f.pos.x, z = at.z - this.f.pos.z, l = Math.hypot(x, z);
    if (l > 0.05) this.f.face.set(x / l, z / l);
  }
  private get yaw(): number { return Math.atan2(this.f.face.x, this.f.face.y); }
  private set yaw(a: number) { this.f.face.set(Math.sin(a), Math.cos(a)); }
  /** The middle between his hands. */
  private grip(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, 0);
    for (const h of this.hands) out.add(h.getWorldPosition(W));
    return out.multiplyScalar(1 / Math.max(1, this.hands.length));
  }
  /** Turns the tower with him and leans it: 0 upright, + away from him. */
  private lean(angle: number): void {
    this.piece?.quaternion.setFromAxisAngle(W.set(this.f.face.y, 0, -this.f.face.x), angle).multiply(Q.setFromAxisAngle(UP, this.yaw - this.grabYaw));
  }
  /** A point given by how far out toward the tower, how far along the wall on the camera's side, and its height. */
  private spot(v: THREE.Vector3, out: number, along: number, y: number): THREE.Vector3 { return v.copy(this.out).multiplyScalar(out).addScaledVector(this.along, along * this.side).setY(y); }

  /** Call before the fighter is animated. */
  update(dt: number): void {
    const { f, shot } = this, act = f.act!;
    const before = this.t;
    this.t += dt;
    for (const at of HEAVES[this.phase] ?? []) if (before < at && this.t >= at) this.strain(at);
    if (this.t >= LENGTH[this.phase]) { const over = this.t - LENGTH[this.phase]; this.enter(NEXT[this.phase]); this.t = over; }
    const t = this.t, u = clamp(t / LENGTH[this.phase], 0, 1), wings = (m: AppendageMood) => { act.mood = m; };
    shot.shake = Math.max(0, shot.shake - dt * 1.5);

    switch (this.phase) {
      case 'leap':
        act.cue = { name: 'leap', time: t, fade: 0.1 };
        shot.look.copy(f.pos).setY(1.6);
        break;
      case 'bound':
        // one spring across the roof, wings held open, straight into the tower
        f.pos.lerpVectors(this.from, this.to, u).y = lerp(this.from.y, 0, u) + 4 * 2.6 * u * (1 - u);
        act.pitch = 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.15));
        wings('soar');
        act.cue = u > 0.72 ? { name: 'rip', time: 0, fade: 0.2 } : { name: 'soar', fade: 0.2 };
        this.spot(shot.pos, 4.4, 5.2, 1.5);
        shot.look.copy(f.pos).y += 1.5;
        shot.rate = 3;
        break;
      case 'rip':
        wings(t > BREAK - 0.45 && t < BREAK + 0.5 ? 'flare' : 'heave');
        act.pitch = 0;
        act.cue = { name: 'rip', time: t, fade: 0.08 };
        if (!this.piece && t >= BREAK) this.tear();
        // creeps in while he strains, then falls back to take in the whole tower
        if (this.piece) { this.spot(shot.pos, 3.4, 5.6, 1.4); shot.look.copy(f.pos).y += 2.5; shot.fov = 56; shot.rate = 4; }
        else { this.spot(shot.pos, 6.9, 4.4 - 0.7 * u, 1.45); shot.look.copy(f.pos).addScaledVector(this.out, 0.5).y += 1.5 + 0.2 * u; shot.fov = 46; shot.rate = 2.6; }
        break;
      case 'turn':
        wings('heave');
        this.yaw = lerp(this.turn[0], this.turn[1], smoothstep(u, 0, 0.95));
        act.glow = u < 0.35;                                   // the glow would shine through the tower
        act.cue = { name: 'turn', time: t, fade: 0.1 };
        this.spot(shot.pos, 2.4, 3.6 - 2 * u, 1.5);
        shot.look.copy(f.pos).y += 2.2;
        shot.fov = 56;
        shot.rate = 3;
        break;
      case 'hurl':
        wings(t < RELEASE - 0.2 ? 'heave' : 'swept');
        act.cue = { name: 'hurl', time: t, fade: 0.1 };
        // close on the wind-up, then the view flinches back from what is coming
        this.spot(shot.pos, t < 0.74 ? 2.9 : -1.6, 1.1, 1.5);
        shot.look.copy(f.pos).y += lerp(2.1, 1.7, smoothstep(t, 0.3, 0.9));
        shot.fov = 52;
        act.glow = t > 0.3 && t < RELEASE - 0.12;
        shot.rate = t < 0.74 ? 3.5 : 6;
        break;
      case 'smash':
        // he catches his balance and looks up; the stone drops away from the broken glass
        wings('heave');
        act.glow = t > 0.5;
        act.cue = { name: 'hurl', time: Math.min(2.2, LENGTH.hurl + t), fade: 0.1 };
        this.spot(shot.pos, 1.6, 0.8, 1.5);
        shot.look.copy(f.pos).y += 1.6;
        shot.rate = 2.4;
        break;
      case 'spring': {
        this.yaw = lerp(this.turn[0], this.turn[1], smoothstep(t, 0, 0.4));
        act.glow = false;
        const air = Math.max(0, t - OFF);
        f.pos.copy(this.from).addScaledVector(this.out, 4.5 * air).y += 15 * air - 3 * air * air;
        act.pitch = 0.25 * smoothstep(air, 0, 0.4);
        wings(t < OFF ? 'swept' : 'soar');
        act.cue = { name: 'spring', time: Math.min(0.95, t), fade: 0.18 };
        shot.look.copy(f.pos).y = lerp(1.7, Math.min(f.pos.y, 7), smoothstep(air, 0, 0.5));
        shot.rate = 3;
        break;
      }
      case 'moon': {
        // The show's picture: a huge moon, and wings locked wide open crossing it. He comes out of a shallow dive, banks round and rides up on the wind.
        shot.pos.y = 2.7;                                     // over the torches
        const d = V.copy(MOON).sub(shot.pos).normalize(), right = W.crossVectors(d, UP).normalize(), tilt = smoothstep(t, 0, 2);
        const k = clamp((t - 0.9) / 7.2, 0, 1), away = lerp(18, 32, k), side = lerp(0.36, -0.42, k), arc = -0.012 - 0.05 * Math.sin(Math.PI * Math.min(1, k * 1.25)) + 0.13 * k * k;
        f.pos.copy(shot.pos).addScaledVector(d, away).addScaledVector(right, side * away).y += arc * away;
        const turn = lerp(0.8, 1.7, k);                       // from flying across to flying away, so that both wings show
        f.face.set(d.x * turn - right.x, d.z * turn - right.z).normalize();
        act.pitch = lerp(1.15, 0.7, smoothstep(k, 0, 0.5));
        act.bank = 0.12 - 0.42 * Math.sin(Math.PI * clamp(k * 1.2, 0, 1));
        wings('soar');
        act.cue = { name: 'soar', fade: 0.2 };
        shot.look.copy(shot.pos).addScaledVector(d, 60).lerp(U.copy(this.lookFrom).sub(shot.pos).normalize().multiplyScalar(60).add(shot.pos), 1 - tilt);
        shot.rate = 9;
        shot.fov = lerp(50, 16.5, tilt);
        break;
      }
      case 'roof':
        shot.fov = 40;
        shot.rate = 0.7;
        this.spot(shot.pos, -7.5, 0, 4.2);
        this.spot(shot.look, 10, 0, 3);
        break;
    }
  }

  /** Call once the fighter stands in this frame's pose: the tower rests in his hands. */
  after(dt: number): void {
    const { f, piece, t } = this;
    if (this.phase === 'roof') { f.model.root.visible = false; if (piece) piece.visible = false; return; }
    if (!piece || !piece.visible) return;
    if (this.phase === 'smash' || this.phase === 'spring') {
      this.fall.y -= 16 * dt;
      piece.position.addScaledVector(this.fall, dt);
      piece.rotateX(dt * 1.2);
    } else if (this.phase === 'hurl' && t >= RELEASE) {
      const u = clamp((t - RELEASE) / (LENGTH.hurl - RELEASE), 0, 1);
      this.lean(lerp(0.35, Math.PI / 2, Math.min(1, u * 1.25)));                // the tip swings down until it comes in point first
      // tip to the spot on the lens where the glass will break
      const ahead = V.copy(this.shot.look).sub(this.shot.pos).normalize(), right = W.crossVectors(ahead, UP).normalize();
      U.copy(this.shot.pos).addScaledVector(ahead, 0.8).addScaledVector(right, IMPACT.x * 0.42).y += IMPACT.y * 0.42;
      piece.position.lerpVectors(this.thrown, U, u);
      piece.position.y += Math.sin(Math.PI * u) * 0.5;
    } else {
      f.model.root.updateWorldMatrix(true, true);
      this.lean(curve(LEAN[this.phase] ?? [[0, 0], [1, 0]], t));
      this.grip(piece.position).sub(U.copy(this.hold).applyQuaternion(piece.quaternion));
      this.thrown.copy(piece.position);
    }
  }

  private enter(p: Phase): void {
    const { f, shot, tower } = this;
    this.phase = p;
    this.from.copy(f.pos);
    const about = () => { const a = this.yaw; this.turn = [a, a + Math.PI]; };
    switch (p) {
      case 'bound':
        sound.jump();
        this.wreckage.stomp(f.pos, 0.7, false, shot.pos);
        shot.shake = 0.3;
        this.to.copy(tower.apex).setY(0).addScaledVector(this.out, -tower.radius - REACH);
        this.aim(this.to);
        break;
      case 'rip':
        this.aim(tower.apex);
        this.wreckage.stomp(f.pos, 0.6, false, shot.pos);
        sound.hit('heavy');
        this.strain(0.4);
        break;
      case 'turn':
        about();
        break;
      case 'hurl':
        sound.roar(TARN_SHOUT, 0.9);
        break;
      case 'smash':
        this.breakGlass();
        sound.crash(1.2);
        shot.shake = 1;
        this.fall.copy(this.out).multiplyScalar(2.2).setY(0.4);
        break;
      case 'spring':
        about();
        break;
      case 'moon':
        this.lookFrom.copy(shot.look);
        if (this.piece) this.piece.visible = false;
        sound.wind(7, 0.8);
        for (const m of f.model.materials) this.darken(m);     // against the disc he is nothing but a shape
    }
  }

  /** The tower comes off in his hands. */
  private tear(): void {
    const { tower } = this, foot = V.copy(tower.apex).setY(tower.cut);
    this.piece = this.stage.breakTower(tower);
    this.grabYaw = this.yaw;
    this.f.model.root.updateWorldMatrix(true, true);
    this.hold.copy(this.grip(U)).sub(tower.apex);
    this.wreckage.shatter(foot, tower.radius, 80);
    sound.crash(1.6);
    this.shot.shake = 0.9;
  }

  private darken(m: THREE.Material): void {
    const s = m as THREE.MeshStandardMaterial;
    s.color?.setRGB(0.004, 0.005, 0.012);
    if (s.isMeshStandardMaterial) { s.roughness = 1; s.metalness = 0; }
    s.fog = false;
    s.needsUpdate = true;
  }

  /** Stone gives a little, or a foot comes down under the load. */
  private strain(at: number): void {
    if (this.phase === 'rip') {
      sound.crack(0.6 + 0.35 * at);
      this.wreckage.shatter(V.copy(this.tower.apex).setY(this.tower.cut + 0.3), this.tower.radius, Math.round(8 + 12 * at));
      this.shot.shake = 0.12 + 0.15 * at;
    } else if (this.phase === 'spring') {
      sound.jump();
      sound.flap(1.4);                                          // the only one: his wings snapping open like sails
      this.wreckage.stomp(this.f.pos, 1, false, this.shot.pos);
      this.shot.shake = 0.5;
    } else {
      if (this.phase === 'hurl' && at < RELEASE) sound.rush();
      this.wreckage.stomp(this.f.pos, 0.45, false, this.shot.pos);
      this.shot.shake = 0.25;
    }
  }
}
