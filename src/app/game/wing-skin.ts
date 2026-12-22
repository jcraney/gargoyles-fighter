import * as THREE from 'three';

/**
 * Makes wing skin hang and move like leather. Between the wing's bones it sags, folds towards the wrist and ripples as he moves;
 * along the bones it stays put. Runs in the vertex shader, so it works on any skinned wing whose bones are called Wing_*.
 */
export class WingSkin {
  /** Copies of the model's materials, used by the wings only. */
  readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly u = { wingTime: { value: 0 }, wingFill: { value: 0 }, wingFlow: { value: 0 }, wingFold: { value: 0 }, wingWorn: { value: 0 } };

  static find(model: THREE.Object3D): WingSkin | null {
    const s = new WingSkin();
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && !m.userData['outline'] && !Array.isArray(m.material) && (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) s.dress(m);
    });
    return s.materials.length ? s : null;
  }

  /** fill: how far the air pushes the skin out behind him (negative: in front); flow: ripples; fold: loose folds; worn: 1 as a cloak. All in body heights. */
  update(dt: number, fill: number, flow: number, fold: number, worn: number): void {
    const u = this.u;
    u.wingTime.value = (u.wingTime.value + dt) % 1000;
    u.wingFill.value = fill; u.wingFlow.value = flow; u.wingFold.value = fold; u.wingWorn.value = worn;
  }

  private dress(mesh: THREE.SkinnedMesh): void {
    const g = mesh.geometry, bones = mesh.skeleton.bones, isWing = bones.map((b) => /^Wing_/.test(b.name));
    const si = g.attributes['skinIndex'], sw = g.attributes['skinWeight'], pos = g.attributes['position'], nor = g.attributes['normal'], n = pos.count;
    const share = new Float32Array(n);
    let any = false;
    for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) if (isWing[si.getComponent(i, k)]) share[i] += sw.getComponent(i, k); any ||= share[i] > 0.5; }
    if (!any) return;

    const toMesh = mesh.bindMatrixInverse, rest = new Map<string, THREE.Vector3>();
    bones.forEach((b, i) => { if (isWing[i]) rest.set(b.name, new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(toMesh)); });
    const head = bones.findIndex((b) => /Head$/.test(b.name));
    const H = (head < 0 ? 0.88 : new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[head].clone().invert()).applyMatrix4(toMesh).y) / 0.88;
    const wings = [1, -1].map((side) => ({ side, ...struts(rest, side > 0 ? 'L' : 'R') }));

    const P = new THREE.Vector3(), Q = new THREE.Vector3(), cell = 0.03 * H, sheet = new Map<string, THREE.Vector3>();
    const key = (x: number, y: number, z: number) => `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
    for (let i = 0; i < n; i++) {
      if (share[i] < 0.02) continue;
      const k = key(pos.getX(i), pos.getY(i), pos.getZ(i)), s = Math.sign(-nor.getZ(i)) || 1, v = sheet.get(k) ?? sheet.set(k, new THREE.Vector3()).get(k)!;
      v.x += nor.getX(i) * s; v.y += nor.getY(i) * s; v.z += nor.getZ(i) * s;
    }
    const dir = new Float32Array(n * 4), fan = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (share[i] < 0.02) continue;
      P.fromBufferAttribute(pos, i);
      const w = wings[P.x > 0 ? 0 : 1];
      if (!w.lines.length) continue;
      let d = Infinity;
      for (const [a, b] of w.lines) d = Math.min(d, segment(P, a, b));
      // the way out of the skin, shared by its front and back so the two never part
      Q.set(0, 0, 0);
      const cx = Math.round(P.x / cell), cy = Math.round(P.y / cell), cz = Math.round(P.z / cell);
      for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { const v = sheet.get(`${cx + x},${cy + y},${cz + z}`); if (v) Q.add(v); }
      Q.normalize();
      const loose = smooth(d / H, 0.007, 0.05) * smooth((w.wrist.y - P.y) / H, 0.0, 0.12) * smooth(P.distanceTo(w.root) / H, 0.03, 0.14) * smooth(share[i], 0.6, 1) * (w.fingers ? 1 : 0.45);
      dir.set([Q.x, Q.y, Q.z, loose], i * 4);
      const x = (P.x - w.wrist.x) * w.side, y = P.y - w.wrist.y;
      fan.set([Math.atan2(y, x), Math.hypot(x, y) / H, w.side], i * 3);
    }
    g.setAttribute('wingDir', new THREE.BufferAttribute(dir, 4));
    g.setAttribute('wingFan', new THREE.BufferAttribute(fan, 3));

    const mat = (mesh.material as THREE.MeshStandardMaterial).clone(), u = this.u;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { wingH: { value: H } });
      sh.vertexShader = DECLARE + sh.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + MOVE)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += wingOff;');
      sh.fragmentShader = 'varying vec3 vWing;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + GRAIN);
    };
    mat.customProgramCacheKey = () => 'wing-skin';
    mesh.material = mat;
    this.materials.push(mat);
  }
}

/** Rest-pose bone lines of one wing. */
function struts(rest: Map<string, THREE.Vector3>, s: string): { lines: [THREE.Vector3, THREE.Vector3][]; wrist: THREE.Vector3; root: THREE.Vector3; fingers: boolean } {
  const at = (n: string) => rest.get(`Wing_${s}_${n}`), lines: [THREE.Vector3, THREE.Vector3][] = [], root = at('Root');
  const onward = (a: THREE.Vector3, b: THREE.Vector3) => b.clone().add(b.clone().sub(a).multiplyScalar(1.1));
  const first = at('F1_1'), arm = at('Arm');
  if (root && arm && first) {
    lines.push([root, arm], [arm, first]);
    for (let f = 1; at(`F${f}_1`); f++) {
      let i = 1;
      for (; at(`F${f}_${i + 1}`); i++) lines.push([at(`F${f}_${i}`)!, at(`F${f}_${i + 1}`)!]);
      if (i > 1) lines.push([at(`F${f}_${i}`)!, onward(at(`F${f}_${i - 1}`)!, at(`F${f}_${i}`)!)]);
    }
    return { lines, wrist: first, root, fingers: true };
  }
  const mid = at('Mid'), tip = at('Tip');
  if (root && mid && tip) lines.push([root, mid], [mid, tip], [tip, onward(mid, tip)]);
  return { lines, wrist: mid ?? new THREE.Vector3(), root: root ?? new THREE.Vector3(), fingers: false };
}

const AB = new THREE.Vector3(), AP = new THREE.Vector3();
function segment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  AB.subVectors(b, a); AP.subVectors(p, a);
  return AP.addScaledVector(AB, -THREE.MathUtils.clamp(AP.dot(AB) / Math.max(AB.lengthSq(), 1e-9), 0, 1)).length();
}
const smooth = THREE.MathUtils.smoothstep;

const DECLARE = /* glsl */ `
attribute vec4 wingDir;
attribute vec3 wingFan;
uniform float wingTime, wingFill, wingFlow, wingFold, wingWorn, wingH;
varying vec3 vWing;
`;

// height of the skin above its rest surface as a function of angle round the wrist (a) and distance from it (r), with its slopes for the shading
const MOVE = /* glsl */ `
vec3 wingOff = vec3(0.0);
vWing = vec3(wingFan.xy, wingDir.w);
if (wingDir.w > 0.0) {
  float a = wingFan.x, r = wingFan.y, t = wingTime, reach = smoothstep(0.05, 0.45, r);
  float p1 = 9.0 * r - 2.3 * t + 3.0 * a + wingFan.z, p2 = 17.0 * r - 3.7 * t - 6.0 * a, bend = 1.3 * sin(5.0 * r + 0.35 * t);
  float p3 = 21.0 * a + bend, p4 = 34.0 * a - 1.7 * bend + 2.0;
  float flow = wingFlow * reach, fold = wingFold * reach;
  float h = wingFill * reach + flow * (0.65 * sin(p1) + 0.35 * sin(p2)) + fold * (0.7 * sin(p3) + 0.3 * sin(p4) + wingWorn);
  float dr = flow * (5.85 * cos(p1) + 5.95 * cos(p2));
  float da = flow * (1.95 * cos(p1) - 2.1 * cos(p2)) + fold * (14.7 * cos(p3) + 10.2 * cos(p4));
  vec3 out_ = normalize(wingDir.xyz + 1e-6), radial = vec3(cos(a) * wingFan.z, sin(a), 0.0), round_ = vec3(-sin(a) * wingFan.z, cos(a), 0.0);
  radial = normalize(radial - out_ * dot(radial, out_)); round_ = normalize(round_ - out_ * dot(round_, out_));
  wingOff = out_ * h * wingDir.w * wingH;
  vec3 slope = (radial * dr + round_ * da / max(r, 0.12)) * wingDir.w;
  objectNormal = normalize(objectNormal - slope * dot(objectNormal, out_));
}
`;

// fine creases, too small for the mesh: they run towards the wrist and fade out along the bones
const GRAIN = /* glsl */ `
if (vWing.z > 0.01) {
  float a = vWing.x, r = vWing.y, wander = 0.9 * sin(13.0 * r) + 0.5 * sin(29.0 * r + 4.0 * a);
  float crease = 0.5 * sin(95.0 * a + 2.2 * wander) + 0.3 * sin(163.0 * a - 3.1 * wander) + 0.35 * sin(120.0 * r + 5.0 * sin(24.0 * a));
  float hh = crease * 0.0011 * vWing.z * smoothstep(0.04, 0.3, r) * 2.4;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2);
  normal = normalize(abs(det) * normal - g);
}
`;
