import * as THREE from 'three';
import { sound } from './sound';
import { ARENA_RADIUS, type Stage, type Tower } from './stage';

/** When the `victory` clip hits the ground, in half beats of its 16 (see RAGE in scripts/rig_tarn.py). The jump landings are strong enough to bring down a wall. */
export const RAGE_HITS: readonly { at: number; power: number; wall?: true }[] = [
  { at: 2, power: 0.45 }, { at: 4, power: 0.5 }, { at: 6, power: 0.55 }, { at: 9, power: 1, wall: true }, { at: 11, power: 1, wall: true }, { at: 16, power: 0.6 },
].map((h) => ({ ...h, at: h.at / 16 })) as { at: number; power: number; wall?: true }[];

interface Chunk { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; size: THREE.Vector3; still: boolean; stays?: boolean }
interface Grow { mesh: THREE.Mesh; t: number; life: number; length: number }
interface Puff { sprite: THREE.Sprite; vel: THREE.Vector3; t: number; life: number; size: number }
interface Later { t: number; run: () => void }

const CHUNKS = 340, GRAVITY = 15;
/** Where the walls go down, in radians away from the spot right behind him as the camera sees it. */
const WALLS = [0.28, -0.42, 0.85, -0.95, -0.05, 1.35, -1.4, 0.55];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** A winner taking the rooftop apart: cracked floor, flying stone, dust and broken battlements. The damage stays until the match ends. */
export class Wreckage {
  private readonly rocks: THREE.InstancedMesh;
  private readonly chunks: Chunk[] = [];
  private next = 0;
  private cracks: Grow[] = [];
  private puffs: Puff[] = [];
  private later: Later[] = [];
  private walls = 0;
  private craters = 0;
  private readonly crater = crackTexture(false);
  private readonly split = crackTexture(true);
  private readonly dust = dustTexture();

  constructor(private readonly scene: THREE.Scene, private readonly stage: Stage) {
    const geo = new THREE.DodecahedronGeometry(0.5), p = geo.attributes['position'];
    for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 91 + p.getY(i) * 47 + p.getZ(i) * 13)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    geo.computeVertexNormals();
    this.rocks = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x8a90a6, roughness: 0.95, flatShading: true }), CHUNKS);
    this.rocks.count = 0;
    this.rocks.frustumCulled = false;
    this.rocks.userData['noOutline'] = true;
    scene.add(this.rocks);
  }

  /** He comes down on the floor at `at`. Returns how hard the camera should shake. */
  stomp(at: THREE.Vector3, power: number, wall: boolean, camera: THREE.Vector3): number {
    if (this.craters < 9) {
      this.craters++;
      const size = 1.6 + 2.6 * power, m = this.decal(this.crater, size, size, at.x + rnd(-0.3, 0.3), at.z + rnd(-0.3, 0.3), rnd(0, 6.28));
      this.cracks.push({ mesh: m, t: 0, life: 0.14, length: 0 });
      if (power > 0.9) this.slabs(at, 7);
    }
    this.burst(at, Math.round(8 + 16 * power), 0.05, 0.10 + 0.12 * power, 0.5 + 0.5 * power, 0.5);
    this.smoke(at, Math.round(5 + 9 * power), 0.8 + 0.9 * power);
    sound.land(1 + 0.6 * power);
    sound.crack(0.5 + 0.6 * power);
    if (wall && this.walls < WALLS.length) this.breakWall(at, camera, WALLS[this.walls++]);
    return 0.12 + 0.4 * power;
  }

  /** Stone bursts out all round a tower. */
  shatter(at: THREE.Vector3, radius: number, n: number): void {
    this.burst(at, n, 0.1, 0.2 + 0.006 * n, 0.6 + 0.006 * n, radius);
    this.smoke(at, Math.round(4 + n / 6), 1 + n * 0.02, radius);
  }

  /** Someone was thrown into a tower at this height: a dent in the stone with cracks running out of it, bricks knocked loose, and rubble on the roof below. */
  crackTower(t: Tower, height: number): void {
    const inward = new THREE.Vector3(-t.apex.x, 0, -t.apex.z).normalize(), yaw = Math.atan2(inward.x, inward.z), middle = Math.hypot(t.apex.x, t.apex.z);
    const near = (y: number): number => t.face[Math.max(0, Math.min(t.face.length - 1, Math.round(y / t.step)))];
    const r = Math.max(0.6, middle - near(height)), tall = Math.min(4.6, 2 * height - 0.4), arc = Math.min(2.6, tall / r);
    // a sheet of cracks laid round the wall, a finger's width off it
    const sheet = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.05, r + 0.05, tall, 32, 1, true, yaw - arc / 2, arc), new THREE.MeshBasicMaterial({ map: this.crater, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    sheet.position.set(t.apex.x, height, t.apex.z);
    this.scene.add(sheet);
    const at = (side: number, y: number, out: number): THREE.Vector3 => { const a = yaw + side / r; return new THREE.Vector3(t.apex.x + Math.sin(a) * (r + out), y, t.apex.z + Math.cos(a) * (r + out)); };
    // bricks shoved out of line round the dent
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.283 + rnd(-0.15, 0.15), d = rnd(0.55, 1.25), side = Math.cos(a) * d, w = rnd(0.28, 0.5);
      this.place({ pos: at(side, height + Math.sin(a) * d, rnd(-0.06, 0.05)), vel: new THREE.Vector3(), rot: new THREE.Euler(rnd(-0.35, 0.35), yaw + side / r + rnd(-0.3, 0.3), rnd(-0.35, 0.35), 'YXZ'), spin: new THREE.Vector3(), size: new THREE.Vector3(w, w * 0.6, w * 0.6), still: true, stays: true });
    }
    const hit = at(0, height, 0.1);
    this.burst(hit, 46, 0.08, 0.36, 0.9, 0.7, inward.clone().multiplyScalar(3.2).setY(0.6));
    this.smoke(hit, 16, 1.9, 0.7);
    for (let i = 1; i < 4; i++) this.later.push({ t: 0.22 * i, run: () => { this.burst(at(rnd(-0.7, 0.7), height - 0.4, 0.15), 6, 0.06, 0.2, 0.4, 0.2, inward.clone().multiplyScalar(1.2)); sound.crack(0.4); } });
  }

  /** A split runs over the floor to the battlements, then they blow apart. */
  private breakWall(from: THREE.Vector3, camera: THREE.Vector3, turn: number): void {
    const a = Math.atan2(from.z - camera.z, from.x - camera.x) + turn, dx = Math.cos(a), dz = Math.sin(a), R = ARENA_RADIUS + 1;
    const b = from.x * dx + from.z * dz, far = -b + Math.sqrt(Math.max(0, b * b - (from.x ** 2 + from.z ** 2 - R * R)));
    const hit = new THREE.Vector3(from.x + dx * far, 0, from.z + dz * far), length = Math.max(0.5, far - 0.5);
    const m = this.decal(this.split, length, 1.3, from.x + dx * (0.4 + length / 2), from.z + dz * (0.4 + length / 2), -a);
    m.position.y += 0.002 * this.walls;
    this.cracks.push({ mesh: m, t: 0, life: 0.3, length });
    for (let i = 1; i < 6; i++) this.later.push({ t: 0.05 * i, run: () => { const p = new THREE.Vector3(from.x + dx * far * i / 6, 0, from.z + dz * far * i / 6); this.burst(p, 4, 0.05, 0.14, 0.45, 0.25); this.smoke(p, 2, 0.6); } });
    this.later.push({ t: 0.32, run: () => {
      this.stage.breakWall(hit);
      sound.crash(1.1);
      const mid = hit.clone().setY(0.9);
      this.burst(mid, 34, 0.12, 0.5, 1, 1.1, new THREE.Vector3(-dx * 2.2, 1.5, -dz * 2.2));
      this.smoke(mid, 16, 2.1);
    } });
  }

  private burst(at: THREE.Vector3, n: number, min: number, max: number, power: number, spread: number, push?: THREE.Vector3): void {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283), v = rnd(1.2, 4.2) * power, s = min + (max - min) * Math.random() ** 2;
      const c: Chunk = {
        pos: new THREE.Vector3(at.x + Math.cos(a) * spread * Math.random(), at.y + rnd(0.05, 0.3) + (push ? rnd(-0.6, 0.6) : 0), at.z + Math.sin(a) * spread * Math.random()),
        vel: new THREE.Vector3(Math.cos(a) * v, rnd(2.2, 6.4) * power, Math.sin(a) * v), rot: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)),
        spin: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), size: new THREE.Vector3(s * rnd(0.8, 1.5), s * rnd(0.6, 1), s * rnd(0.8, 1.4)), still: false,
      };
      if (push) c.vel.add(push);
      this.place(c);
    }
  }

  /** Paving stones knocked up out of the floor, leaning around the crater. */
  private slabs(at: THREE.Vector3, n: number): void {
    const turn = rnd(0, 6);
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.283 + rnd(-0.25, 0.25), r = rnd(1.35, 1.9), w = rnd(0.45, 0.85);
      this.place({ pos: new THREE.Vector3(at.x + Math.cos(a) * r, 0.04, at.z + Math.sin(a) * r), vel: new THREE.Vector3(), rot: new THREE.Euler(0, -a, rnd(0.3, 0.6), 'YXZ'), spin: new THREE.Vector3(), size: new THREE.Vector3(w, 0.16, w * rnd(0.8, 1.3)), still: true, stays: this.craters < 6 });
    }
  }

  private place(c: Chunk): void {
    while (this.chunks[this.next]?.stays) this.next = (this.next + 1) % CHUNKS;
    this.chunks[this.next] = c;                         // the oldest stone makes way once there are too many
    this.write(this.next, c);
    this.next = (this.next + 1) % CHUNKS;
    this.rocks.count = this.chunks.length;
  }

  private smoke(at: THREE.Vector3, n: number, size: number, spread = 0.4): void {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dust, color: 0xa9adc0, transparent: true, depthWrite: false, rotation: rnd(0, 6) })), a = rnd(0, 6.283);
      s.position.set(at.x + Math.cos(a) * spread, at.y + 0.15, at.z + Math.sin(a) * spread);
      this.scene.add(s);
      this.puffs.push({ sprite: s, vel: new THREE.Vector3(Math.cos(a) * rnd(0.8, 2.6), rnd(0.3, 1.1), Math.sin(a) * rnd(0.8, 2.6)), t: 0, life: rnd(0.7, 1.5), size: size * rnd(0.6, 1.2) });
    }
  }

  private decal(map: THREE.Texture, w: number, h: number, x: number, z: number, turn: number): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.rotation.set(-Math.PI / 2, 0, turn);
    m.position.set(x, 0.025 + 0.002 * this.craters, z);
    m.scale.setScalar(0.01);
    this.scene.add(m);
    return m;
  }

  update(dt: number): void {
    for (const l of this.later) l.t -= dt;
    const due = this.later.filter((l) => l.t <= 0);
    if (due.length) { this.later = this.later.filter((l) => l.t > 0); for (const l of due) l.run(); }

    for (const c of this.cracks) {
      c.t += dt;
      const k = Math.min(1, c.t / c.life);
      if (c.length) {                                    // the split grows away from him, so its near end stays put
        const a = -c.mesh.rotation.z, back = (c.length * (k - 1)) / 2, o = (c.mesh.userData['at'] ??= c.mesh.position.clone()) as THREE.Vector3;
        c.mesh.scale.set(Math.max(0.01, k), 1, 1);
        c.mesh.position.set(o.x + Math.cos(a) * back, o.y, o.z + Math.sin(a) * back);
      } else c.mesh.scale.setScalar(0.3 + 0.7 * k);
    }
    this.cracks = this.cracks.filter((c) => c.t < c.life);

    let moved = false;
    this.chunks.forEach((c, i) => {
      if (c.still) return;
      moved = true;
      c.vel.y -= GRAVITY * dt;
      c.pos.addScaledVector(c.vel, dt);
      c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
      const rest = c.size.y * 0.32, inside = Math.hypot(c.pos.x, c.pos.z) < ARENA_RADIUS + 1.6;
      if (inside && c.pos.y < rest) {
        c.pos.y = rest;
        if (c.vel.y < -1.4) { c.vel.y *= -0.32; c.vel.x *= 0.6; c.vel.z *= 0.6; c.spin.multiplyScalar(0.5); }
        else { c.vel.set(c.vel.x * Math.exp(-dt * 9), 0, c.vel.z * Math.exp(-dt * 9)); c.spin.multiplyScalar(Math.exp(-dt * 12)); c.still = Math.hypot(c.vel.x, c.vel.z) < 0.05; }
      } else if (c.pos.y < -30) c.still = true;
      this.write(i, c);
    });
    if (moved) this.rocks.instanceMatrix.needsUpdate = true;

    this.puffs = this.puffs.filter((p) => {
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { this.scene.remove(p.sprite); p.sprite.material.dispose(); return false; }
      p.vel.multiplyScalar(Math.exp(-dt * 2.2));
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(p.size * (0.5 + 1.1 * Math.sqrt(k)));
      p.sprite.material.opacity = 0.55 * (1 - k) ** 1.4;
      return true;
    });
  }

  private write(i: number, c: Chunk): void {
    this.rocks.setMatrixAt(i, M.compose(c.pos, Q.setFromEuler(c.rot), c.size));
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const t of [this.crater, this.split, this.dust]) t.dispose();
    this.rocks.dispose();
  }
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion();

/** Jagged cracks: a star around a crater, or one long split from left to right. */
function crackTexture(long: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = long ? 1024 : 512; c.height = long ? 128 : 512;
  const g = c.getContext('2d')!;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const run = (x: number, y: number, a: number, len: number, w: number, depth: number): void => {
    const steps = Math.max(3, Math.round(len / 16));
    for (let i = 0; i < steps; i++) {
      const b = a + rnd(-0.6, 0.6), nx = x + Math.cos(b) * (len / steps), ny = y + Math.sin(b) * (len / steps), t = w * (1 - i / steps) + 0.8;
      g.strokeStyle = 'rgba(190,196,216,.35)'; g.lineWidth = t + 2.5; g.beginPath(); g.moveTo(x + 1.5, y + 1.5); g.lineTo(nx + 1.5, ny + 1.5); g.stroke();
      g.strokeStyle = 'rgba(12,12,22,.95)'; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny;
      if (depth && Math.random() < 0.3) run(x, y, a + (Math.random() < 0.5 ? 1 : -1) * rnd(0.5, 1.1), len * rnd(0.2, 0.4), t * 0.6, depth - 1);
    }
  };
  if (long) {
    let y = 64;
    for (let x = 4; x < 1016;) {
      const nx = x + rnd(18, 42), ny = THREE.MathUtils.clamp(y + rnd(-20, 20), 34, 94), w = 13 - 6 * (x / 1024);
      g.strokeStyle = 'rgba(190,196,216,.35)'; g.lineWidth = w + 4; g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(nx + 2, ny + 2); g.stroke();
      g.strokeStyle = 'rgba(12,12,22,.95)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (Math.random() < 0.55) run(nx, ny, (Math.random() < 0.5 ? 1 : -1) * rnd(0.5, 1.2), rnd(30, 70), w * 0.45, 0);
      x = nx; y = ny;
    }
  } else {
    const n = 11, s = g.createRadialGradient(256, 256, 0, 256, 256, 90);
    s.addColorStop(0, 'rgba(12,12,22,.75)'); s.addColorStop(1, 'rgba(12,12,22,0)');
    g.fillStyle = s; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < n; i++) run(256, 256, (i / n) * 6.283 + rnd(-0.2, 0.2), rnd(150, 235), rnd(7, 12), 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function dustTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, 6.283), r = rnd(0, 30), x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = rnd(14, 32), f = g.createRadialGradient(x, y, 0, x, y, s);
    f.addColorStop(0, 'rgba(255,255,255,.22)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}
