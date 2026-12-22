import * as THREE from 'three';

export type Points = Record<string, [number, number, number]>;

const SIZE = 640;
const pointsShader = {
  vertexShader: 'varying float z; void main() { vec4 p = modelMatrix * vec4(position, 1.0); z = p.z; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: 'varying float z; void main() { gl_FragColor = vec4(z, 0.0, 0.0, 1.0); }',
};

/** The model seen from the front: how deep its first solid part starts and ends at every spot. Model units, y up, z forward. */
export class Outline {
  readonly floor: number;
  readonly head: number;
  readonly middle: number;
  private readonly near: Float32Array;
  private readonly far: Float32Array;
  private readonly left: number;
  private readonly low: number;
  private readonly step: number;

  constructor(renderer: THREE.WebGLRenderer, model: THREE.Object3D) {
    const parent = model.parent, scene = new THREE.Scene();
    scene.add(model);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model), span = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 1.04;
    const x = (box.min.x + box.max.x) / 2, y = (box.min.y + box.max.y) / 2, deep = box.max.z - box.min.z;
    const camera = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0.01 * span, deep + span);
    camera.position.set(x, y, box.max.z + span / 2);
    this.left = x - span / 2;
    this.low = y - span / 2;
    this.step = span / SIZE;
    const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.FloatType }), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    const shoot = (side: THREE.Side): Float32Array => {
      const material = new THREE.ShaderMaterial({ ...pointsShader, side }), out = new Float32Array(SIZE * SIZE * 4);
      scene.overrideMaterial = material;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, out);
      material.dispose();
      return Float32Array.from({ length: SIZE * SIZE }, (_, i) => (out[i * 4 + 3] > 0.5 ? out[i * 4] : NaN));
    };
    this.near = shoot(THREE.FrontSide);
    this.far = shoot(THREE.BackSide);
    renderer.setRenderTarget(null);
    renderer.setClearColor(colour, alpha);
    target.dispose();
    parent?.add(model);
    model.updateMatrixWorld(true);

    this.floor = box.min.y;
    const tall = box.max.y - box.min.y;
    this.middle = Math.abs(x) > tall * 0.15 ? x : 0;                      // a tail to one side must not shift the body
    let head = box.max.y;
    for (; head > this.floor; head -= this.step) if ([-0.01, 0, 0.01].some((d) => this.thick(this.middle + d * tall, head) > 0.02 * tall)) break;
    this.head = head;
  }

  private at(x: number, y: number): number {
    const i = Math.floor((x - this.left) / this.step), j = Math.floor((y - this.low) / this.step);
    return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : j * SIZE + i;
  }
  front(x: number, y: number): number { const i = this.at(x, y); return i < 0 ? NaN : this.near[i]; }
  /** Thickness of the first solid part, 0 where there is none. */
  thick(x: number, y: number): number { const i = this.at(x, y); return i < 0 ? 0 : Math.max(this.near[i] - this.far[i], 0) || 0; }
  /** The middle of the first solid part. */
  mid(x: number, y: number): number { return this.front(x, y) - this.thick(x, y) / 2; }
}

/** How far the limb under (x, y) reaches in direction (dx, dy); Infinity when no edge is close. */
function edge(o: Outline, x: number, y: number, dx: number, dy: number, h: number, most = 0.075): number {
  const z = o.front(x, y);
  for (let d = 0.006 * h; d < most * h; d += 0.006 * h) {
    const px = x + dx * d, py = y + dy * d;
    if (o.thick(px, py) < 0.012 * h || Math.abs(o.front(px, py) - z) > 0.05 * h) return d;
  }
  return Infinity;
}

/** 1 when the line runs down the middle of a limb, 0 when it is off the model. */
function along(o: Outline, x: number, y: number, dx: number, dy: number, length: number, h: number): number {
  let sum = 0;
  const N = 5;
  for (let i = 1; i <= N; i++) {
    const px = x + dx * length * (i / N), py = y + dy * length * (i / N), t = o.thick(px, py);
    if (t < 0.012 * h || t > 0.17 * h) continue;
    const a = edge(o, px, py, -dy, dx, h), b = edge(o, px, py, dy, -dx, h);
    sum += isFinite(a) && isFinite(b) ? 1 - Math.abs(a - b) / (a + b) : isFinite(a) || isFinite(b) ? 0.3 : 0.1;
  }
  return sum / N;
}

/** Fits one character's points to another body: scaled to its proportions, arms turned to where its arms are. Points in `keep` stay and steer the rest. */
export function fitPoints(from: Points, source: Outline, keep: Points, target: Outline): Points {
  const out: Points = {}, k = (target.head - target.floor) / (source.head - source.floor);
  const heights: [number, number][] = [[source.floor, target.floor]];
  for (const n of ['groin', 'chin']) if (from[n]) heights.push([from[n][1], keep[n]?.[1] ?? target.floor + (from[n][1] - source.floor) * k]);
  const y = (v: number): number => {
    const i = Math.max(1, heights.findIndex(([s]) => v <= s)), last = v > heights[heights.length - 1][0];
    if (last || heights.length < 2) { const [s, t] = heights[heights.length - 1]; return t + (v - s) * k; }
    const [a, A] = heights[i - 1], [b, B] = heights[i];
    return A + ((v - a) / (b - a)) * (B - A);
  };
  const size = keep['chin'] && from['chin'] ? (keep['chin'][1] - target.floor) / (from['chin'][1] - source.floor) : k;
  const h = (target.head - target.floor) || 1, sx = from['chin']?.[0] ?? source.middle, tx = keep['chin']?.[0] ?? target.middle;
  const chest = from['groin'] && from['chin'] ? from['groin'][1] * 0.45 + from['chin'][1] * 0.55 : (source.floor + source.head) * 0.35;
  const sz = source.mid(sx, chest) || 0, tz = target.mid(tx, y(chest)) || 0;
  for (const [n, p] of Object.entries(from)) out[n] = keep[n] ?? [tx + (p[0] - sx) * size, y(p[1]), tz + (p[2] - sz) * size];

  /** Depth like a click would give; a spot just beside the limb moves onto it, but never onto a tail or wing far behind it. */
  const settle = (n: string, reach = 0.05): void => {
    const p = out[n];
    if (!p || keep[n]) return;
    for (let r = 0; r <= reach * h; r += 0.005 * h) for (let i = 0; i < (r ? 16 : 1); i++) {
      const px = p[0] + r * Math.cos((i * Math.PI) / 8), py = p[1] + r * Math.sin((i * Math.PI) / 8);
      if (target.thick(px, py) > 0.012 * h && Math.abs(target.mid(px, py) - p[2]) < 0.12 * h) { out[n] = [px, py, target.mid(px, py)]; return; }
    }
  };
  for (const n of ['chin', 'groin']) settle(n);
  const arms: Record<string, { best: number; turn: [number, number, number] }> = {};
  const swing = (s: string, use?: [number, number, number]): void => {
    const [sh, el, wr] = ['shoulder', 'elbow', 'wrist'].map((n) => `${n}_${s}`), side = s === 'L' ? 1 : -1;
    settle(sh);
    if (from[sh] && from[el] && from[wr]) {
      const flat = (a: string, b: string): [number, number] => {
        const d = from[b].map((v, i) => (v - from[a][i]) * size), l = Math.hypot(...d), a2 = Math.atan2(d[1], d[0] * side);
        return [l, a2];                                                   // true length, angle in the front view (0 is straight out)
      };
      const [upper, u0] = flat(sh, el), [fore, f0] = flat(el, wr), tip = `finger_${s}`, [hand, h0] = from[tip] ? flat(wr, tip) : [0.09 * h, f0];
      const start = out[sh], rad = Math.PI / 180;
      let best = -Infinity, turn: [number, number, number] = use ?? [0, 0, 1];
      const elbow = keep[el];
      if (!use) for (const f of [0.84, 0.92, 1, 1.08, 1.16]) for (let a = -110; a <= 30; a += 2.5) {
        const dx = Math.cos(u0 + a * rad) * side, dy = Math.sin(u0 + a * rad);
        if (u0 / rad + a < -100) continue;
        const one = along(target, start[0], start[1], dx, dy, upper * f, h);
        const ex = elbow?.[0] ?? start[0] + dx * upper * f, ey = elbow?.[1] ?? start[1] + dy * upper * f;
        if ((!elbow && one < 0.15) || target.thick(ex, ey) < 0.012 * h) continue;
        for (let b = -50; b <= 50; b += 2.5) {
          const gx = Math.cos(f0 + (a + b) * rad) * side, gy = Math.sin(f0 + (a + b) * rad), wx = ex + gx * fore * f, wy = ey + gy * fore * f;
          const hx = Math.cos(h0 + (a + b) * rad) * side, hy = Math.sin(h0 + (a + b) * rad), reach = hand * f;
          const inside = target.thick(wx + hx * reach * 0.95, wy + hy * reach * 0.95) > 0.012 * h, ends = target.thick(wx + hx * reach * 1.25, wy + hy * reach * 1.25) < 0.012 * h;
          const score = one + along(target, ex, ey, gx, gy, fore * f, h) + 0.4 * along(target, wx, wy, hx, hy, reach * 0.9, h) + (inside && ends ? 0.3 : 0) - Math.abs(a) * 0.0008 - Math.abs(b) * 0.003 - Math.abs(f - 1) * 1.6;
          if (score > best) { best = score; turn = [a, b, f]; }
        }
      }
      if (!use) { arms[s] = { best, turn }; return; }
      const [a, b, f] = turn;
      const place = (n: string, base: string, angle: number): void => {
        if (!from[n] || keep[n]) return;
        const [l, a2] = flat(base, n);
        const d = from[n].map((v, i) => (v - from[base][i]) * size), across = Math.hypot(d[0], d[1]);
        const long = (n.startsWith('thumb') ? across : l) * f;             // the thumb may point forward, which the front view does not show
        out[n] = [out[base][0] + Math.cos(a2 + angle * rad) * long * side, out[base][1] + Math.sin(a2 + angle * rad) * long, out[base][2] + d[2]];
      };
      place(el, sh, a); settle(el);
      place(wr, el, a + b); settle(wr);
      place(tip, wr, a + b); settle(tip);
      place(`thumb_${s}`, wr, a + b); settle(`thumb_${s}`);
    }
  };
  for (const s of ['L', 'R']) swing(s);
  const { L, R } = arms;
  if (L && R && Math.abs(L.turn[0] - R.turn[0]) < 25 && Math.abs(L.turn[1] - R.turn[1]) < 40) (L.best > R.best ? R : L).turn = (L.best > R.best ? L : R).turn;   // same pose on both sides: trust the clearer one
  for (const s of ['L', 'R']) {
    if (arms[s]) swing(s, arms[s].turn);
    for (const n of [`knee_${s}`, `ankle_${s}`]) {                         // to the middle of the leg at that height
      if (!out[n] || keep[n]) continue;
      settle(n, 0.08);
      const [px, py] = out[n], shin = py + (n.startsWith('ankle') ? 0.03 * h : 0);   // the foot is too wide to tell the middle of an ankle
      const r = edge(target, px, shin, 1, 0, h, 0.14), l = edge(target, px, shin, -1, 0, h, 0.14);
      if (isFinite(r) && isFinite(l)) { out[n] = [px + (r - l) / 2, py, out[n][2]]; settle(n); }
    }
  }
  return out;
}
