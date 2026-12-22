import * as THREE from 'three';

/**
 * Idle, walk, run, dash and side step, built from the model's own `stock` clip when it is loaded: whatever that pose looks like, these start
 * in it and come back to it. Used for fighters who stand at ease (`atEase` in roster.ts).
 * Model space: x to his left, y up, z forward. Lengths are shares of `H`, the height of the head joint. Angles are degrees.
 */
export interface StockMoves { clips: THREE.AnimationClip[]; /** Ground covered in one second of the clip, in model units. */ pace: Map<string, number> }

interface Foot { ankle: THREE.Vector3; pitch: number }
interface Frame { hips: THREE.Vector3; turn: Partial<Record<string, THREE.Quaternion>>; feet: [Foot, Foot] }
/** `stance`: share of the cycle a foot is on the ground. `reach`: how far ahead it lands. `lift`: how high it swings through. */
interface Gait { stride: number; stance: number; reach: number; lift: number; heel: number; toe: number; lean: number; arms: number; elbow: number; pump: number; hipTurn: number; sway: number; bounce: number; narrow: number; sink: number }

const WALK: Gait = { stride: 0.9, stance: 0.58, reach: 0.235, lift: 0.045, heel: -16, toe: 52, lean: 1.5, arms: 21, elbow: 9, pump: 9, hipTurn: 6, sway: 0.012, bounce: 0, narrow: 0.45, sink: 0.006 };
const BACK: Gait = { ...WALK, stride: 0.74, reach: 0.2, heel: -8, toe: 34, lean: -1, arms: 13, elbow: 7, pump: 5, hipTurn: 4, narrow: 0.3, sink: 0.012 };
const RUN: Gait = { stride: 1.7, stance: 0.3, reach: 0.17, lift: 0.2, heel: -4, toe: 58, lean: 7, arms: 31, elbow: 74, pump: 2, hipTurn: 9, sway: 0.006, bounce: 0.022, narrow: 0.65, sink: 0.035 };

const RAD = Math.PI / 180, TAU = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const rot = (axis: THREE.Vector3, deg: number): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(axis, deg * RAD);
/** Nod or lean forward, then turn left, then tip to his right side down: all about the model's own axes. */
const body = (lean: number, left: number, tip = 0): THREE.Quaternion => rot(Y, left).multiply(rot(Z, tip)).multiply(rot(X, lean));
const ease = (x: number, a: number, b: number): number => THREE.MathUtils.smootherstep(x, a, b);
const SIDES = ['Left', 'Right'] as const;

export function stockMoves(model: THREE.Object3D, stock: THREE.AnimationClip): StockMoves | null {
  const bones = new Map<string, THREE.Object3D>(), key = (n: string): string => n.replace(/^mixamorig:?/, '');
  model.traverse((o) => { if ((o as THREE.Bone).isBone && !/^(Wing|Tail|Membrane)_/.test(o.name)) bones.set(key(o.name), o); });
  if (!['Hips', 'Spine', 'Spine2', 'Head', ...SIDES.flatMap((s) => ['Arm', 'ForeArm', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map((p) => s + p))].every((n) => bones.has(n))) return null;

  // stand him in the stock pose, read off where everything is, and put him back
  const before = [...bones.values()].map((b) => [b, b.position.clone(), b.quaternion.clone()] as const);
  for (const t of stock.tracks) {
    const dot = t.name.lastIndexOf('.'), b = bones.get(key(t.name.slice(0, dot))), what = t.name.slice(dot + 1);
    if (b && what === 'quaternion') b.quaternion.fromArray(t.values as unknown as number[]);
    else if (b && what === 'position') b.position.fromArray(t.values as unknown as number[]);
  }
  model.updateWorldMatrix(true, true);
  const inv = model.matrixWorld.clone().invert(), at = new Map<string, THREE.Vector3>(), facing = new Map<string, THREE.Quaternion>(), S = new THREE.Vector3();
  const place = (o: THREE.Object3D): [THREE.Vector3, THREE.Quaternion] => { const p = new THREE.Vector3(), q = new THREE.Quaternion(); inv.clone().multiply(o.matrixWorld).decompose(p, q, S); return [p, q]; };
  for (const [n, b] of bones) { const [p, q] = place(b); at.set(n, p); facing.set(n, q); }
  const hips = bones.get('Hips')!, [, rootTurn] = place(hips.parent!), toHips = inv.clone().multiply(hips.parent!.matrixWorld).invert();
  const names = [...bones.keys()].map((n) => { const p = key(bones.get(n)!.parent!.name); return { n, parent: bones.has(p) ? p : null }; });
  for (const [b, p, q] of before) { b.position.copy(p); b.quaternion.copy(q); }
  model.updateWorldMatrix(true, true);

  const P = (n: string): THREE.Vector3 => at.get(n)!, H = P('Head').y;
  const legs = SIDES.map((s, i) => {
    const hip = P(s + 'UpLeg'), knee = P(s + 'Leg'), ankle = P(s + 'Foot'), line = ankle.clone().sub(hip).normalize();
    const bend = knee.clone().sub(hip); bend.addScaledVector(line, -bend.dot(line));
    const thigh = hip.distanceTo(knee), shin = knee.distanceTo(ankle);
    // the way his knees point as he stands, and straight ahead where they are nearly straight
    const pole = bend.multiplyScalar(12 / (thigh + shin)).add(Z).setY(0).normalize();
    return { s, side: i ? -1 : 1, hip, knee, ankle, thigh, shin, pole, ball: P(s + 'ToeBase'), heel: new THREE.Vector3(ankle.x, 0, ankle.z - 0.035 * H) };
  });
  type Leg = (typeof legs)[number];
  /** A foot on the ground, moved from where it stands: it rolls over the heel (pitch below 0) or the ball. */
  const planted = (l: Leg, dx: number, dz: number, pitch: number): Foot => {
    const pivot = pitch < 0 ? l.heel : l.ball;
    return { ankle: l.ankle.clone().sub(pivot).applyQuaternion(rot(X, pitch)).add(pivot).add(new THREE.Vector3(dx, 0, dz)), pitch };
  };
  const frameOf = (along: THREE.Vector3, pole: THREE.Vector3): THREE.Quaternion => {
    const y = along.clone().normalize(), z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
  };

  /** How far the hips must come down for both legs to reach. */
  const short = (f: Frame): number => Math.max(...legs.map((l, i) => {
    const j = jointOf(f, l), r = (l.thigh + l.shin) * 0.995, flat = Math.hypot(j.x - f.feet[i].ankle.x, j.z - f.feet[i].ankle.z);
    return Math.max(0, j.y - f.feet[i].ankle.y - Math.sqrt(Math.max(0, r * r - flat * flat)));
  }));
  const jointOf = (f: Frame, l: Leg): THREE.Vector3 => l.hip.clone().sub(P('Hips')).applyQuaternion(f.turn['Hips'] ?? new THREE.Quaternion()).add(P('Hips')).add(f.hips);

  const bake = (name: string, length: number, count: number, loop: boolean, make: (u: number) => Frame): THREE.AnimationClip => {
    const n = loop ? count : count + 1, frames = Array.from({ length: n }, (_, i) => make(i / count));
    const wrap = (i: number): number => (loop ? (i + n) % n : THREE.MathUtils.clamp(i, 0, n - 1)), need = frames.map(short), high = need.map((_, i) => Math.max(need[wrap(i - 1)], need[i], need[wrap(i + 1)]));
    frames.forEach((f, i) => { f.hips.y -= (high[wrap(i - 1)] + 2 * high[i] + high[wrap(i + 1)]) / 4; });
    if (loop) frames.push(frames[0]);
    const times = frames.map((_, i) => (i / count) * length), moved: number[] = [], turned = new Map(names.map(({ n: b }) => [b, [] as number[]])), last = new Map<string, THREE.Quaternion>();
    for (const f of frames) {
      const turn = { ...f.turn };
      legs.forEach((l, i) => {
        const j = jointOf(f, l), foot = f.feet[i], d = foot.ankle.clone().sub(j), len = Math.min(d.length(), (l.thigh + l.shin) * 0.9995);
        d.normalize();
        const cos = THREE.MathUtils.clamp((l.thigh ** 2 + len ** 2 - l.shin ** 2) / (2 * l.thigh * len), -1, 1), pole = l.pole.clone();
        const out = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), knee = j.clone().addScaledVector(d, cos * l.thigh).addScaledVector(out, Math.sqrt(1 - cos * cos) * l.thigh);
        const aim = (from: THREE.Vector3, to: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): THREE.Quaternion => frameOf(b.clone().sub(a), pole).multiply(frameOf(to.clone().sub(from), l.pole).invert());
        turn[l.s + 'UpLeg'] = aim(l.hip, l.knee, j, knee);
        turn[l.s + 'Leg'] = aim(l.knee, l.ankle, knee, j.clone().addScaledVector(d, len));
        turn[l.s + 'Foot'] = rot(X, foot.pitch);
        turn[l.s + 'ToeBase'] = rot(X, foot.pitch > 0 ? foot.pitch * 0.15 : foot.pitch);
      });
      // every bone that is not mentioned goes along with the one it hangs from
      const whole = new Map<string, THREE.Quaternion>(), get = (b: string): THREE.Quaternion => {
        let q = whole.get(b);
        if (!q) { const p = names.find((o) => o.n === b)!.parent; whole.set(b, (q = turn[b] ?? (p ? get(p) : new THREE.Quaternion()))); }
        return q;
      };
      for (const { n: b, parent } of names) {
        const above = parent ? get(parent).clone().multiply(facing.get(parent)!) : rootTurn.clone(), q = above.invert().multiply(get(b)).multiply(facing.get(b)!), had = last.get(b);
        if (had && had.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        last.set(b, q);
        turned.get(b)!.push(q.x, q.y, q.z, q.w);
      }
      moved.push(...P('Hips').clone().add(f.hips).applyMatrix4(toHips).toArray());
    }
    return new THREE.AnimationClip(name, length, [
      new THREE.VectorKeyframeTrack(`${hips.name}.position`, times, moved),
      ...names.map(({ n: b }) => new THREE.QuaternionKeyframeTrack(`${bones.get(b)!.name}.quaternion`, times, turned.get(b)!)),
    ]);
  };

  // clawed feet stand with the heel up already: they roll less, and shorter legs take shorter steps
  const high = Math.atan2(legs[0].ankle.y - legs[0].ball.y, legs[0].ball.z - legs[0].ankle.z) / RAD, claws = THREE.MathUtils.clamp((high - 24) / 20, 0, 1);
  const size = THREE.MathUtils.clamp(0.4 + (0.6 * (legs[0].thigh + legs[0].shin)) / (0.455 * H), 0.8, 1);
  const fitted = (g: Gait): Gait => ({ ...g, stride: g.stride * size, reach: g.reach * size, toe: g.toe * (1 - 0.6 * claws), heel: g.heel * (1 - claws) });

  /** Arms hang from the chest; `swing` + is forward. */
  const arm = (chest: THREE.Quaternion, swing: number, elbow: number, out: number): [THREE.Quaternion, THREE.Quaternion] => {
    const upper = chest.clone().multiply(rot(Z, out)).multiply(rot(X, -swing));
    return [upper, upper.clone().multiply(rot(X, -elbow))];
  };

  const gait = (g: Gait, back = false) => (at0: number): Frame => {
    const behind = g.elbow > 45 ? 9 : 0;          // running, the elbows drive back more than forward
    const u = back ? (1 - at0) % 1 : at0, a = u * TAU, sig = Math.cos(a), mid = Math.sin(a);
    const feet = legs.map((l, i) => {
      const v = (u + i * 0.5) % 1, dx = -l.ankle.x * g.narrow, travel = g.stride * g.stance * H, start = g.reach * H, end = start - travel;
      if (v < g.stance) {
        const k = v / g.stance;
        return planted(l, dx, start - travel * k, g.heel * (1 - ease(k, 0, 0.2)) + g.toe * ease(k, 0.48, 1));
      }
      const k = (v - g.stance) / (1 - g.stance), from = planted(l, dx, end, g.toe), to = planted(l, dx, start, g.heel);
      const s = THREE.MathUtils.lerp(k, ease(k, 0, 1), 0.6), ankle = from.ankle.clone().lerp(to.ankle, s);
      ankle.y += g.lift * H * Math.sin(Math.PI * Math.min(1, k ** 0.8)) ** 1.3;
      return { ankle, pitch: THREE.MathUtils.lerp(g.toe, g.heel, ease(k, 0.1, 0.92)) };
    }) as [Foot, Foot];
    const hipsTurn = body(g.lean * 0.5, -g.hipTurn * sig, 2.4 * mid), chest = body(g.lean, g.hipTurn * 1.15 * sig, -1.2 * mid);
    const [la, lf] = arm(chest, -g.arms * sig - behind, g.elbow - g.pump * sig, 2), [ra, rf] = arm(chest, g.arms * sig - behind, g.elbow + g.pump * sig, -2);
    return {
      hips: new THREE.Vector3(g.sway * H * mid, (-g.sink - g.bounce * Math.cos(2 * (a - g.stance * Math.PI))) * H, 0),
      turn: { Hips: hipsTurn, Spine: hipsTurn.clone().slerp(chest, 0.35), Spine1: hipsTurn.clone().slerp(chest, 0.7), Spine2: chest, Neck: chest.clone().slerp(new THREE.Quaternion(), 0.55), Head: rot(X, g.lean * 0.15), LeftArm: la, LeftForeArm: lf, RightArm: ra, RightForeArm: rf },
      feet,
    };
  };

  /** Nine seconds at ease: three breaths, the weight going from one leg to the other, a look to each side. */
  const idle = (u: number): Frame => {
    const breath = 0.5 - 0.5 * Math.cos(u * 3 * TAU), late = 0.5 - 0.5 * Math.cos(u * 3 * TAU - 0.7), w = Math.sin(u * TAU), weight = w * (1.5 - 0.5 * w * w), after = Math.sin(u * TAU - 0.35);
    const look = 15 * (ease(u, 0.12, 0.2) - ease(u, 0.36, 0.45)) - 13 * (ease(u, 0.6, 0.68) - ease(u, 0.84, 0.93));
    const hipsTurn = body(0, 2.2 * weight, 1.8 * weight), chest = body(-1.8 * breath, 1.2 * after - look * -0.12, -1.5 * after);
    const [la, lf] = arm(chest, 1.5 * after + 1.2 * late, 3 + 3 * late - 1.5 * after, 1.4 * late), [ra, rf] = arm(chest, -1.5 * after + 1.2 * late, 3 + 3 * late + 1.5 * after, -1.4 * late);
    return {
      hips: new THREE.Vector3(0.017 * weight * H, (-0.003 + 0.002 * breath) * H, 0),
      turn: { Hips: hipsTurn, Spine: hipsTurn.clone().slerp(chest, 0.35), Spine1: hipsTurn.clone().slerp(chest, 0.7), Spine2: chest, Neck: body(-1, look * 0.4), Head: body(-2.5 - 0.8 * breath, look), LeftArm: la, LeftForeArm: lf, RightArm: ra, RightForeArm: rf },
      feet: legs.map((l) => planted(l, 0, 0, 0)) as [Foot, Foot],
    };
  };

  /** A quick step to the side, off the far leg: the near foot reaches out, the far one follows, and he lands on soft knees. */
  const step = (dir: 1 | -1) => (u: number): Frame => {
    const reach = ease(u, 0, 0.35) * (1 - ease(u, 0.45, 1)), push = ease(u, 0, 0.4) * (1 - ease(u, 0.5, 0.95)), low = Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.8, tip = -dir * 7 * reach;
    const feet = legs.map((l) => {
      const near = l.side === dir, f = planted(l, dir * H * (near ? 0.13 * reach : -0.15 * push), 0, near ? 0 : 26 * push);
      f.ankle.y += H * (near ? 0.045 * Math.sin(Math.PI * Math.min(1, u / 0.55)) : 0.05 * Math.sin(Math.PI * THREE.MathUtils.clamp((u - 0.4) / 0.6, 0, 1)));
      return f;
    }) as [Foot, Foot];
    const hipsTurn = body(2 * low, 0, tip * 0.6), chest = body(4 * low, dir * -4 * reach, tip * 0.4);
    const [la, lf] = arm(chest, 6 * low, 10 + 22 * low, 9 * low), [ra, rf] = arm(chest, 6 * low, 10 + 22 * low, -9 * low);
    return {
      hips: new THREE.Vector3(dir * 0.02 * reach * H, -0.04 * low * H, 0),
      turn: { Hips: hipsTurn, Spine: hipsTurn.clone().slerp(chest, 0.35), Spine1: hipsTurn.clone().slerp(chest, 0.7), Spine2: chest, Neck: rot(X, 1), Head: new THREE.Quaternion(), LeftArm: la, LeftForeArm: lf, RightArm: ra, RightForeArm: rf },
      feet,
    };
  };

  const walk = fitted(WALK), back = fitted(BACK), run = fitted(RUN);
  return {
    clips: [
      bake('idle', 9, 72, true, idle),
      bake('walk_fwd', 1, 32, true, gait(walk)), bake('walk_back', 1, 32, true, gait(back, true)), bake('run', 1, 32, true, gait(run)),
      // the burst he starts a run with: the first driving stride
      bake('dash', 0.18, 8, false, (u) => gait({ ...run, lean: 7 + 7 * Math.sin(Math.PI * u) })(0.02 + 0.3 * u)),
      bake('step_l', 0.2, 10, false, step(1)), bake('step_r', 0.2, 10, false, step(-1)),
    ],
    pace: new Map([['walk_fwd', walk.stride * H], ['walk_back', back.stride * H], ['run', run.stride * H]]),
  };
}
