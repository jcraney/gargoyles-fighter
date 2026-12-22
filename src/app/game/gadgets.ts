import * as THREE from 'three';
import { MOVES, type Fighter, type MoveDef } from './fighter';
import { glowTexture } from './fx';

/** Gas: how wide the cloud gets, how long it hangs, and how often it bites. */
const CLOUD = 1.7, LINGER = 3.6, BITE = 0.4, PUFFS = 16;
/** Sound: rings in one pulse, how fast and how far they go, and how wide they are at the end. */
const RINGS = 5, RING_GAP = 0.075, SPEED = 13, REACH = 6.5, WIDE = 1.25;
const BOLTS = 5, JOINTS = 5;

interface Puff { sprite: THREE.Sprite; to: THREE.Vector3; size: number; spin: number }
interface Cloud { owner: number; from: THREE.Vector3; at: THREE.Vector3; puffs: Puff[]; t: number; bite: number }
interface Wave { owner: Fighter; from: THREE.Vector3; dir: THREE.Vector3; rings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[]; t: number; hit: boolean }
const P = new THREE.Vector3(), Q = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const glow = (color: number, opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

/** Current jumping over a body or out of a hand. */
class Arcs {
  readonly mesh: THREE.InstancedMesh;
  private next = 0;
  private readonly o = new THREE.Object3D();
  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), glow(0x4aa8ff, 1), BOLTS * JOINTS);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** Redrawn some twenty times a second, all round `at` within `wide` by `high`. */
  play(dt: number, at: THREE.Vector3, wide: number, high: number): void {
    this.mesh.visible = true;
    this.next -= dt;
    if (this.next > 0) return;
    this.next = 0.045;
    const on = (a: number, y: number): THREE.Vector3 => new THREE.Vector3(at.x + Math.cos(a) * wide * (0.8 + 0.5 * Math.random()), at.y + y, at.z + Math.sin(a) * wide * (0.8 + 0.5 * Math.random()));
    for (let b = 0; b < BOLTS; b++) {
      let a = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * high, from = on(a, y);
      for (let j = 0; j < JOINTS; j++) {
        a += (Math.random() - 0.35) * 0.9; y += (Math.random() - 0.5) * high * 0.4;
        const to = on(a, THREE.MathUtils.clamp(y, -high / 2, high / 2));
        this.o.position.copy(from).lerp(to, 0.5);
        this.o.quaternion.setFromUnitVectors(UP, P.copy(to).sub(from).normalize());
        const thick = 0.006 + 0.011 * Math.random();
        this.o.scale.set(thick, from.distanceTo(to), thick);
        this.o.updateMatrix();
        this.mesh.setMatrixAt(b * JOINTS + j, this.o.matrix);
        from = to;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Weapons built into a suit of armour: a cloud of gas, a taser in the palm, and a pulse of sound that leaves the opponent reeling. */
export class Gadgets {
  private readonly clouds: Cloud[] = [];
  private readonly waves: Wave[] = [];
  private readonly body: Arcs[];
  private readonly palm: Arcs[];
  /** Rings going round the head of whoever is dazed. */
  private readonly halo: THREE.Group[];
  private soft: THREE.CanvasTexture | null = null;

  constructor(private readonly scene: THREE.Scene, private readonly fighters: readonly Fighter[]) {
    this.body = fighters.map(() => new Arcs(scene));
    this.palm = fighters.map(() => new Arcs(scene));
    this.halo = fighters.map(() => {
      const g = new THREE.Group();
      for (let i = 0; i < 2; i++) g.add(new THREE.Mesh(new THREE.TorusGeometry(0.3 + i * 0.09, 0.014, 6, 32), glow(0xff8fe0, 0.75)));
      g.visible = false;
      scene.add(g);
      return g;
    });
  }

  release(f: Fighter, what: 'gas' | 'sonic', from: THREE.Vector3): void {
    if (what === 'gas') {
      const at = f.pos.clone().add(P.set(f.face.x, 0, f.face.y).multiplyScalar(2.1)).setY(1.15), puffs: Puff[] = [];
      for (let i = 0; i < PUFFS; i++) {
        const a = (i / PUFFS) * Math.PI * 2 * 2.4, r = CLOUD * 0.8 * Math.sqrt((i + 0.5) / PUFFS);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: (this.soft ??= glowTexture()), color: i % 3 ? 0xb9b86a : 0x8f9450, transparent: true, opacity: 0, depthWrite: false }));
        this.scene.add(sprite);
        puffs.push({ sprite, to: new THREE.Vector3(at.x + Math.cos(a) * r, 0.45 + 1.5 * ((i * 7) % PUFFS) / PUFFS, at.z + Math.sin(a) * r), size: 1.5 + 0.9 * Math.random(), spin: Math.random() * 6 });
      }
      this.clouds.push({ owner: f.index, from: from.clone(), at, puffs, t: 0, bite: 0.18 });
      return;
    }
    const dir = new THREE.Vector3(f.face.x, 0, f.face.y), rings: Wave['rings'] = [];
    for (let i = 0; i < RINGS; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 40), glow(i % 2 ? 0xffc4f2 : 0xff4fc8, 0));
      m.rotation.y = Math.atan2(dir.x, dir.z);
      this.scene.add(m); rings.push(m);
    }
    this.waves.push({ owner: f, from: from.clone(), dir, rings, t: 0, hit: false });
  }

  /** `strike`: a blow that lands; `fist`: where the right hand is. */
  update(dt: number, strike: (from: Fighter, on: Fighter, m: MoveDef) => void, fist: (f: Fighter) => THREE.Vector3): void {
    for (let i = this.clouds.length - 1; i >= 0; i--) if (!this.gas(this.clouds[i], dt)) this.clouds.splice(i, 1);
    for (let i = this.waves.length - 1; i >= 0; i--) if (!this.sound(this.waves[i], dt, strike)) this.waves.splice(i, 1);
    this.fighters.forEach((f, i) => {
      if (f.shocked > 0) this.body[i].play(dt, Q.copy(f.pos).setY(f.pos.y + 1.1 * f.def.scale), f.radius * 0.95, 1.9 * f.def.scale); else this.body[i].mesh.visible = false;
      if (f.state === 'attack' && f.move?.id === 'taser' && f.stateT < 0.42) this.palm[i].play(dt, Q.copy(fist(f)), 0.1, 0.24); else this.palm[i].mesh.visible = false;
      const h = this.halo[i];
      h.visible = f.dazed > 0;
      if (!h.visible) return;
      h.position.copy(f.pos).setY(f.pos.y + 2.55 * f.def.scale);
      h.children.forEach((o, k) => { o.rotation.set(Math.PI / 2 + 0.35 * Math.sin(f.dazed * 7 + k * 2), 0.35 * Math.cos(f.dazed * 6 + k * 2), 0); ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.75 * Math.min(1, f.dazed * 2); });
    });
  }

  private gas(c: Cloud, dt: number): boolean {
    c.t += dt;
    const spread = 1 - Math.exp(-c.t * 5), fade = Math.min(1, c.t * 6) * THREE.MathUtils.clamp((LINGER - c.t) / 1.2, 0, 1);
    for (const p of c.puffs) {
      p.sprite.position.copy(c.from).lerp(p.to, spread);
      p.sprite.position.x += 0.12 * Math.sin(c.t * 1.7 + p.spin); p.sprite.position.y += 0.1 * c.t + 0.08 * Math.sin(c.t * 1.3 + p.spin);
      p.sprite.scale.setScalar(p.size * (0.25 + 0.85 * spread));
      p.sprite.material.opacity = 0.5 * fade;
    }
    const o = this.fighters[1 - c.owner];
    // no guard helps against it: walk out of it, or jump over it
    if (c.t > 0.15 && c.t < LINGER - 0.6 && !o.act && o.hittable && o.pos.y < 1.4 && Math.hypot(o.pos.x - c.at.x, o.pos.z - c.at.z) < CLOUD * Math.min(1, 0.4 + spread) + o.radius * 0.5) {
      o.choking = 0.35;
      c.bite -= dt;
      if (c.bite <= 0) { c.bite = BITE; o.hp = Math.max(1, o.hp - Math.round(MOVES.gas.dmg * this.fighters[c.owner].def.stats.power)); }
    }
    if (c.t < LINGER) return true;
    for (const p of c.puffs) { this.scene.remove(p.sprite); p.sprite.material.dispose(); }
    return false;
  }

  private sound(w: Wave, dt: number, strike: (from: Fighter, on: Fighter, m: MoveDef) => void): boolean {
    w.t += dt;
    const last = w.t - (RINGS - 1) * RING_GAP;
    w.rings.forEach((m, i) => {
      const gone = Math.max(0, w.t - i * RING_GAP) * SPEED, u = gone / REACH;
      m.visible = gone > 0 && u < 1;
      m.position.copy(w.from).addScaledVector(w.dir, gone);
      m.scale.setScalar(0.12 + (WIDE - 0.12) * Math.min(1, u * 1.4));
      m.material.opacity = 0.85 * (1 - u) ** 0.7;
    });
    const o = this.fighters[1 - w.owner.index], front = w.t * SPEED;
    P.copy(o.pos).sub(w.from).setY(0);
    const ahead = P.dot(w.dir), off = Math.sqrt(Math.max(0, P.lengthSq() - ahead * ahead));
    // the first ring to reach him counts, and sound also finds those who are down on all fours
    if (!w.hit && !o.act && o.hittable && ahead > -0.3 && ahead < Math.min(front, REACH) + 0.2 && front - ahead < RINGS * RING_GAP * SPEED + 1 && off < 0.7 + o.radius && o.pos.y < 2.2) {
      w.hit = true;
      strike(w.owner, o, MOVES.sonic);
    }
    if (last * SPEED < REACH) return true;
    for (const m of w.rings) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    return false;
  }
}
