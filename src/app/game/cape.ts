import * as THREE from 'three';

/**
 * Wings worn as a cape. The wing bones can only fold the wing roughly round the body; this lays the skin on a cape hung from the shoulders:
 * the wing claws clasp at the throat, the long outer finger becomes the front edge, the inner panel closes the back.
 * The result is a morph target on each wing, so it costs nothing per frame. Needs the flat wing drawing that cut_tarn.py stores in uv1/uv2.
 */

// the wing's struts in the flat drawing (x, height; body heights), all starting at the wrist. The last one is the wing arm, run on down the body side.
const STRUTS: readonly (readonly [number, number])[][] = [
  [[0.187, 0.985], [0.364, 0.787], [0.41, 0.547], [0.396, 0.347], [0.358, 0.16], [0.308, 0.01]],
  [[0.187, 0.985], [0.295, 0.783], [0.306, 0.653], [0.293, 0.49], [0.291, 0.48]],
  [[0.187, 0.985], [0.222, 0.79], [0.207, 0.687], [0.187, 0.613], [0.185, 0.605]],
  [[0.187, 0.985], [0.157, 0.863], [0.108, 0.817], [0.08, 0.715]],
];
const WRIST = STRUTS[0][0];
/** Where round the body each strut hangs, in degrees from the front. */
const HANG = [30, 82, 134, 179];
/** Length change past the shoulders for each strut. The front edge is taken up so its tips clear the floor; the back keeps its natural taper up to where the wings join. */
const LONGER = [-0.24, 0, 0, 0];
const CLASP = { x: 0.03, y: 0.8 };
const NT = 72, STEP = 0.01, MARCH = 130, FAN = 49, GAP = 0.027;

interface Cape { lookup(t: number, rho: number, out: THREE.Vector3): THREE.Vector3 }
const DEG = Math.PI / 180;

/** Taut cloth profiles: for every direction, the outline of the body seen from the side, pulled straight and dropped to the floor. */
function profiles(body: THREE.Vector3[], H: number, axis: THREE.Vector3): { at(theta: number, s: number): [number, number]; floorAt(theta: number): number } {
  const bins: [number, number][][] = Array.from({ length: NT }, () => []);
  for (const p of body) {
    const x = (p.x - axis.x) / H, z = (p.z - axis.z) / H, y = p.y / H, r = Math.hypot(x, z);
    if (y < 0.42 || y > 0.9 || (y > 0.86 && r > 0.1)) continue;
    const t = Math.round(((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * NT);
    for (let k = -2; k <= 2; k++) bins[(t + k + NT) % NT].push([r * Math.cos(k * 2 * Math.PI / NT), y]);
  }
  const N = 160;
  let lines = bins.map((pts) => {
    const chain: [number, number][] = [[0.07, 0.852]];
    // gift wrapping from the collar outward: always the next point that keeps every other one inside
    for (let guard = 0; guard < 60; guard++) {
      const [r, y] = chain[chain.length - 1];
      let best: [number, number] | null = null, slope = -Infinity;
      for (const [pr, py] of pts) if (pr > r + 0.004) { const m = (py - y) / (pr - r); if (m > slope && py < y + 0.01) { slope = m; best = [pr, py]; } }
      if (!best) break;
      chain.push(best);
    }
    const [er, ey] = chain[chain.length - 1];
    chain.push([er + 0.012, ey - 0.06], [er + 0.012 + ey * 0.05, 0.012]);
    const out: [number, number][] = [];
    let seg = 0, along = 0;
    for (let i = 0; i < N; i++) {
      const s = i * STEP;
      while (seg < chain.length - 2 && s - along > Math.hypot(chain[seg + 1][0] - chain[seg][0], chain[seg + 1][1] - chain[seg][1])) { along += Math.hypot(chain[seg + 1][0] - chain[seg][0], chain[seg + 1][1] - chain[seg][1]); seg++; }
      const [a, b] = [chain[seg], chain[seg + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.min(1, (s - along) / l);
      out.push([a[0] + (b[0] - a[0]) * k + GAP, a[1] + (b[1] - a[1]) * k + GAP * 0.5]);
    }
    return out;
  });
  for (let pass = 0; pass < 6; pass++) lines = lines.map((l, t) => l.map((p, i) => {
    const a = lines[(t + 1) % NT][i], b = lines[(t + NT - 1) % NT][i];
    return [Math.max(p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[0] - 0.004), p[1] * 0.5 + (a[1] + b[1]) * 0.25] as [number, number];
  }));
  const at = (theta: number, s: number): [number, number] => {
    const u = ((theta / (2 * Math.PI) + 2) % 1) * NT, t = Math.floor(u) % NT, f = u - Math.floor(u), i = Math.min(N - 2, Math.max(0, s / STEP)), k = Math.floor(i), g = i - k;
    const mix = (j: 0 | 1) => { const a = lines[t], b = lines[(t + 1) % NT]; return (a[k][j] * (1 - g) + a[k + 1][j] * g) * (1 - f) + (b[k][j] * (1 - g) + b[k + 1][j] * g) * f; };
    return [mix(0), mix(1)];
  };
  return { at, floorAt: (theta) => { let s = 0; while (s < N * STEP && at(theta, s)[1] > 0.03) s += STEP; return s; } };
}

function buildCape(body: THREE.Vector3[], H: number, axis: THREE.Vector3, side: number): Cape {
  const p = profiles(body, H, axis), start = 14 * DEG;
  const table: THREE.Vector3[][] = [];
  for (let f = 0; f < FAN; f++) {
    const t = (f / (FAN - 1)) * (HANG.length - 1), k = Math.min(HANG.length - 2, Math.floor(t)), goal = (HANG[k] + (HANG[k + 1] - HANG[k]) * (t - k)) * DEG;
    let theta = start, s = 0;
    const row: THREE.Vector3[] = [];
    for (let i = 0; i < MARCH; i++) {
      const [r, y] = p.at(theta * side, s);
      row.push(new THREE.Vector3(axis.x + Math.sin(theta) * side * r * H, y * H, axis.z + Math.cos(theta) * r * H));
      // round the neck first, then ever steeper down; what is too long for him trails back along the floor
      const floor = y < 0.035, turn = floor ? 0.9 : Math.min(0.93, Math.max(0, (goal - theta) * r) / 0.06);
      theta += (turn * STEP) / Math.max(r, 0.05);
      if (!floor) s += Math.sqrt(1 - Math.min(1, turn * turn)) * STEP;
    }
    table.push(row);
  }
  const clasp = new THREE.Vector3(axis.x + CLASP.x * H * side, CLASP.y * H, table[0][0].z);
  for (const row of table) for (let i = 0; i < 9; i++) row[i].lerp(clasp, (1 - i / 9) ** 2);
  return {
    lookup(t, rho, out) {
      const a = THREE.MathUtils.clamp((t / (HANG.length - 1)) * (FAN - 1), 0, FAN - 1.001), b = THREE.MathUtils.clamp(rho / STEP, 0, MARCH - 1.001), i = Math.floor(a), j = Math.floor(b);
      return out.copy(table[i][j]).lerp(table[i][j + 1], b - j).lerp(V.copy(table[i + 1][j]).lerp(table[i + 1][j + 1], b - j), a - i);
    },
  };
}

/** Flat drawing → (which strut, how far along it). */
function fanCoords(x: number, z: number): { t: number; rho: number } {
  const near = STRUTS.map((line) => {
    let best = 9, rho = 0, run = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], dx = line[i + 1][0] - ax, dz = line[i + 1][1] - az, l = Math.hypot(dx, dz), k = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1);
      const d = Math.hypot(x - ax - dx * k, z - az - dz * k);
      if (d < best) { best = d; rho = run + k * l; }
      run += l;
    }
    return { d: best, rho };
  });
  let k = 0;
  for (let i = 1; i < near.length - 1; i++) if (near[i].d + near[i + 1].d < near[k].d + near[k + 1].d) k = i;
  const w = near[k].d / Math.max(1e-6, near[k].d + near[k + 1].d);
  const rho = near[k].rho * (1 - w) + near[k + 1].rho * w;
  return { t: k + w, rho: rho + Math.max(0, rho - 0.2) * (LONGER[k] * (1 - w) + LONGER[k + 1] * w) };
}

const V = new THREE.Vector3(), P = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), B = new THREE.Matrix4(), S = new THREE.Matrix4();

/**
 * Call with the model standing in the pose the cape is made for: body in its waiting clip, wing bones folded.
 * Returns the wing meshes; morph influence 0 turns the cape on.
 */
export function tailorCape(model: THREE.Object3D): THREE.SkinnedMesh[] {
  const wings: THREE.SkinnedMesh[] = [], body: THREE.Vector3[] = [];
  model.updateWorldMatrix(true, false);
  model.updateMatrixWorld(true); // not updateWorldMatrix(…, true): that leaves a skinned mesh's bindMatrixInverse stale, and the fighter may already stand in the arena
  const toModel = model.matrixWorld.clone().invert();
  let skipHead: Set<number>;
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.visible) return;
    const bones = m.skeleton.bones, used = new Set<string>(), si = m.geometry.attributes['skinIndex'];
    for (let i = 0; i < si.count; i += 37) used.add(bones[si.getX(i)].name);
    if ([...used].some((n) => /^Wing_/.test(n)) && m.geometry.attributes['uv2']) { wings.push(m); return; }
    if ([...used].some((n) => /^(Wing|Tail)_/.test(n))) return;
    skipHead = new Set(bones.map((b, i) => (/Head|Neck/.test(b.name) ? i : -1)));
    for (let i = 0; i < si.count; i++) if (!skipHead.has(si.getX(i))) body.push(m.localToWorld(m.getVertexPosition(i, new THREE.Vector3())).applyMatrix4(toModel));
  });
  const todo = wings.filter((w) => !w.geometry.userData['cape']);
  if (todo.length && body.length) {
    const top = body.reduce((h, p) => Math.max(h, p.y), 0), H = top / 0.86, axis = new THREE.Vector3();
    const chest = body.filter((p) => p.y > 0.6 * H && p.y < 0.8 * H);
    for (const p of chest) axis.addScaledVector(p, 1 / chest.length);
    axis.x = 0;
    for (const w of todo) drape(w, body, H, axis, toModel);
  }
  for (const w of wings) w.updateMorphTargets();
  return wings;
}

function drape(mesh: THREE.SkinnedMesh, body: THREE.Vector3[], H: number, axis: THREE.Vector3, toModel: THREE.Matrix4): void {
  const g = mesh.geometry, pos = g.attributes['position'], nor = g.attributes['normal'], n = pos.count, xz = g.attributes['uv1'], dep = g.attributes['uv2'];
  let sx = 0;
  for (let i = 0; i < n; i += 50) sx += pos.getX(i);
  const side = Math.sign(sx) || 1, cape = buildCape(body, H, axis, side);
  const target = new Float32Array(n * 3), thick = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = xz.getX(i), z = 1 - xz.getY(i), { t, rho } = fanCoords(x, z);
    cape.lookup(t, rho, P);
    thick[i] = dep.getX(i);
    const claw = Math.max(0, z - WRIST[1] - 0.004);
    if (claw > 0) { P.x += (-0.55 * claw * side + (x - WRIST[0]) * 0.5 * side) * H; P.y -= 0.8 * claw * H; P.z += (0.25 * claw + 0.012) * H; }
    P.toArray(target, i * 3);
  }
  // push the bones and the skin's thickness outward along the surface, then take the final normals from the finished shape
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(target, 3));
  shape.setIndex(g.index);
  const smooth = () => weldNormals(shape, g);
  const sheet = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    N.set(target[i * 3] - axis.x, 0, target[i * 3 + 2] - axis.z).normalize();
    N.y = THREE.MathUtils.smoothstep(target[i * 3 + 1] / H, 0.76, 0.86) * 1.5; N.normalize().toArray(sheet, i * 3);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) target[i * 3 + k] += sheet[i * 3 + k] * thick[i] * H * 0.8;
  relax(target, g, 14);
  const out = smooth();
  const dp = new Float32Array(n * 3), dn = new Float32Array(n * 3), fromModel = toModel.clone().invert(), si = g.attributes['skinIndex'], sw = g.attributes['skinWeight'];
  const chain = mesh.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, mesh.skeleton.boneInverses[i]));
  for (let i = 0; i < n; i++) {
    S.elements.fill(0);
    for (let k = 0; k < 4; k++) { const wt = sw.getComponent(i, k); if (wt) { B.copy(chain[si.getComponent(i, k)]); for (let e = 0; e < 16; e++) S.elements[e] += B.elements[e] * wt; } }
    // skinned = bindInverse * S * bind * position, shown through the mesh's own matrix
    M.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(S).multiply(mesh.bindMatrix).invert().multiply(fromModel);
    P.fromArray(target, i * 3).applyMatrix4(M);
    dp[i * 3] = P.x - pos.getX(i); dp[i * 3 + 1] = P.y - pos.getY(i); dp[i * 3 + 2] = P.z - pos.getZ(i);
    N.fromArray(out, i * 3).transformDirection(M);
    dn[i * 3] = N.x - nor.getX(i); dn[i * 3 + 1] = N.y - nor.getY(i); dn[i * 3 + 2] = N.z - nor.getZ(i);
  }
  g.morphTargetsRelative = true;
  g.morphAttributes['position'] = [new THREE.BufferAttribute(dp, 3)];
  g.morphAttributes['normal'] = [new THREE.BufferAttribute(dn, 3)];
  g.userData['cape'] = true;
}

/** Hanging skin has no small bumps: every point moves toward its neighbours. Points split by texture seams move together. */
function relax(target: Float32Array, source: THREE.BufferGeometry, passes: number): void {
  const pos = source.attributes['position'], index = source.index!, ids = new Map<string, number>(), id = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    if (!ids.has(k)) ids.set(k, ids.size);
    id[i] = ids.get(k)!;
  }
  const n = ids.size, edges = new Set<number>(), at = new Float32Array(n * 3), sum = new Float32Array(n * 3), count = new Uint16Array(n);
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 3; k++) at[id[i] * 3 + k] = target[i * 3 + k];
  for (let f = 0; f < index.count; f += 3) for (let e = 0; e < 3; e++) {
    const a = id[index.getX(f + e)], b = id[index.getX(f + ((e + 1) % 3))];
    if (a !== b) edges.add(Math.min(a, b) * n + Math.max(a, b));
  }
  const pairs = [...edges].map((e) => [Math.floor(e / n), e % n]);
  for (const [a, b] of pairs) { count[a]++; count[b]++; }
  for (let pass = 0; pass < passes; pass++) {
    sum.fill(0);
    for (const [a, b] of pairs) for (let k = 0; k < 3; k++) { sum[a * 3 + k] += at[b * 3 + k]; sum[b * 3 + k] += at[a * 3 + k]; }
    for (let i = 0; i < n; i++) if (count[i]) for (let k = 0; k < 3; k++) at[i * 3 + k] += (sum[i * 3 + k] / count[i] - at[i * 3 + k]) * 0.6;
  }
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 3; k++) target[i * 3 + k] = at[id[i] * 3 + k];
}

/** Vertex normals averaged across texture seams, where the mesh is split. */
function weldNormals(shape: THREE.BufferGeometry, source: THREE.BufferGeometry): Float32Array {
  shape.computeVertexNormals();
  const n = shape.attributes['normal'].array as Float32Array, pos = source.attributes['position'], sum = new Map<string, THREE.Vector3>(), keys: string[] = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    keys.push(k);
    const v = sum.get(k) ?? sum.set(k, new THREE.Vector3()).get(k)!;
    v.x += n[i * 3]; v.y += n[i * 3 + 1]; v.z += n[i * 3 + 2];
  }
  for (const v of sum.values()) v.normalize();
  keys.forEach((k, i) => sum.get(k)!.toArray(n, i * 3));
  return n;
}
