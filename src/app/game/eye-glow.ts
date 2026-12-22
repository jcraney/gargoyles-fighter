import * as THREE from 'three';
import { CharacterDef } from './roster';

const V = new THREE.Vector3(), W = new THREE.Vector3();
/** Seconds the eyes keep burning after the special is over, and how long they take to die down, or to be put out. */
const LINGER = 0.7, FADE = 0.6, SNUFF = 0.05;

function texture(draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const radial = (stops: [number, string][]) => texture((g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, colour] of stops) r.addColorStop(at, colour);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});
let shared: { core: THREE.Texture; halo: THREE.Texture } | null = null;
const textures = () => (shared ??= {
  core: radial([[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,1)'], [0.8, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]),
  halo: radial([[0, 'rgba(255,255,255,0.95)'], [0.18, 'rgba(255,255,255,0.45)'], [0.5, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]),
});

interface Light { sprite: THREE.Sprite; w: number; h: number; pulse: number; strength: number }

/** Gargoyle eyes that ignite when a special move starts: a white-hot eye, a coloured halo and a lens streak. */
export class EyeGlow {
  private readonly lights: Light[] = [];
  private readonly holder = new THREE.Group();
  private level = 0;
  private burst = 0;
  private hold = 0;
  private on = false;
  private t = 0;

  /** `scene` is the loaded model in its rest pose. Positions are fractions of its height, so a rigged version of the same model works too. */
  static find(scene: THREE.Object3D, def: CharacterDef): EyeGlow | null {
    return def.eyes ? new EyeGlow(scene, def.eyes) : null;
  }

  private constructor(scene: THREE.Object3D, eyes: NonNullable<CharacterDef['eyes']>) {
    scene.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(scene), base = scene.getWorldPosition(new THREE.Vector3());
    const turn = scene.getWorldQuaternion(new THREE.Quaternion()), H = box.max.y - box.min.y;
    let head: THREE.Object3D = scene;
    scene.traverse((o) => { if ((o as THREE.Bone).isBone && /Head$/.test(o.name)) head = o; });
    this.holder.position.set(0, 0, 0);
    this.holder.quaternion.copy(head.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn));      // its +Z is the way the face looks
    this.holder.scale.copy(head.getWorldScale(V)).set(1 / V.x, 1 / V.y, 1 / V.z);
    head.add(this.holder);
    this.holder.updateWorldMatrix(true, false);
    const { core, halo } = textures(), size = eyes.size * H;
    for (const [x, y, z] of eyes.at) {
      const at = new THREE.Vector3(x, 0, z + 0.004).multiplyScalar(H).applyQuaternion(turn).add(base);
      at.y = box.min.y + y * H;
      this.holder.worldToLocal(at);
      const slant = x > 0 ? 0.28 : -0.28;
      this.add(at, core, '#ffffff', size * 1.25, size * 0.62, 0.04, 1, slant, true);
      this.add(at, halo, eyes.color, size * 4.2, size * 3.4, 0.14, 1, 0, false);
      this.add(at, halo, eyes.color, size * 10, size * 0.8, 0.22, 0.9, slant * 0.4, false);
    }
    this.holder.visible = false;
  }

  private add(at: THREE.Vector3, map: THREE.Texture, color: string, w: number, h: number, pulse: number, strength: number, slant: number, solid: boolean): void {
    const mat = new THREE.SpriteMaterial({ map, color, rotation: slant, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: solid, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(at);
    sprite.renderOrder = 20;
    sprite.userData['noOutline'] = true;
    const light: Light = { sprite, w, h, pulse, strength };
    // the halo ignores the depth test so the nose cannot cut it; instead it fades as the face turns away
    sprite.onBeforeRender = (_r, _s, camera) => {
      W.set(0, 0, 1).transformDirection(this.holder.matrixWorld);
      V.setFromMatrixPosition(camera.matrixWorld).sub(sprite.getWorldPosition(new THREE.Vector3())).normalize();
      mat.opacity = this.level * strength * (solid ? 1 : THREE.MathUtils.smoothstep(W.dot(V), -0.6, 0));
    };
    this.holder.add(sprite);
    this.lights.push(light);
  }

  /** `snuff` puts them out at once: the halo ignores depth, so it would shine through anything in front of the face. */
  update(dt: number, special: boolean, snuff = false): void {
    this.t += dt;
    if (special && !this.on) this.burst = 1;
    this.on = special;
    this.hold = special ? LINGER : snuff ? 0 : this.hold - dt;
    this.level = THREE.MathUtils.clamp(this.level + (this.hold > 0 ? dt / 0.06 : -dt / (snuff ? SNUFF : FADE)), 0, 1);
    this.burst = Math.max(0, this.burst - dt / 0.35);
    this.holder.visible = this.level > 0;
    if (!this.holder.visible) return;
    const flare = this.burst * this.burst;
    for (const l of this.lights) {
      const k = (0.6 + 0.4 * this.level) * (1 + l.pulse * Math.sin(this.t * 34)) * (1 + flare * l.pulse * 7);
      l.sprite.scale.set(l.w * k, l.h * k, 1);
    }
  }
}
