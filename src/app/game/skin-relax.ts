import * as THREE from 'three';

/** Where neighbouring skin follows such different bones that it would tear when they part (0 = same bones, 2 = nothing in common). */
const TORN = 0.55;
/** How many rings of skin around a tear share the stretch, and how long it is evened out. */
const RINGS = 9, ROUNDS = 26;

/**
 * Evens out the seams of a rigged model: thigh against tail, arm against wing, leg against leg. Skin that is joined there is handed over
 * from one bone to the next over a wide band instead of from one triangle to the next. Everything away from a seam stays as it was rigged.
 * `rigid` names bones whose skin may not be touched, such as metal wings.
 */
export function relaxSkin(mesh: THREE.SkinnedMesh, rigid?: RegExp): number {
  const g = mesh.geometry, pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), index = g.index;
  if (!index || !si || !sw || g.userData['relaxed']) return 0;
  g.userData['relaxed'] = true;
  const bones = mesh.skeleton.bones.length, stiff = mesh.skeleton.bones.map((b) => !!rigid?.test(b.name));
  // points that lie on each other (cut open for the texture) are one point here, or the seam would open there
  const at = new Map<string, number>(), id = new Uint32Array(pos.count), first: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    let n = at.get(k);
    if (n === undefined) { n = first.length; at.set(k, n); first.push(i); }
    id[i] = n;
  }
  const N = first.length, near: Set<number>[] = Array.from({ length: N }, () => new Set<number>());
  for (let t = 0; t < index.count; t += 3) {
    const a = id[index.getX(t)], b = id[index.getX(t + 1)], c = id[index.getX(t + 2)];
    if (a !== b) { near[a].add(b); near[b].add(a); }
    if (b !== c) { near[b].add(c); near[c].add(b); }
    if (a !== c) { near[a].add(c); near[c].add(a); }
  }
  let W = new Float32Array(N * bones);
  const fixed = new Uint8Array(N);
  for (let n = 0; n < N; n++) for (let k = 0; k < 4; k++) {
    const b = si.getComponent(first[n], k), w = sw.getComponent(first[n], k);
    W[n * bones + b] += w;
    if (w > 0.02 && stiff[b]) fixed[n] = 1;
  }
  const differ = (a: number, b: number): number => { let d = 0; for (let j = 0; j < bones; j++) d += Math.abs(W[a * bones + j] - W[b * bones + j]); return d; };
  const zone = new Uint8Array(N);
  let edge: number[] = [];
  for (let a = 0; a < N; a++) if (!fixed[a]) for (const b of near[a]) if (!fixed[b] && differ(a, b) > TORN) { zone[a] = 1; edge.push(a); break; }
  const torn = edge.length;
  if (!torn) return 0;
  for (let r = 0; r < RINGS; r++) {
    const next: number[] = [];
    for (const a of edge) for (const b of near[a]) if (!zone[b] && !fixed[b]) { zone[b] = 1; next.push(b); }
    edge = next;
  }
  const work: number[] = [];
  for (let n = 0; n < N; n++) if (zone[n]) work.push(n);
  let V = W.slice();
  for (let r = 0; r < ROUNDS; r++) {
    for (const a of work) {
      const o = a * bones, m = near[a].size;
      for (let j = 0; j < bones; j++) V[o + j] = 0.4 * W[o + j];
      for (const b of near[a]) for (let j = 0, q = b * bones; j < bones; j++) V[o + j] += (0.6 / m) * W[q + j];
    }
    [W, V] = [V, W];
  }
  // four bones per point is all the graphics card takes: the strongest four, adding up to one
  const best = new Map<number, [number, number][]>();
  for (const n of work) {
    const all: [number, number][] = [];
    for (let j = 0; j < bones; j++) if (W[n * bones + j] > 0.004) all.push([j, W[n * bones + j]]);
    all.sort((a, b) => b[1] - a[1]).splice(4);
    const sum = all.reduce((s, x) => s + x[1], 0);
    best.set(n, all.map(([j, w]) => [j, w / sum]));
  }
  const JI = new Uint16Array(pos.count * 4), JW = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 4; k++) {
    const b = best.get(id[i]);
    JI[i * 4 + k] = b ? (b[k]?.[0] ?? 0) : si.getComponent(i, k);
    JW[i * 4 + k] = b ? (b[k]?.[1] ?? 0) : sw.getComponent(i, k);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(JI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(JW, 4));
  return torn;
}
