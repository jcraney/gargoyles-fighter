import * as THREE from 'three';
import { glidePose, type BirdPose } from './bird';
import { loadBird } from './prop';
import type { Fighter } from './fighter';

const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), O = new THREE.Vector3(), AIM = new THREE.Vector3();
/** Seconds between two attacks. */
const REST = 6;
/** Radius and height of the circle it soars over its owner, and how far before the target it throws its feet forward. */
const CIRCLE = 3.4, HEIGHT = 4.5, FLARE = 3.2;
const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
type Mode = 'soar' | 'stoop' | 'strike' | 'climb';

/**
 * The Hunter's robot falcon, flying the way a hawk does: it soars in circles on still wings with a few beats now and then, and on command
 * rolls over, folds its wings and drops, brakes at the last moment with everything spread, hits feet first and beats its way back up.
 */
export class Falcon {
  readonly root = new THREE.Group();
  /** Turned with the flight path; the body bobs inside it with every beat. */
  private readonly body = new THREE.Group();
  private bend: ((p: BirdPose) => void) | null = null;
  private readonly pose = glidePose();
  private readonly vel = new THREE.Vector3(0, 0, 4);
  private mode: Mode = 'soar';
  private t = 0;
  private modeT = 0;
  private wait = 2;
  /** Where the wings are in a beat (radians; they come down while the sine is positive), how strongly they beat, and how fast it flies. */
  private beat = 0; private effort = 0; private speed = 4;
  private yaw = 0; private bank = 0; private nose = 0;

  constructor(scene: THREE.Scene, private readonly owner: Fighter) {
    this.root.position.copy(owner.pos).add(O.set(0, 6, -2));
    this.root.add(this.body);
    scene.add(this.root);
    void loadBird('falcon', 1.5).then(({ model, bend }) => { this.body.add(model); this.bend = bend; });
  }
  get ready(): boolean { return this.mode === 'soar' && this.wait <= 0; }
  attack(): boolean {
    if (!this.ready) return false;
    this.go('stoop');
    return true;
  }
  private go(m: Mode): void { this.mode = m; this.modeT = 0; }

  /** Returns true in the frame it strikes the target. */
  update(dt: number, target: Fighter): boolean {
    this.t += dt; this.modeT += dt; this.wait -= dt;
    const p = this.root.position, own = this.owner.pos;
    let want = 5, turn = 2.4, struck = false, beats = 0, near = 0;
    if (this.mode === 'stoop') {
      AIM.copy(target.pos).setY(target.pos.y + 1.75 * target.def.scale);
      const d = p.distanceTo(AIM);
      near = 1 - clamp((d - 0.9) / (FLARE - 0.9), 0, 1);
      // tips over for a moment before it falls, gathers speed all the way, brakes just before
      want = this.modeT < 0.16 ? 6 : 19 - 5 * near; turn = this.modeT < 0.16 ? 5 : 11;
      if (d < 0.8) { struck = target.hittable; this.go('strike'); this.wait = REST; }
      else if (this.modeT > 2) { this.go('climb'); this.wait = REST * 0.5; }
    } else if (this.mode === 'strike') {
      // hangs over them on beating wings with its claws in, then kicks off
      AIM.copy(target.pos).setY(target.pos.y + 2.15 * target.def.scale); want = 2.2; turn = 12; beats = 1;
      if (this.modeT > 0.34) this.go('climb');
    } else if (this.mode === 'climb') {
      // straight on past the target first, then round in a wide turn
      AIM.copy(p).add(O.copy(this.vel).setY(0).normalize().multiplyScalar(3)).setY(p.y + 3.2).lerp(O.copy(own).setY(own.y + HEIGHT + 1), clamp(this.modeT / 1.4, 0, 1));
      want = 7; turn = 3; beats = 1;
      if (this.modeT > 1.6 || p.y > own.y + HEIGHT) this.go('soar');
    } else {
      // a point running ahead of it round the circle
      const a = Math.atan2(p.z - own.z, p.x - own.x) + 0.75, r = CIRCLE + 0.5 * Math.sin(this.t * 0.37);
      AIM.set(own.x + Math.cos(a) * r, own.y + HEIGHT + 0.35 * Math.sin(this.t * 0.6), own.z + Math.sin(a) * r);
      want = 4.4 + clamp(p.distanceTo(AIM) - 3, 0, 5);
      // three or four beats, then a long glide; more when it has to climb
      beats = this.t % 5.2 < 1.15 || AIM.y - p.y > 0.7 ? 0.62 : 0;
    }
    const falling = this.mode === 'stoop';
    this.speed = damp(this.speed, want, falling ? 3.6 : 2.6, dt);
    if (this.mode === 'strike') this.speed = Math.min(this.speed, 5);
    O.copy(AIM).sub(p).normalize().multiplyScalar(this.speed);
    this.vel.lerp(O, 1 - Math.exp(-dt * turn));
    p.addScaledVector(this.vel, dt);
    if (p.y < 0.6) p.y = 0.6;

    this.wings(dt, beats, falling, near);

    // along the path, but never nose up like a rocket: a bird climbs on its wings
    const flat = Math.hypot(this.vel.x, this.vel.z), yaw = flat > 0.4 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw;
    const swing = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)), rate = dt > 1e-4 ? clamp(swing / dt, -5, 5) : 0;
    this.yaw += swing * (this.mode === 'strike' ? 1 - Math.exp(-dt * 4) : 1);
    // the bank that carries this turn; it rolls right over as it tips into the drop
    const tip = falling ? 0.9 * Math.sin(Math.PI * clamp(this.modeT / 0.4, 0, 1)) : 0;
    this.bank = damp(this.bank, clamp(-Math.atan((rate * this.speed) / 9.8), -1.1, 1.1) * (falling ? 0.3 : 1) - tip, 6, dt);
    const slope = Math.atan2(this.vel.y, Math.max(0.5, flat));
    this.nose = damp(this.nose, falling ? slope * (1 - near) + 0.75 * near : this.mode === 'strike' ? 0.8 : clamp(slope * 0.6, -0.4, 0.45), falling ? 14 : 7, dt);
    M.lookAt(O.set(Math.sin(this.yaw) * Math.cos(this.nose), Math.sin(this.nose), Math.cos(this.yaw) * Math.cos(this.nose)), AIM.set(0, 0, 0), UP);
    this.root.quaternion.setFromRotationMatrix(M);
    this.root.rotateZ(this.bank);
    // eyes level and on the prey, whatever the body does
    this.pose.headRoll = damp(this.pose.headRoll, clamp(-this.bank * 0.85, -0.8, 0.8), 12, dt);
    this.pose.headPitch = damp(this.pose.headPitch, falling || this.mode === 'strike' ? clamp(this.nose + 0.35, 0, 0.9) * Math.max(near, this.mode === 'strike' ? 1 : 0) : clamp(this.nose + 0.18, -0.3, 0.5), 10, dt);
    this.pose.rudder = damp(this.pose.rudder, clamp(-rate * 0.16, -0.5, 0.5), 5, dt);
    this.bend?.(this.pose);
    return struck;
  }

  private wings(dt: number, beats: number, falling: boolean, near: number): void {
    const p = this.pose, hard = this.mode === 'climb' || this.mode === 'strike';
    this.effort = damp(this.effort, beats, beats > this.effort ? 9 : 4, dt);
    // the downstroke takes a little longer than the quick flick back up
    const s0 = Math.sin(this.beat);
    this.beat += dt * Math.PI * 2 * (hard ? 4.6 : 3.1) * (s0 > 0 ? 0.88 : 1.16);
    if (this.effort < 0.03) this.beat = 0;                                              // the next burst starts from the top
    const c = Math.cos(this.beat), s = Math.sin(this.beat), late = Math.cos(this.beat - 0.85), e = this.effort, up = Math.max(0, -s);
    const tuck = falling ? 1 - near : 0, brake = falling ? near : this.mode === 'strike' ? 1 : 0, k = falling ? 13 : 9;
    // held a little up while soaring, trembling at the tips; pressed to the body in the drop; high and wide open to brake
    const still = 1 - Math.min(1, e * 1.5);
    const shoulder = 0.13 * still - 0.10 * tuck + 0.5 * brake * still, wrist = 0.06 * still + still * 0.025 * Math.sin(this.t * 9) + 0.15 * brake;
    this.base.shoulder = damp(this.base.shoulder, shoulder, k, dt);
    this.base.wrist = damp(this.base.wrist, wrist, k, dt);
    this.base.arm = damp(this.base.arm, 0.95 * tuck - 0.12 * still * (1 - tuck) - 0.25 * brake, k, dt);
    this.base.hand = damp(this.base.hand, 0.85 * tuck + 0.16 * still * (1 - tuck), k, dt);
    p.shoulder = this.base.shoulder + e * (0.72 * c + 0.08);
    p.wrist = this.base.wrist + e * (0.52 * late - 0.5 * up);                           // tips trail behind, and droop as the wing folds on its way up
    p.arm = this.base.arm + e * (0.10 * up - 0.14 * Math.max(0, s));
    p.hand = this.base.hand + e * 0.75 * up;
    p.twist = e * 0.32 * s - 0.35 * brake * still;
    p.fan = damp(p.fan, brake ? 1 : tuck ? 0 : 0.3 + 0.35 * e, 9, dt);
    p.tail = damp(p.tail, 0.85 * brake + (hard ? 0.12 : 0), 9, dt);
    p.legs = damp(p.legs, this.mode === 'strike' || (falling && near > 0.05) ? 1 : 0, this.mode === 'climb' ? 3.5 : 16, dt);
    // the body rises as the wings push down
    this.body.position.y = -0.075 * e * c;
  }
  private readonly base = { shoulder: 0.1, wrist: 0, arm: 0, hand: 0 };
}
