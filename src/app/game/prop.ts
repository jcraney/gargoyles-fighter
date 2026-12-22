import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bendBird, type BirdPose } from './bird';
import { addOutlines, keepPbr, toonMat } from './toon';

/** assets/props/<name>.glb, or null while that file does not exist. */
async function loadFile(name: string): Promise<THREE.Object3D | null> {
  const url = `assets/props/${name}.glb`;
  try {
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok || (head.headers.get('content-type') ?? '').includes('text/html')) return null;
    const model = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene;
    keepPbr(model);
    return model;
  } catch { return null; }
}

export type WeaponName = 'rifle' | 'pistol' | 'launcher' | 'arrow' | 'wrist-laser-xanatos';
/** How long each one is, and which point of its box is held, from 0 to 1: up from the bottom, and forward from the back. The prompts in docs/weapons.md ask for grips in these places. */
const HELD: Record<WeaponName, { length: number; up: number; along: number; /** Its front came out at the other end. */ back?: boolean }> = {
  rifle: { length: 1.3, up: 0.36, along: 0.33, back: true },
  pistol: { length: 0.3, up: 0.45, along: 0.15 },
  launcher: { length: 0.3, up: 0, along: 0.5 },
  'wrist-laser-xanatos': { length: 0.3, up: 0, along: 0.5, back: true },
  arrow: { length: 0.85, up: 0.5, along: 0.5 },
};
/**
 * A weapon from assets/props, held at the origin and pointing along +Z, or null while there is no file.
 * Weapons are drawn from the side with the front end to the right, so the file points along +X.
 */
export async function loadWeapon(name: WeaponName): Promise<THREE.Object3D | null> {
  const model = await loadFile(name);
  if (!model) return null;
  const turn = new THREE.Group(), wrap = new THREE.Group(), held = HELD[name];
  turn.add(model);
  const raw = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (raw.x > raw.z) turn.rotation.y = -Math.PI / 2;
  if (held.back) turn.rotation.y += Math.PI;
  wrap.add(turn);
  const box = new THREE.Box3().setFromObject(wrap), size = box.getSize(new THREE.Vector3());
  turn.position.set(-(box.min.x + box.max.x) / 2, -(box.min.y + size.y * held.up), -(box.min.z + size.z * held.along));
  turn.updateMatrixWorld();
  wrap.scale.setScalar(held.length / Math.max(0.001, size.z));
  const out = new THREE.Group();
  out.add(wrap);
  return out;
}

/** Loads assets/props/<name>.glb, or builds a plain stand-in until that file exists. Faces +Z, centred, `size` long (or wide, for the bird). */
async function loadBig(name: 'falcon' | 'airship', size: number): Promise<{ wrap: THREE.Group; model: THREE.Object3D; span: number }> {
  const file = await loadFile(name), model = new THREE.Group(), wrap = new THREE.Group();
  if (file) file.rotation.y = -Math.PI / 2;                  // Tripo turns the front of what it makes toward +X
  model.add(file ?? (name === 'falcon' ? falconStandIn() : airshipStandIn()));
  const box = new THREE.Box3().setFromObject(model), dims = box.getSize(new THREE.Vector3());
  model.position.sub(box.getCenter(new THREE.Vector3()));
  wrap.scale.setScalar(size / Math.max(0.001, name === 'falcon' ? dims.x : dims.z));
  wrap.add(model);
  return { wrap, model, span: dims.x };
}
export async function loadAirship(length: number): Promise<THREE.Object3D> { return (await loadBig('airship', length)).wrap; }
export async function loadBird(name: 'falcon', across: number): Promise<{ model: THREE.Object3D; bend: (p: BirdPose) => void }> {
  const { wrap, model, span } = await loadBig(name, across);
  return { model: wrap, bend: bendBird(wrap, model, span) };
}

const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o;
};
/** Plain shapes, only until assets/props/falcon.glb is there. */
function falconStandIn(): THREE.Object3D {
  const g = new THREE.Group(), steel = toonMat(0x8d97a8), dark = toonMat(0x353b48), eye = new THREE.MeshBasicMaterial({ color: 0xff4a2a });
  g.add(part(new THREE.ConeGeometry(0.13, 0.5, 8), steel, 0, 0, -0.18, -Math.PI / 2), part(new THREE.SphereGeometry(0.13, 10, 8), steel, 0, 0.02, 0.08), part(new THREE.SphereGeometry(0.085, 10, 8), steel, 0, 0.08, 0.24),
    part(new THREE.ConeGeometry(0.035, 0.12, 6), dark, 0, 0.06, 0.35, Math.PI / 2 + 0.3), part(new THREE.SphereGeometry(0.02, 6, 6), eye, 0.055, 0.11, 0.29), part(new THREE.SphereGeometry(0.02, 6, 6), eye, -0.055, 0.11, 0.29),
    part(new THREE.BoxGeometry(0.22, 0.015, 0.26), dark, 0, 0, -0.46));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.add(part(new THREE.BoxGeometry(0.17, 0.014, 0.34 - i * 0.035), i % 2 ? steel : dark, s * (0.14 + i * 0.125), 0.03, -0.03 - i * 0.03, 0, s * i * 0.05));
  addOutlines(g, 0.012);
  return g;
}
/** Plain shapes, only until assets/props/airship.glb is there. */
function airshipStandIn(): THREE.Object3D {
  const g = new THREE.Group(), hull = toonMat(0x3b4252), plate = toonMat(0x596275), glow = new THREE.MeshBasicMaterial({ color: 0xff7a3a }), glass = new THREE.MeshBasicMaterial({ color: 0x9fd8ff });
  const body = part(new THREE.SphereGeometry(1, 20, 12), hull, 0, 0, 0); body.scale.set(1.5, 0.75, 5);
  g.add(body, part(new THREE.BoxGeometry(1.3, 0.6, 3.6), plate, 0, -0.75, 0.4), part(new THREE.BoxGeometry(1.1, 0.25, 0.2), glass, 0, -0.62, 2.22), part(new THREE.BoxGeometry(0.12, 1.6, 1.5), plate, 0, 0.8, -3.9, -0.3));
  for (const s of [-1, 1]) g.add(part(new THREE.BoxGeometry(2.2, 0.12, 1.5), plate, s * 2.2, 0, -0.6, 0, s * 0.25), part(new THREE.CylinderGeometry(0.42, 0.5, 1.9, 12), hull, s * 3.2, 0, -0.8, Math.PI / 2), part(new THREE.CircleGeometry(0.4, 16), glow, s * 3.2, 0, -1.78, 0, Math.PI));
  return g;
}
