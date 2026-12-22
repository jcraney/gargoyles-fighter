import * as THREE from 'three';
import { tailorCape } from './cape';
import { WingSkin } from './wing-skin';

/**
 * Moves the bones that mocap clips know nothing about: wings, tail and glide membranes.
 * Bone names come from scripts/add_extra_bones.py. Call update() after the AnimationMixer, every frame.
 */
/** The moment of the `bored` clip the cape is tailored to: standing at ease, arms at his sides. */
export const CLOAK_POSE_TIME = 1.5;
export const MOODS = ['rest', 'restless', 'hype', 'flex', 'cloak', 'alert', 'flare', 'glide', 'flap', 'heave', 'soar', 'locked', 'cruise', 'swept', 'guard', 'limp'] as const;
export type AppendageMood = (typeof MOODS)[number];

/** Degrees. spread: open outward; sweep: + wraps forward, - trails back; fold: + opens the outer panels, - closes them; lift: + raises; cup: + curls the wing fingers forward, - bows them back; upright: how much the wings stay standing when he leans (both: wings with fingers only); slack: how loosely the skin hangs. */
interface WingPose { spread: number; sweep: number; fold: number; lift: number; tailLift: number; tailSway: number; speed: number; billow: number; cup: number; upright: number; slack: number }
const pose = (spread: number, sweep: number, fold: number, lift: number, tailLift: number, tailSway: number, speed: number, billow: number, cup = 0, upright = 0.3, slack = 0.4): WingPose =>
  ({ spread, sweep, fold, lift, tailLift, tailSway, speed, billow, cup, upright, slack });
const POSES: Record<AppendageMood, WingPose> = {
  rest: pose(-14, -22, -16, 0, 0, 9, 1.4, 0.02, 5, 0.9, 1),
  restless: pose(-6, -18, -8, 1, 3, 13, 1.7, 0.04, 6, 0.9, 1),
  hype: pose(44, 10, 32, 10, 16, 5, 14.66, 0.14, -7),   // pulses at 140 beats a minute, like the emote clip
  flex: pose(40, 6, 34, 9, 14, 7, Math.PI, 0.13, -7),   // stretched wide, then half closed and out again, twice in the `check` clip
  cloak: pose(-14, -22, -16, 0, -4, 7, 1.1, 0.02, 4, 0.9, 0.8),   // wings with fingers go on to the CLOAK drape; simple wings just fold
  alert: pose(0, -10, -4, 0, 4, 14, 2.6, 0.03, 4, 0.7, 0.8),
  flare: pose(24, 6, 18, 6, 12, 8, 4, 0.08, -5),
  glide: pose(30, 0, 24, 4, 16, 5, 1.8, 0.14, -9),
  flap: pose(22, 0, 14, 0, 12, 6, 2, 0.1, 0),
  heave: pose(-6, -34, -10, 2, 8, 7, 2.2, 0.03, 2, 0.5, 0.6),   // drawn back, out of the way of a load
  soar: pose(24, 4, 36, 5, 10, 4, 0.7, 0.17, -8, 0, 0.25),   // locked wide open like an eagle's, only trembling in the wind
  locked: pose(40, 0, 34, 3, 8, 2, 40, 0.02, -6, 0, 0),   // a machine's wings: snapped wide open and held there, only humming
  cruise: pose(40, 0, 34, 3, -30, 2, 40, 0.02, -6, 0, 0),   // the same at full speed, the tail streaming out behind him
  swept: pose(2, -42, -8, 0, 20, 5, 6, 0.1, -10),
  guard: pose(-6, 46, -14, 0, -6, 5, 2, 0.02, 20),
  limp: pose(-4, -16, -10, -8, -10, 0, 1, 0, 12, 0, 1),
};
/** Wings with fingers are modelled in their resting shape, so at ease they simply stand as drawn. */
const MODELLED: Partial<Record<AppendageMood, Partial<WingPose>>> = {
  rest: { spread: 0, sweep: 0, fold: 0, lift: 0, cup: 0 }, restless: { spread: 3, sweep: 0, fold: 2, lift: 0, cup: 0 },
  cloak: { spread: 0, sweep: 0, fold: 0, cup: 0 }, alert: { spread: 6, sweep: -4, fold: 4, cup: -2 },
};

/**
 * Plain wings hang from the back as they were drawn too: closing them further would push the tips across each other.
 * For these, `spread` 40 swings the whole wing out as far as it goes, and `cup` bends the panel; `fold` does nothing (see SOFT).
 */
const PLAIN: Partial<Record<AppendageMood, Partial<WingPose>>> = {
  rest: { spread: 4, sweep: -4, fold: 3 }, restless: { spread: 9, sweep: -4, fold: 8 }, cloak: { spread: 0, sweep: -4, fold: 0 }, alert: { spread: 12, sweep: -6, fold: 10 },
  heave: { spread: 8, sweep: -14, fold: 4 }, swept: { spread: 12, sweep: -26, fold: 4 }, guard: { spread: 4, sweep: 24, fold: 0 }, limp: { spread: 2, sweep: -4, fold: 0 },
};
/** What the wings do while a clip plays by itself, outside a fight: in the studio and the viewer. */
export function moodOf(clip: string): AppendageMood {
  if (clip === 'check') return 'flex';
  if (clip === 'victory' || clip === 'emote') return 'hype';
  if (clip === 'bored') return 'cloak';
  if (clip === 'glide' || clip === 'soar') return 'soar';
  if (clip === 'air') return 'glide';
  if (/^(dash|run|chase|g_bomb)$/.test(clip)) return 'swept';
  if (/^(run4|crawl|climb)$/.test(clip)) return 'heave';
  if (/^(l[1-5]|k[12]|walk_|step_|stance|fire_|palm|cast|shoot)/.test(clip)) return 'alert';
  if (/^(heavy|rush|air_attack|juggle|spike|g_|slam|hit|launched|toss|flurry|signal|spring|leap|hurl|rip|turn)/.test(clip)) return 'flare';
  if (clip === 'block') return 'guard';
  if (clip === 'down') return 'limp';
  return clip === 'idle' ? 'restless' : 'rest';
}

/**
 * Wings worn as a cloak: the wing arm lies over the shoulder, its wrist hooks at the collarbone and the fingers hang around the body.
 * Left wing, in head heights: x to the left, y up, z forward. First two are points, the rest are directions for each finger joint.
 */
const CLOAK = {
  elbow: [0.225, 0.975, -0.051], wrist: [0.03, 0.93, 0.102],
  fingers: [
    [[0.684, -0.728, -0.049], [-0.117, -0.99, -0.076], [-0.133, -0.754, 0.643], [0.41, -0.303, -0.86]],
    [[0.471, -0.82, -0.326], [0.09, -0.996, -0.02], [-0.193, -0.951, 0.24]],
    [[0.47, -0.755, -0.458], [-0.456, -0.816, -0.356], [0.084, -0.989, 0.124]],
  ],
  /** Which way the outside of each finger faces. */
  out: [[0.971, 0, 0.239], [0.968, 0, 0.252], [0.046, 0, -0.999]],
};

/** Critically damped-ish spring, stable at any frame rate we allow. */
class Spring {
  v = 0;
  constructor(public x = 0, private readonly k = 90, private readonly c = 13) {}
  step(target: number, dt: number): number {
    this.v += ((target - this.x) * this.k - this.v * this.c) * dt;
    return (this.x += this.v * dt);
  }
}

interface Turn { bone: THREE.Bone; rest: THREE.Quaternion; model: THREE.Quaternion; modelInv: THREE.Quaternion }
/** A jointed wing finger. `curl` is the axis, in model space, that bends this joint forward; `fan` is how strongly it opens. */
interface Joint extends Turn { curl: THREE.Vector3; fan: number; depth: number; finger: number; drape: THREE.Quaternion; bend: Spring }
interface DragonWing { side: number; root: Turn; arm: Turn; joints: Joint[]; drape: [THREE.Quaternion, THREE.Quaternion] }
/** A point on the outline of a plain wing in the rest pose, which joint carries it, and how near the middle of the back it may come. */
interface Edge { p: THREE.Vector3; joint: 1 | 2; min: number }
interface Sail { bone: THREE.Bone; from: THREE.Object3D; to: THREE.Object3D; t: number; offset: THREE.Vector3; restLen: number }

const RAD = Math.PI / 180;

export class Appendages {
  private readonly wings: { side: number; chain: Turn[]; at: THREE.Vector3[]; edge: Edge[]; /** How far back the wing was made to point, and how far it can swing up and out before it looks forced, degrees. */ swept: number; out: number; /** The axis across the outer panel that it bends about, and how much it does. */ curl: THREE.Vector3; bend: [Spring, Spring] }[] = [];
  private readonly dragon: DragonWing[] = [];
  private readonly tail: Turn[] = [];
  private readonly sails: Sail[] = [];
  private readonly s = { spread: new Spring(), sweep: new Spring(), fold: new Spring(), lift: new Spring(), cup: new Spring(0, 60, 9), fill: new Spring(0, 55, 5), stir: new Spring(0, 12, 6), tailLift: new Spring(0, 60, 9) };
  private readonly sway: Spring[] = [];
  private billow = 0;
  /** 0 = wings free, 1 = worn as a cloak. */
  private cloaked = 0;
  private capes: THREE.SkinnedMesh[] = [];
  private readonly skin: WingSkin | null;
  private readonly spine: { bone: THREE.Object3D; restInv: THREE.Quaternion } | null = null;
  private upright = 0;
  private slack = 0.4;
  private t = 0;
  private lastYaw: number | null = null;
  private readonly lastPos = new THREE.Vector3();
  private readonly size: number;
  private readonly head: THREE.Bone | undefined;

  /** Returns null when the model has none of these bones. Call while the model is still in its rest pose. */
  static find(model: THREE.Object3D, hard = false): Appendages | null {
    const a = new Appendages(model, hard);
    return a.wings.length || a.dragon.length || a.tail.length || a.sails.length ? a : null;
  }

  /** `hard`: wings of metal. Each one is a single stiff panel that keeps the shape it was made in and only turns where it meets the back. */
  private constructor(private readonly model: THREE.Object3D, private readonly hard: boolean) {
    model.updateWorldMatrix(true, true);
    // also brings the skins up to date, or their points come out in another size; the metal wings' angles were set by eye without it
    if (!hard) model.updateMatrixWorld(true);
    const bones = new Map<string, THREE.Bone>();
    model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name.replace(/^mixamorig:?/, ''), o as THREE.Bone); });
    this.head = bones.get('Head');
    const inv = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    const turn = (name: string): Turn[] => {
      const bone = bones.get(name);
      if (!bone) return [];
      const q = inv.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
      return [{ bone, rest: bone.quaternion.clone(), model: q, modelInv: q.clone().invert() }];
    };
    for (const [s, side] of [['L', 1], ['R', -1]] as const) {
      const chain = ['Root', 'Mid', 'Tip'].flatMap((p) => turn(`Wing_${s}_${p}`));
      if (chain.length === 3) this.wings.push({ side, chain, at: chain.map((c) => this.local(c.bone)), edge: this.edges(chain, side), swept: 0, out: 0, curl: this.local(chain[2].bone).sub(this.local(chain[1].bone)).normalize().cross(FORWARD).normalize(), bend: [new Spring(0, 70, 9), new Spring(0, 45, 7)] });
      const last = this.wings.at(-1);
      if (chain.length === 3 && last) { last.swept = this.angled(last); last.out = this.rise(last); }
      const [root] = turn(`Wing_${s}_Root`), [arm] = turn(`Wing_${s}_Arm`);
      if (root && arm) this.dragon.push(this.drape({ side, root, arm, joints: this.fingers(bones, s, turn), drape: [new THREE.Quaternion(), new THREE.Quaternion()] }));
      const hand = bones.get(s === 'L' ? 'LeftHand' : 'RightHand');
      const leg = bones.get(s === 'L' ? 'LeftLeg' : 'RightLeg');
      if (hand && leg) {
        const a = this.local(hand), b = this.local(leg), ab = b.clone().sub(a);
        for (let i = 1; i <= 3; i++) {
          const bone = bones.get(`Membrane_${s}_0${i}`);
          if (!bone) continue;
          const p = this.local(bone);
          const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0.1, 0.95);
          this.sails.push({ bone, from: hand, to: leg, t, offset: p.sub(a).addScaledVector(ab, -t), restLen: ab.length() });
        }
      }
    }
    for (let i = 1; i <= 4; i++) this.tail.push(...turn(`Tail_0${i}`));
    this.tail.forEach((_, i) => this.sway.push(new Spring(0, 70 - i * 12, 8 - i)));
    this.size = this.head ? this.local(this.head).y : 1;
    this.skin = !hard && (this.dragon.length || this.wings.length) ? WingSkin.find(model) : null;
    const back = this.dragon[0]?.root.bone.parent;
    if (back) this.spine = { bone: back, restInv: inv.clone().multiply(back.getWorldQuaternion(new THREE.Quaternion())).invert() };
  }

  /** Materials made for the wings, so hit flashes reach them too. */
  get materials(): THREE.MeshStandardMaterial[] { return this.skin?.materials ?? []; }

  /** Seen from above, how far behind straight out to the side the wing lies. */
  private angled(w: Appendages['wings'][number]): number {
    let x = 0, z = 0;
    for (const e of w.edge) { x += (e.p.x - w.at[0].x) * w.side; z += e.p.z - w.at[0].z; }
    return Math.atan2(-z, x) / RAD;
  }
  /** From where its tip was drawn to just below level. */
  private rise(w: Appendages['wings'][number]): number {
    let far = 0, slope = 0;
    for (const e of w.edge) { const x = (e.p.x - w.at[0].x) * w.side, y = e.p.y - w.at[0].y, d = Math.hypot(x, y); if (d > far && x > 0) { far = d; slope = Math.atan2(y, x) / RAD; } }
    return THREE.MathUtils.clamp(-12 - slope, SOFT.out[0], SOFT.out[1]);
  }
  /** The outermost points of the middle and end parts of a wing, looking in eight directions. */
  private edges(chain: Turn[], side: number): Edge[] {
    const best = new Map<string, { p: THREE.Vector3; d: number; joint: 1 | 2 }>(), p = new THREE.Vector3(), height = this.head ? this.local(this.head).y : 1;
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || m.userData['outline']) return;
      const mine = [1, 2].map((k) => m.skeleton.bones.indexOf(chain[k].bone)), si = m.geometry.attributes['skinIndex'], sw = m.geometry.attributes['skinWeight'];
      for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) {
        const joint = mine.indexOf(si.getComponent(i, k));
        if (joint < 0 || sw.getComponent(i, k) < 0.5) continue;
        this.model.worldToLocal(m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld));
        OUTLINE.forEach(([x, y, z], n) => {
          const d = p.x * side * x + p.y * y + p.z * z, key = `${joint}.${n}`, had = best.get(key);
          if (!had || d > had.d) best.set(key, { p: p.clone(), d, joint: (joint + 1) as 1 | 2 });
        });
      }
    });
    const gap = 0.025 * height;
    return [...best.values()].map(({ p: at, joint }) => ({ p: at, joint, min: joint === 1 ? Math.min(gap, at.x * side) : gap }));
  }
  /** How much a wing has to open, 0 to 1, so that no part of it crosses the middle of the back. */
  private clear(w: Appendages['wings'][number], angles: (open: number) => [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion]): number {
    const fits = (open: number): boolean => {
      const [a, b, c] = angles(open);
      return w.edge.every((e) => {
        V1.copy(e.p).sub(w.at[e.joint]);
        if (e.joint === 2) V1.applyQuaternion(c).add(w.at[2]).sub(w.at[1]);
        return V1.applyQuaternion(b).add(w.at[1]).sub(w.at[0]).applyQuaternion(a).add(w.at[0]).x * w.side >= e.min;
      });
    };
    if (fits(0)) return 0;
    let low = 0, high = 1;
    for (let i = 0; i < 7; i++) { const mid = (low + high) / 2; if (fits(mid)) high = mid; else low = mid; }
    return high;
  }

  /** Undoes his lean, but not his turn, for the share given by `upright`: a turn for the wing roots, in the chest's own frame. */
  private standUp(out: THREE.Quaternion, share: number): THREE.Quaternion {
    out.identity();
    if (!this.spine || share < 0.01) return out;
    const d = this.model.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.spine.bone.getWorldQuaternion(Q3)).multiply(this.spine.restInv);
    const twist = new THREE.Quaternion(0, d.y, 0, d.w).normalize();
    return out.slerp(d.invert().multiply(twist), share);
  }

  private fingers(bones: Map<string, THREE.Bone>, s: string, turn: (name: string) => Turn[]): Joint[] {
    const out: Joint[] = [];
    for (let f = 1; bones.has(`Wing_${s}_F${f}_1`); f++) {
      let along = new THREE.Vector3(0, -1, 0);
      for (let i = 1; bones.has(`Wing_${s}_F${f}_${i}`); i++) {
        const here = bones.get(`Wing_${s}_F${f}_${i}`)!, next = bones.get(`Wing_${s}_F${f}_${i + 1}`);
        if (next) along = this.local(next).sub(this.local(here)).normalize();       // the last joint keeps the direction before it
        out.push({ ...turn(here.name)[0], curl: along.clone().cross(FORWARD).normalize(), fan: i === 1 ? [1, 0.62, 0.25][f - 1] ?? 0 : i === 2 ? 0.25 : 0.12, depth: i, finger: f, drape: new THREE.Quaternion(), bend: new Spring(0, 95 - 13 * i, 8 - i) });
      }
    }
    return out;
  }

  /** Hang the wing skin as a cape. The body must already stand in the pose the cape is for. */
  tailor(): void {
    if (!this.dragon.length) return;
    this.cloaked = 1;
    for (const w of this.dragon) {
      this.apply(w.root, w.drape[0]);
      this.apply(w.arm, w.drape[1]);
      for (const j of w.joints) this.apply(j, j.drape);
    }
    this.capes = tailorCape(this.model);
    this.cloaked = 0;
  }

  /** Works out how far every joint turns, relative to the one before it, to reach the CLOAK pose. */
  private drape(w: DragonWing, pose = CLOAK): DragonWing {
    const at = (b: Turn) => this.local(b.bone), h = this.local(this.head ?? w.root.bone).y, side = w.side;
    const v = (p: readonly number[], k = 1) => new THREE.Vector3(p[0] * side * k, p[1] * k, p[2] * k);
    const outside = new THREE.Vector3(-0.4 * side, 0, -0.91);                              // the back of the wing becomes the outside of the cloak
    const frame = (d: THREE.Vector3, n: THREE.Vector3) => {
      const x = d.clone().normalize(), z = n.clone().addScaledVector(x, -n.dot(x)).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
    };
    const aim = (d0: THREE.Vector3, d1: THREE.Vector3, out: THREE.Vector3) => frame(d1, out).multiply(frame(d0, outside).invert());
    const from = at(w.root), elbow0 = at(w.arm), wrist0 = at(w.joints[0]);
    const toElbow = v(pose.elbow, h).sub(from).normalize(), upper = aim(elbow0.clone().sub(from), toElbow, new THREE.Vector3(0.5 * side, 1, 0));
    const elbow = from.clone().addScaledVector(toElbow, elbow0.distanceTo(from));
    const lower = aim(wrist0.clone().sub(elbow0), v(pose.wrist, h).sub(elbow), new THREE.Vector3(0.5 * side, 1, 0.5));
    w.drape = [upper, upper.clone().invert().multiply(lower)];
    let before = lower, along = new THREE.Vector3();
    for (const j of w.joints) {
      const next = w.joints.find((o) => o.finger === j.finger && o.depth === j.depth + 1);
      if (j.depth === 1) before = lower;
      if (next) along = at(next).sub(at(j));
      const steps = pose.fingers[j.finger - 1] ?? pose.fingers[2], d = v(steps[Math.min(j.depth, steps.length) - 1]);
      const world = aim(along, d, v(pose.out[Math.min(j.finger, pose.out.length) - 1]));
      j.drape = before.clone().invert().multiply(world);
      before = world;
    }
    return w;
  }

  update(dt: number, mood: AppendageMood): void {
    this.t += dt;
    const p = { ...POSES[mood], ...(this.dragon.length ? MODELLED : PLAIN)[mood] };
    const wave = Math.sin(this.t * p.speed), still = mood === 'locked' || mood === 'cruise';
    const flap = mood === 'flap' ? Math.sin(this.t * 13) : 0;
    const flapLate = mood === 'flap' ? Math.sin(this.t * 13 - 0.9) : 0;
    // a restless pair of wings opens and settles, with a quick ruffle every few seconds
    const ruffle = mood === 'restless' ? Math.max(0, Math.sin(this.t * 1.3)) ** 10 * Math.sin(this.t * 24) * 7 : 0;
    const breathe = mood === 'limp' ? 0 : still ? wave * 0.5 : this.hard ? wave * 1.2 : mood === 'restless' ? wave * 7 + ruffle : mood === 'hype' ? wave * 9 : mood === 'flex' ? wave * 17 : mood === 'soar' ? wave * 1.5 + Math.sin(this.t * 5.3) * 0.4 : wave * 2.5;

    // how fast the body is turning and moving, so the tail and wings trail behind it
    const q = this.model.getWorldQuaternion(Q1);
    const fwd = V1.set(0, 0, 1).applyQuaternion(q);
    const yaw = Math.atan2(fwd.x, fwd.z);
    const pos = this.model.getWorldPosition(V2);
    let turnRate = 0, ahead = 0, rise = 0;
    if (this.lastYaw !== null && dt > 1e-4) {
      turnRate = THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / dt, -8, 8);
      rise = THREE.MathUtils.clamp((pos.y - this.lastPos.y) / dt, -8, 8);
      ahead = THREE.MathUtils.clamp(V3.copy(pos).sub(this.lastPos).dot(fwd) / dt, -10, 10);
    }
    this.lastYaw = yaw;
    this.lastPos.copy(pos);

    // small fixed steps keep the springs stable when a frame runs long
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let k = 0; k < n; k++) {
      this.s.spread.step(p.spread + breathe + flap * 24, h);
      this.s.sweep.step(p.sweep - (still || this.hard ? 0 : ahead * 1.6), h);
      this.s.fold.step(p.fold + breathe * 0.6 + flapLate * 16, h);
      this.s.lift.step(p.lift, h);
      this.s.cup.step(p.cup + flapLate * 14 - breathe * 0.5 + ahead * 0.8, h);
      // air behind the skin: it fills as he falls or springs back, and presses flat against the bones as he drives forward
      this.s.fill.step(p.billow * 0.35 + THREE.MathUtils.clamp(-ahead * 0.004 - rise * 0.004 + flapLate * 0.02, -0.03, 0.045), h);
      this.s.stir.step(Math.min(1, (Math.abs(ahead) + Math.abs(rise)) * 0.14 + Math.abs(turnRate) * 0.12 + Math.abs(flap) * 0.6 + (mood === 'hype' ? 0.35 : 0)), h);
      for (const w of this.wings) w.bend.forEach((b, i) => b.step(THREE.MathUtils.clamp(this.hard ? 0 : p.cup * 0.5 + breathe * 0.35 + turnRate * w.side * 1.1 - ahead * 0.7 - rise * 0.6 - flapLate * 8, -SOFT.bend, SOFT.bend) * (i ? 1.15 : 0.7), h));
      for (const w of this.dragon) for (const j of w.joints) j.bend.step((turnRate * w.side * 1.6 - ahead * 0.9 - Math.abs(rise) * 0.8) * (0.4 + 0.3 * j.depth), h);
      this.s.tailLift.step(p.tailLift + (still ? 0 : Math.abs(ahead) * 1.2), h);
      this.sway.forEach((s, i) => s.step(p.tailSway * Math.sin(this.t * p.speed - i * 0.8) - turnRate * (2 + i), h));
    }
    const ease = 1 - Math.exp(-dt * 6);
    this.billow += (p.billow - this.billow) * (1 - Math.exp(-dt * 8));
    this.upright += (p.upright - this.upright) * ease;
    this.slack += (p.slack - this.slack) * ease;

    for (const w of this.wings) {
      const { spread, sweep, lift } = this.s, side = w.side, lerp = THREE.MathUtils.lerp;
      const angles = (open: number): [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion] => {
        if (this.hard) {
          // turned level with the back first, then swung out and up in that plane
          const wide = Math.max(spread.x / 40, open * 0.8);
          QA.setFromAxisAngle(FORWARD, wide * HARD.out * side * RAD).multiply(QB.setFromAxisAngle(UP, (sweep.x * (1 - open) * -0.5 - wide * (w.swept - HARD.back) + HARD.tuck * Math.max(0, 1 - wide)) * side * RAD));
          return [QA, QB.identity(), QC.identity()];
        }
        // the whole wing swings, turning level with the back as it opens; the panel only bends across, like a sheet of leather
        const wide = Math.min(1.3, lerp(spread.x / 40, Math.max(spread.x / 40, 0.8), open)), back = lerp(sweep.x, 0, open);
        QA.setFromAxisAngle(FORWARD, wide * w.out * side * RAD).multiply(QB.setFromEuler(E.set(-lift.x * 0.5 * RAD, (-back - Math.max(0, wide) * (w.swept - SOFT.back) * 0.85) * side * RAD, 0)));
        return [QA, QB.setFromAxisAngle(w.curl, w.bend[0].x * RAD), QC.setFromAxisAngle(w.curl, w.bend[1].x * RAD)];
      };
      angles(this.clear(w, angles)).forEach((q3, i) => this.apply(w.chain[i], q3));
    }
    // swinging them on takes a second; dropping them has to be quick
    this.cloaked = THREE.MathUtils.clamp(this.cloaked + (mood === 'cloak' ? dt / 1.1 : -dt / 0.35), 0, 1);
    const worn = (late: number) => THREE.MathUtils.smootherstep(this.cloaked * 1.4 - late * 0.1, 0, 1);
    const settled = THREE.MathUtils.smoothstep(this.cloaked, 0.3, 0.95);
    for (const c of this.capes) if (c.morphTargetInfluences) c.morphTargetInfluences[0] = settled;
    const stir = Math.max(0, this.s.stir.x), free = 1 - settled;
    this.skin?.update(dt, this.s.fill.x * free, (mood === 'limp' ? 0.001 : 0.0035 + 0.013 * stir) * (0.35 + 0.65 * free), 0.0062 * this.slack * (1 - 0.45 * stir), settled);
    const stand = this.dragon.length ? this.standUp(Q5, this.upright) : Q5;
    for (const w of this.dragon) {
      const { spread, sweep, fold, lift, cup } = this.s, side = w.side;
      this.apply(w.root, Q1.setFromEuler(E.set(-lift.x * RAD, -sweep.x * side * RAD, spread.x * 0.75 * side * RAD)).premultiply(stand).slerp(w.drape[0], worn(0)));
      this.apply(w.arm, Q1.setFromEuler(E.set(0, -sweep.x * 0.15 * side * RAD, spread.x * 0.35 * side * RAD)).slerp(w.drape[1], worn(0.5)));
      for (const j of w.joints) {
        // the bend runs down each finger a moment late, so the skin looks loose instead of stiff
        const ripple = mood === 'limp' ? 0 : Math.sin(this.t * p.speed - j.depth * 0.8 - j.finger * 0.5) * (1 + p.billow * 12);
        Q3.setFromAxisAngle(j.curl, (cup.x * (0.5 + 0.25 * j.depth) + ripple + j.bend.x) * RAD);
        this.apply(j, Q1.setFromEuler(E.set(0, 0, fold.x * j.fan * side * RAD)).multiply(Q3).slerp(Q4.copy(j.drape).multiply(Q3.setFromAxisAngle(j.curl, ripple * 0.6 * RAD)), worn(j.depth)));
      }
    }
    this.tail.forEach((b, i) => this.turn(b, this.s.tailLift.x * (i === 0 ? 0.7 : 0.3), this.sway[i].x, 0));
    if (this.sails.length) this.moveSails();
  }

  /** Rotate a bone from its rest pose about the model's own axes (degrees): x right-hand rule, y up, z forward. */
  private turn(b: Turn, x: number, y: number, z: number): void {
    this.apply(b, Q1.setFromEuler(E.set(x * RAD, y * RAD, z * RAD)));
  }
  private apply(b: Turn, q: THREE.Quaternion): void {
    b.bone.quaternion.copy(b.rest).multiply(Q2.copy(b.modelInv).multiply(q).multiply(b.model));
  }

  /** The free edge of each membrane hangs between hand and knee, however the clip has moved them. */
  private moveSails(): void {
    this.model.updateWorldMatrix(true, true);
    for (const s of this.sails) {
      const a = this.local(s.from), b = this.local(s.to);
      const taut = Math.min(a.distanceTo(b) / s.restLen, 1.2);
      const arc = 4 * s.t * (1 - s.t);
      a.lerp(b, s.t).addScaledVector(s.offset, taut);
      a.z -= arc * this.size * (this.billow + (1 - Math.min(taut, 1)) * 0.12) * (1 + 0.15 * Math.sin(this.t * 9 + s.t * 5));
      s.bone.position.copy(s.bone.parent!.worldToLocal(this.model.localToWorld(a)));
    }
  }

  private local(o: THREE.Object3D): THREE.Vector3 { return this.model.worldToLocal(o.getWorldPosition(new THREE.Vector3())); }
}

/** A hard wing locked open: how far it swings out and up from where it was made, how far behind the line of the back it stays, and how much further back it is folded at rest. Degrees. */
const HARD = { out: 18, back: 5, tuck: 14 };
/** The same for wings of skin, and how far each half of the panel may bend back or forward. They are one sheet too: a joint that turned within the sheet would pull the skin out of shape. */
const SOFT = { out: [18, 29], back: 14, bend: 15 };
const OUTLINE = [[-1, 0, 0], [-1, -1, 0], [0, -1, 0], [1, -1, 0], [1, 0, 0], [0, -1, -1], [0, 0, -1], [-1, 0, -1]] as const;
const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion();
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion(), Q5 = new THREE.Quaternion(), FORWARD = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();
