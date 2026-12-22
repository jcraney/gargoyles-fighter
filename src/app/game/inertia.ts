import * as THREE from 'three';

const Q = new THREE.Quaternion(), R = new THREE.Quaternion(), V = new THREE.Vector3();

/** One quantity that starts off by `x` and moving at `v`, and is brought to nothing in `T` seconds without a jerk (Bollo, "Inertialization", GDC 2018). */
class Decay {
  private a = 0; private b = 0; private c = 0; private d = 0; private x = 0; private v = 0; private t1 = 0;
  start(x: number, v: number, T: number): void {
    v = Math.min(v, 0);                                       // still moving away from where it should go: let that go, or it swings out first
    if (x < 1e-5) { this.t1 = 0; this.x = 0; return; }
    const t = (this.t1 = v < 0 ? Math.min(T, (-5 * x) / v) : T), a0 = Math.max(0, (-8 * v * t - 20 * x) / (t * t));
    this.x = x; this.v = v; this.d = a0;
    this.a = -(a0 * t * t + 6 * v * t + 12 * x) / (2 * t ** 5);
    this.b = (3 * a0 * t * t + 16 * v * t + 30 * x) / (2 * t ** 4);
    this.c = -(3 * a0 * t * t + 12 * v * t + 20 * x) / (2 * t ** 3);
  }
  at(t: number): number { return t >= this.t1 ? 0 : ((((this.a * t + this.b) * t + this.c) * t + this.d / 2) * t + this.v) * t + this.x; }
}

interface Joint {
  bone: THREE.Object3D; moves: boolean;
  /** What the clip says, without anything added. */
  raw: THREE.Quaternion; rawAt: THREE.Vector3;
  /** What was shown last, and the time before. */
  out: THREE.Quaternion; was: THREE.Quaternion; outAt: THREE.Vector3; wasAt: THREE.Vector3;
  axis: THREE.Vector3; turn: Decay; way: THREE.Vector3; shift: Decay;
}

/**
 * Changes from one clip to another the way a body does. The new clip plays at full strength at once, and what is left of the old pose, with its
 * speed, is worked off on top of it. So a fist lands exactly where it was drawn, and a kick can start from wherever the punch before it ended.
 */
export class Inertia {
  private readonly joints: Joint[] = [];
  private t = 9; private step = 1 / 60;

  constructor(model: THREE.Object3D) {
    model.traverse((o) => {
      if (!(o as THREE.Bone).isBone || /^(Wing|Tail|Membrane)_/.test(o.name)) return;
      const q = (): THREE.Quaternion => o.quaternion.clone(), p = (): THREE.Vector3 => o.position.clone();
      this.joints.push({ bone: o, moves: o.name.endsWith('Hips'), raw: q(), rawAt: p(), out: q(), was: q(), outAt: p(), wasAt: p(), axis: new THREE.Vector3(0, 1, 0), turn: new Decay(), way: new THREE.Vector3(), shift: new Decay() });
    });
  }

  /** Before the clips are updated: the mixer only writes what has changed, so it must find its own values. */
  restore(): void { for (const j of this.joints) { j.bone.quaternion.copy(j.raw); if (j.moves) j.bone.position.copy(j.rawAt); } }

  /** After the clips are updated. `change`: seconds to work off the difference to the last picture, if the clip has just changed. */
  apply(dt: number, change: number | null): void {
    if (change !== null) this.t = 0; else this.t += dt;
    for (const j of this.joints) {
      j.raw.copy(j.bone.quaternion);
      if (j.moves) j.rawAt.copy(j.bone.position);
      if (change !== null && change > 0) {
        Q.copy(j.out).multiply(R.copy(j.raw).invert());
        if (Q.w < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
        const s = Math.hypot(Q.x, Q.y, Q.z), angle = 2 * Math.atan2(s, Q.w);
        if (s > 1e-6) j.axis.set(Q.x / s, Q.y / s, Q.z / s);
        Q.copy(j.was).multiply(R);
        if (Q.w < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
        const before = 2 * Math.atan2(Q.x * j.axis.x + Q.y * j.axis.y + Q.z * j.axis.z, Q.w);
        j.turn.start(angle, (angle - before) / this.step, change);
        if (j.moves) {
          j.way.copy(j.outAt).sub(j.rawAt);
          const far = j.way.length();
          if (far > 1e-7) j.way.divideScalar(far);
          j.shift.start(far, (far - V.copy(j.wasAt).sub(j.rawAt).dot(j.way)) / this.step, change);
        }
      } else if (change === 0) { j.turn.start(0, 0, 1); j.shift.start(0, 0, 1); }
      const a = j.turn.at(this.t);
      if (a > 1e-5) j.bone.quaternion.premultiply(Q.setFromAxisAngle(j.axis, a));
      if (j.moves) { const m = j.shift.at(this.t); if (m > 1e-7) j.bone.position.addScaledVector(j.way, m); }
      if (dt > 0) {
        j.was.copy(change === 0 ? j.bone.quaternion : j.out); j.out.copy(j.bone.quaternion);
        if (j.moves) { j.wasAt.copy(change === 0 ? j.bone.position : j.outAt); j.outAt.copy(j.bone.position); }
      } else if (change === 0) { j.was.copy(j.bone.quaternion); j.out.copy(j.bone.quaternion); if (j.moves) { j.wasAt.copy(j.bone.position); j.outAt.copy(j.bone.position); } }
    }
    if (dt > 1e-4) this.step = dt;
  }
}

/** Spine, chest, neck and head give under a blow and swing back, on top of whatever they are doing. */
export class Recoil {
  private readonly links: { bone: THREE.Object3D; share: number; late: number }[] = [];
  private readonly x = new THREE.Vector3(); private readonly v = new THREE.Vector3();
  private readonly trail: THREE.Vector3[] = [];

  constructor(private readonly model: THREE.Object3D) {
    const find = (n: string, share: number, late: number): void => { let b: THREE.Object3D | null = null; model.traverse((o) => { if (!b && (o as THREE.Bone).isBone && o.name.endsWith(n)) b = o; }); if (b) this.links.push({ bone: b, share, late }); };
    find('Spine', 0.3, 0); find('Spine2', 0.4, 1); find('Neck', 0.35, 2); find('Head', 0.45, 4);
    for (let i = 0; i < 6; i++) this.trail.push(new THREE.Vector3());
  }
  /** Turning speed in radians per second about the model's own axes: x tips back when below 0, y turns to the left, z leans to the right when below 0. */
  push(x: number, y: number, z: number): void { this.v.x += x; this.v.y += y; this.v.z += z; }
  apply(dt: number): void {
    if (this.x.lengthSq() < 1e-7 && this.v.lengthSq() < 1e-5) return;
    for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v.addScaledVector(this.x, -210 * h).multiplyScalar(Math.exp(-17 * h)); this.x.addScaledVector(this.v, h); }
    this.x.clampLength(0, 0.75);
    if (dt > 0) { this.trail.pop()!; this.trail.unshift(this.x.clone()); }
    for (const l of this.links) {
      const w = this.trail[l.late], a = w.length() * l.share;
      if (a < 1e-4) continue;
      // the same turn, seen from the bone's parent
      R.identity();
      for (let p = l.bone.parent; p && p !== this.model; p = p.parent) R.premultiply(p.quaternion);
      Q.setFromAxisAngle(V.copy(w).normalize(), a);
      l.bone.quaternion.premultiply(R.clone().invert().multiply(Q).multiply(R));
    }
  }
}
