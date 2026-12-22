import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Fighter, MoveDef } from './fighter';
import { loadWeapon } from './prop';
import type { RangedDef } from './roster';

/** Part of the body that shows now, and not of the one with or without the helmet. */
function inUse(o: THREE.Object3D, root: THREE.Object3D): boolean { for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; }

export interface Shot { mesh: THREE.Object3D; vel: THREE.Vector3; owner: number; life: number; move: MoveDef; /** Null for a special. */ def: RangedDef | null }

const glow = (color: string, opacity = 1): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
/** The shot itself, pointing along +Z. */
export function shotMesh(d: RangedDef): THREE.Object3D {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, turn = false): THREE.Mesh => { const o = new THREE.Mesh(geo, m); if (turn) o.rotation.x = Math.PI / 2; g.add(o); return o; };
  switch (d.look) {
    case 'laser':
      add(new THREE.CapsuleGeometry(0.045, 1.1, 4, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), true);
      add(new THREE.CapsuleGeometry(0.12, 1.3, 4, 10), glow(d.color, 0.55), true);
      break;
    case 'bullet':
      add(new THREE.CapsuleGeometry(0.03, 0.12, 4, 8), new THREE.MeshBasicMaterial({ color: 0xffe9b0 }), true);
      add(new THREE.CapsuleGeometry(0.02, 0.9, 4, 6), glow(d.color, 0.4), true).position.z = -0.5;
      break;
    case 'spark':
      add(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      add(new THREE.OctahedronGeometry(0.24), glow(d.color, 0.6));
      break;
    default:
      add(new THREE.IcosahedronGeometry(d.look === 'storm' ? 0.36 : 0.2, 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      add(new THREE.IcosahedronGeometry(d.look === 'storm' ? 0.7 : 0.42, 2), glow(d.color, 0.5));
      if (d.look === 'storm') for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.8, 0.025, 6, 28), glow(d.color, 0.8)).rotation.set(i * 1.1, i * 0.8, 0);
  }
  return g;
}

/** A gun he holds only while firing, for models that carry none. Its grip is at the origin and it points along +Z. */
function gun(kind: 'rifle' | 'pistol'): THREE.Object3D {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.45, metalness: 0.7 }), pale = new THREE.MeshStandardMaterial({ color: 0x6a7282, roughness: 0.4, metalness: 0.8 });
  const box = (x: number, y: number, z: number, px: number, py: number, pz: number, m = dark, rx = 0): void => { const o = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); o.position.set(px, py, pz); o.rotation.x = rx; g.add(o); };
  if (kind === 'pistol') { box(0.035, 0.05, 0.24, 0, 0.05, 0.08); box(0.033, 0.13, 0.055, 0, -0.02, 0, pale, 0.2); }
  else {
    box(0.07, 0.11, 0.62, 0, 0.07, 0.16); box(0.045, 0.15, 0.06, 0, -0.04, 0, pale, 0.25); box(0.055, 0.13, 0.26, 0, 0.03, -0.28); box(0.035, 0.05, 0.2, 0, 0.16, 0.1, pale); box(0.05, 0.16, 0.08, 0, -0.04, 0.24, pale, -0.15);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.46, 10), pale); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.075, 0.68); g.add(barrel);
  }
  return g;
}

/** A gold shield in a black leather holder, 0.1 high, facing +Z, held at its lower edge. */
function badge(): THREE.Object3D {
  const g = new THREE.Group(), shape = new THREE.Shape(), gold = new THREE.MeshStandardMaterial({ color: 0xe0b04a, roughness: 0.28, metalness: 0.85 }), blue = new THREE.MeshStandardMaterial({ color: 0x1d3f7a, roughness: 0.4, metalness: 0.3 });
  shape.moveTo(0, -0.045); shape.bezierCurveTo(0.03, -0.03, 0.036, -0.008, 0.033, 0.018); shape.quadraticCurveTo(0.024, 0.02, 0.02, 0.032); shape.quadraticCurveTo(0.008, 0.028, 0, 0.042);
  shape.quadraticCurveTo(-0.008, 0.028, -0.02, 0.032); shape.quadraticCurveTo(-0.024, 0.02, -0.033, 0.018); shape.bezierCurveTo(-0.036, -0.008, -0.03, -0.03, 0, -0.045);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, y: number, z: number, s = 1): void => { const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); o.scale.set(s, s, 1); g.add(o); };
  add(new THREE.BoxGeometry(0.085, 0.115, 0.01), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7 }), 0.065, 0);
  add(new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.003, bevelSegments: 2 }), gold, 0.067, 0.006);
  const seal = new THREE.CylinderGeometry(0.014, 0.014, 0.004, 20); seal.rotateX(Math.PI / 2); add(seal, blue, 0.066, 0.015);
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.0045 : 0.011, a = (i * Math.PI) / 5; star[i ? 'lineTo' : 'moveTo'](r * Math.sin(a), r * Math.cos(a)); }
  add(new THREE.ExtrudeGeometry(star, { depth: 0.002, bevelEnabled: false }), gold, 0.066, 0.017);
  return g;
}
/** When in the police taunt the gun and the badge are out, in seconds. */
const OUT = [0.5, 3.5] as const;

/** Shows the gun in his right hand while he fires, and knows where shots start. */
export class Holster {
  private readonly gun: THREE.Object3D | null;
  private readonly shield: THREE.Object3D | null = null;
  private hand: THREE.Object3D | null = null;
  private left: THREE.Object3D | null = null;
  private looked = false;
  private readonly at = new THREE.Vector3();

  constructor(scene: THREE.Scene, private readonly f: Fighter) {
    const style = f.def.ranged?.style;
    this.gun = style === 'rifle' || style === 'pistol' ? gun(style) : null;
    if (this.gun) { this.gun.visible = false; this.gun.scale.setScalar(1.25 * f.def.scale); scene.add(this.gun); }
    if (f.def.badge) { this.shield = badge(); this.shield.visible = false; this.shield.scale.setScalar(1.7 * f.def.scale); scene.add(this.shield); }
    // the real model takes the place of the plain shapes once it is there
    const mine = this.gun;
    if (mine && (style === 'rifle' || style === 'pistol')) void loadWeapon(style).then((m) => { if (m) { mine.clear(); mine.add(m); } });
  }
  private find(): THREE.Object3D | null {
    if (this.hand && !inUse(this.hand, this.f.model.root)) { this.hand = null; this.looked = false; }
    if (!this.looked && this.f.model.clips) { this.looked = true; this.f.model.root.traverse((o) => { if (/RightHand$/.test(o.name) && inUse(o, this.f.model.root)) this.hand = o; if (/LeftHand$/.test(o.name) && inUse(o, this.f.model.root)) this.left = o; }); }
    return this.hand;
  }
  /** Where the hands hold the weapon, or the magic; a plain figure without bones uses the chest. */
  private grip(): THREE.Vector3 {
    const f = this.f, h = this.find();
    if (h) return h.getWorldPosition(this.at);
    return this.at.set(f.pos.x + f.face.x * 0.7, f.pos.y + 1.7 * f.def.scale, f.pos.z + f.face.y * 0.7);
  }
  muzzle(out: THREE.Vector3, style: RangedDef['style'] = this.f.def.ranged?.style ?? 'cast'): THREE.Vector3 {
    const f = this.f, reach = { rifle: 1.1, pistol: 0.32, arm: 0.2, cast: 0.45 }[style] * f.def.scale;
    return out.copy(this.grip()).add(this.at.set(f.face.x * reach, 0.09, f.face.y * reach).clone());
  }
  /** Gun and badge held out, pointing the way the body faces. */
  private show(): void {
    const f = this.f, gun = this.gun!, size = f.def.scale, ahead = f.model.root.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), yaw = Math.atan2(ahead.x, ahead.z);
    gun.visible = true;
    gun.position.copy(this.grip()).addScaledVector(ahead, 0.12 * size); gun.rotation.set(0, yaw, 0, 'YXZ');
    if (this.shield && this.left) { this.left.getWorldPosition(this.shield.position).addScaledVector(ahead, 0.1 * size); this.shield.position.y += 0.05 * size; this.shield.rotation.set(0, yaw, 0, 'YXZ'); }
  }
  /** After the fighter is animated. */
  update(): void {
    if (!this.gun) return;
    const f = this.f, m = f.move, clips = f.model.clips, t = clips?.time('emote') ?? 0;
    const drawn = !!f.def.badge && f.model.root.visible && clips?.playing === 'emote' && t > OUT[0] && t < OUT[1] && !!this.find();
    if (this.shield) this.shield.visible = drawn && !!this.left;
    if (drawn) { this.show(); return; }
    this.gun.visible = f.state === 'attack' && m?.id === 'fire' && f.stateT > 0.07 && f.stateT < m.startup + m.active + m.recover - 0.1 && f.model.root.visible;
    if (!this.gun.visible) return;
    this.gun.position.copy(this.grip());
    // the hand joint is the wrist: the grip sits a little in front of it
    this.gun.position.x += f.face.x * 0.12 * f.def.scale; this.gun.position.z += f.face.y * 0.12 * f.def.scale;
    const kick = Math.max(0, 1 - ((f.stateT - 0.2) % 0.16) / 0.1);
    this.gun.rotation.set(f.stateT > 0.2 ? -0.13 * kick : 0, Math.atan2(f.face.x, f.face.y), 0, 'YXZ');
  }
}

const steel = (color: number, roughness = 0.35): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.6 });
/**
 * What comes out of the armour, 0.3 long, standing on y = 0 and pointing along +Z: the top plate of the gauntlet lifts on struts and
 * uncovers the laser. Coyote's plate is his own yellow, and a slim barrel runs out of it (`slide`).
 */
function builtIn(kind: 'coyote' | 'xanatos'): THREE.Object3D {
  const g = new THREE.Group(), silver = steel(0xb9c0cc), dark = steel(0x2a2d36), red = steel(0xa5141f), lens = new THREE.MeshBasicMaterial({ color: 0xff3344 });
  const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0): void => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; to.add(o); };
  const tube = (r: number, l: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, l, 14), LIE = Math.PI / 2;
  if (kind === 'coyote') {
    const yellow = new THREE.MeshStandardMaterial({ color: 0xd79a1c, roughness: 0.3, metalness: 0.45 });
    // the bed it lies in, low enough to be part of the arm
    const bed = new THREE.Shape(); bed.moveTo(-0.045, -0.03); bed.lineTo(0.045, -0.03); bed.lineTo(0.034, 0.012); bed.lineTo(-0.034, 0.012);
    const bedGeo = new THREE.ExtrudeGeometry(bed, { depth: 0.24, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }); bedGeo.translate(0, 0, -0.13);
    add(g, bedGeo, dark, 0, 0, 0);
    // six-sided and tapering, with a red line of light down each side
    const slide = new THREE.Group(); slide.name = 'slide'; g.add(slide);
    const barrel = (a: number, b: number, l: number): THREE.BufferGeometry => { const c = new THREE.CylinderGeometry(a, b, l, 6); c.rotateY(Math.PI / 6); return c; };
    add(slide, barrel(0.019, 0.026, 0.2), dark, 0, 0.03, -0.02, LIE); add(slide, barrel(0.012, 0.016, 0.12), silver, 0, 0.03, 0.13, LIE); add(slide, barrel(0.0165, 0.0165, 0.018), dark, 0, 0.03, 0.188, LIE);
    add(slide, tube(0.008, 0.004), lens, 0, 0.03, 0.198, LIE);
    for (const x of [-0.0215, 0.0215]) add(slide, new THREE.BoxGeometry(0.003, 0.005, 0.15), lens, x, 0.031, -0.02);
    // the lid: a curved plate with real thickness, narrower toward the wrist
    const arc = new THREE.Shape(), R = 0.056, half = 1.35;
    for (let i = 0; i <= 24; i++) { const t = -half + (2 * half * i) / 24; arc[i ? 'lineTo' : 'moveTo'](R * Math.sin(t), R * Math.cos(t)); }
    for (let i = 24; i >= 0; i--) { const t = -half + (2 * half * i) / 24; arc.lineTo((R - 0.009) * Math.sin(t), (R - 0.009) * Math.cos(t)); }
    const shell = new THREE.ExtrudeGeometry(arc, { depth: 0.27, steps: 6, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.003, bevelSegments: 2 }), at = shell.getAttribute('position');
    for (let i = 0; i < at.count; i++) { const k = 1.06 - 0.26 * Math.max(0, at.getZ(i) / 0.27) ** 1.6; at.setX(i, at.getX(i) * k); at.setY(i, (at.getY(i) - R) * k * 0.95); }
    const lid = new THREE.Group(); lid.name = 'lid'; lid.position.set(0, 0.05, -0.14); add(lid, toCreasedNormals(shell, 0.7), yellow, 0, 0, 0); g.add(lid);
    for (const x of [-0.03, 0.03]) { const s = new THREE.Mesh(tube(0.0045, 1), silver); s.name = 'strut'; s.position.set(x, 0.01, 0.03); g.add(s); }
    return g;
  }
  add(g, new THREE.BoxGeometry(0.09, 0.016, 0.27), dark, 0, 0.004, 0); add(g, tube(0.02, 0.24), silver, 0, 0.034, 0.02, LIE);
  for (const x of [-0.032, 0.032]) add(g, tube(0.007, 0.25), silver, x, 0.026, 0.01, LIE);
  add(g, tube(0.012, 0.006), lens, 0, 0.034, 0.143, LIE);
  // hinged at the elbow end
  const lid = new THREE.Group(); lid.name = 'lid'; lid.position.set(0, 0.03, -0.15);
  const plate = new THREE.CylinderGeometry(0.062, 0.05, 0.31, 14, 1, false, Math.PI * 1.5 + LIE - 1.25, 2.5); plate.rotateX(LIE); plate.rotateZ(Math.PI);
  const top = new THREE.Mesh(plate, red); top.scale.y = 0.6; top.position.set(0, -0.012, 0.155); lid.add(top);
  g.add(lid);
  for (const x of [-0.035, 0.035]) { const s = new THREE.Mesh(tube(0.005, 1), silver); s.name = 'strut'; s.position.set(x, 0.015, 0.03); g.add(s); }
  return g;
}

/** Something worn on a forearm: the Hunter's launcher, or a laser that comes out of the armour. Only shown once its file is there and the fighter has a skeleton to wear it on. */
export class Forearm {
  /** `popUp`: folded away unless it is being fired. */
  private model: THREE.Object3D | null = null;
  private worn = false;

  constructor(private readonly f: Fighter, private readonly name: 'launcher' | 'wrist-laser-coyote' | 'wrist-laser-xanatos', private readonly side: 'Left' | 'Right', private readonly popUp = false) {
    if (name === 'wrist-laser-coyote') this.model = builtIn('coyote');
    else void loadWeapon(name).then((m) => { this.model = m ?? (popUp ? builtIn('xanatos') : null); });
  }
  private size = 1; private out = 0;
  /** Holds it on the arm. */
  private on: THREE.Group | null = null;

  /** After the model is there: straps it on, lying along the arm on the side the back of the hand is on. */
  update(dt: number): void {
    this.strap();
    if (!this.worn || !this.model || !this.popUp) return;
    const f = this.f, id = f.move?.id, use = f.act ? f.act.cue.name === 'shoot' : f.state === 'attack' && (id === 'wrist' || id === 'opener' || (id === 'fire' && f.def.ranged?.style === 'arm'));
    this.out += ((use ? 1 : 0) - this.out) * (1 - Math.exp(-dt * (use ? 30 : 12)));
    this.model.visible = this.out > 0.03;
    // up out of the arm
    const lid = this.model.getObjectByName('lid');
    this.model.position.y = -(this.name === 'wrist-laser-coyote' ? 0.022 + 0.045 * (1 - this.out) : 0.09 * (1 - this.out)) * this.size;
    const slide = this.model.getObjectByName('slide');
    if (slide) { const kick = use && f.stateT > 0.2 ? Math.max(0, 1 - (f.stateT - 0.2) / 0.14) : 0; slide.position.z = -0.12 * (1 - this.out) + 0.05 * this.out - 0.05 * kick; }
    if (!lid) return;
    lid.rotation.x = -(slide ? 0.3 : 0.5) * this.out;
    this.model.traverse((o) => { if (o.name === 'strut') { const l = 0.02 + (slide ? 0.055 : 0.09) * this.out; o.scale.y = l; o.position.y = 0.02 + l / 2; } });
  }
  private strap(): void {
    if (this.on && !inUse(this.on.parent!, this.f.model.root)) { this.on.removeFromParent(); this.on = null; this.worn = false; }
    if (!this.model || this.worn || !this.f.model.clips) return;
    this.worn = true;
    let mesh: THREE.SkinnedMesh | null = null, elbow = -1, wrist = -1;
    this.f.model.root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (mesh || !m.isSkinnedMesh || !inUse(m, this.f.model.root)) return;
      const e = m.skeleton.bones.findIndex((b) => b.name.endsWith(this.side + 'ForeArm')), w = m.skeleton.bones.findIndex((b) => b.name.endsWith(this.side + 'Hand'));
      if (e >= 0 && w >= 0) { mesh = m; elbow = e; wrist = w; }
    });
    if (!mesh) return;
    const skin = mesh as THREE.SkinnedMesh, sk = skin.skeleton;
    // everything is worked out in the pose the skin was made in, then hung on the bone
    const rest = (i: number): THREE.Matrix4 => sk.boneInverses[i].clone().invert();
    const from = new THREE.Vector3().setFromMatrixPosition(rest(elbow)), to = new THREE.Vector3().setFromMatrixPosition(rest(wrist));
    const along = to.clone().sub(from), length = along.length();
    along.divideScalar(length);
    // held out sideways the back of the hand is up; hanging down, it is on the outside
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(Math.sign(from.x) || 1, 0, 0), along));
    const mid = from.clone().addScaledVector(along, length * 0.66);
    const p = new THREE.Vector3(), si = skin.geometry.getAttribute('skinIndex'), sw = skin.geometry.getAttribute('skinWeight'), pos = skin.geometry.getAttribute('position');
    const heights: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      let mine = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === elbow) mine += sw.getComponent(i, k);
      if (mine < 0.5) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(skin.bindMatrix).sub(mid);
      if (Math.abs(p.dot(along)) < length * 0.3) heights.push(p.dot(up));
    }
    heights.sort((a, b) => a - b);
    const lift = heights.length ? heights[Math.floor(heights.length * 0.9)] : length * 0.2;
    const right = up.clone().cross(along);
    const worn = new THREE.Matrix4().makeBasis(right, up, along).setPosition(mid.addScaledVector(up, lift * 0.92));
    // as long as most of his forearm, whatever units the file is in
    const holder = new THREE.Group();
    this.size = (length * 0.8) / 0.3;
    this.model.scale.setScalar(this.size);
    holder.add(this.model);
    holder.applyMatrix4(worn.premultiply(sk.boneInverses[elbow]));
    sk.bones[elbow].add(holder);
    this.on = holder;
  }
  /** Where arrows leave it, or null when he wears none. */
  muzzle(out: THREE.Vector3): THREE.Vector3 | null {
    return this.worn && this.model?.parent ? this.model.localToWorld(out.set(0, this.name === 'wrist-laser-coyote' ? 0.03 : 0.05, this.name === 'wrist-laser-coyote' ? 0.25 : 0.17)) : null;
  }
}
