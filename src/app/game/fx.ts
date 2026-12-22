import * as THREE from 'three';

export type ImpactKind = 'light' | 'heavy' | 'special' | 'block';

const WORDS: Record<ImpactKind, string[]> = {
  light: ['POW', 'BAM', 'THWAK'],
  heavy: ['KRAK!', 'WHAM!', 'CRASH!'],
  special: ['KA-BOOM!', 'SMASH!'],
  block: ['BLOCK'],
};

function burstTexture(word: string, fill: string, ink: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.translate(128, 128);
  const spikes = 14;
  g.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 122 : 70 + ((i * 37) % 22);
    const a = (i / (spikes * 2)) * Math.PI * 2;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = fill; g.fill();
  g.lineWidth = 9; g.lineJoin = 'miter'; g.strokeStyle = '#0a0a0f'; g.stroke();
  g.font = `italic 900 ${word.length > 6 ? 40 : 54}px Impact, "Arial Black", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.rotate(-0.12);
  g.lineWidth = 10; g.strokeStyle = '#0a0a0f'; g.strokeText(word, 0, 4);
  g.fillStyle = ink; g.fillText(word, 0, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Burst { sprite: THREE.Sprite; t: number; life: number; size: number }
interface Spark { mesh: THREE.Mesh; vel: THREE.Vector3; t: number; life: number }

/** Comic impact bursts + on-hit sparks. */
export class Fx {
  private bursts: Burst[] = [];
  private sparks: Spark[] = [];
  private pool: THREE.Mesh[] = [];
  private glow: THREE.CanvasTexture | null = null;
  private tex = new Map<string, THREE.CanvasTexture>();
  private sparkGeo = new THREE.OctahedronGeometry(0.075);
  private sparkMats = new Map<string, THREE.MeshBasicMaterial>();

  constructor(private readonly scene: THREE.Scene) {}

  /** Light at a muzzle, or between two hands. */
  flash(pos: THREE.Vector3, color: string, size = 1): void {
    const mat = new THREE.SpriteMaterial({ map: (this.glow ??= glowTexture()), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    this.scene.add(sprite);
    this.bursts.push({ sprite, t: 0, life: 0.14, size: 1.3 * size });
  }

  impact(pos: THREE.Vector3, kind: ImpactKind, color: string): void {
    const words = WORDS[kind];
    const word = words[Math.floor(Math.random() * words.length)];
    const fill = kind === 'block' ? '#9fd8ff' : kind === 'light' ? '#fff3a0' : '#ffd23f';
    const ink = kind === 'block' ? '#1c3f8f' : '#e5262b';
    const key = word + fill;
    let tex = this.tex.get(key);
    if (!tex) { tex = burstTexture(word, fill, ink); this.tex.set(key, tex); }
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, rotation: (Math.random() - 0.5) * 0.6 });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 20;
    sprite.position.copy(pos);
    this.scene.add(sprite);
    const size = kind === 'special' ? 3.4 : kind === 'heavy' ? 2.6 : kind === 'block' ? 1.3 : 1.7;
    this.bursts.push({ sprite, t: 0, life: kind === 'light' || kind === 'block' ? 0.26 : 0.42, size });

    const n = kind === 'special' ? 26 : kind === 'heavy' ? 16 : kind === 'block' ? 5 : 9;
    let sm = this.sparkMats.get(color);
    if (!sm) { sm = new THREE.MeshBasicMaterial({ color }); this.sparkMats.set(color, sm); }
    for (let i = 0; i < n; i++) {
      const mesh = this.pool.pop() ?? new THREE.Mesh(this.sparkGeo, sm);
      mesh.material = i % 3 === 0 ? this.white : sm;
      mesh.position.copy(pos);
      mesh.visible = true;
      this.scene.add(mesh);
      const sp = 3 + Math.random() * (kind === 'light' ? 4 : 8);
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI;
      this.sparks.push({ mesh, vel: new THREE.Vector3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 2, Math.sin(a) * Math.cos(e) * sp), t: 0, life: 0.3 + Math.random() * 0.3 });
    }
  }

  private white = new THREE.MeshBasicMaterial({ color: 0xffffff });

  update(dt: number): void {
    this.bursts = this.bursts.filter((b) => {
      b.t += dt;
      const k = b.t / b.life;
      if (k >= 1) { this.scene.remove(b.sprite); b.sprite.material.dispose(); return false; }
      // pop: overshoot fast, then hold and fade
      const pop = k < 0.25 ? 0.4 + (k / 0.25) * 0.75 : 1.15 - (k - 0.25) * 0.2;
      b.sprite.scale.setScalar(b.size * pop);
      b.sprite.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      return true;
    });
    this.sparks = this.sparks.filter((s) => {
      s.t += dt;
      if (s.t >= s.life) { this.scene.remove(s.mesh); this.pool.push(s.mesh); return false; }
      s.vel.y -= 16 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(1 - s.t / s.life);
      s.mesh.rotation.x += dt * 12; s.mesh.rotation.y += dt * 9;
      return true;
    });
  }
}
