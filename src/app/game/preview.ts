import * as THREE from 'three';
import { idleShow } from './idle-show';
import { addEnvironment } from './toon';
import { CharacterDef, REF_HEIGHT } from './roster';
import { createFighterModel, FighterModel } from './model';
import { addOutlines, toonMat } from './toon';

function rulerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(244,236,216,0.9)';
  g.font = '700 30px "Arial Narrow", Arial, sans-serif';
  g.textBaseline = 'middle';
  // canvas spans 0 → 1.10 of Goliath's height
  for (let p = 0; p <= 110; p += 5) {
    const y = 1024 - (p / 110) * 1024;
    const major = p % 25 === 0;
    g.fillRect(0, y - (major ? 2 : 1), major ? 44 : 22, major ? 4 : 2);
    if (major && p > 0) g.fillText((p / 100).toFixed(2), 52, y);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Character-select stage: two rotating pedestals that show both picks at true relative scale. */
export class SelectPreview {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 2, 0.1, 100);
  private slots: { idleT: number; spin: THREE.Group; model: FighterModel | null; id: string | null }[] = [];
  private raf = 0;
  private last = 0;
  private ro: ResizeObserver;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    addEnvironment(this.renderer, this.scene);
    this.scene.add(new THREE.HemisphereLight(0xcfd6ff, 0x3a2540, 1.0));
    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(3, 6, 6);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xff8a5c, 0.5);
    rim.position.set(-5, 3, -6);
    this.scene.add(rim);

    const inked = new THREE.Group();
    for (const x of [-2.1, 2.1]) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.3, 40), toonMat(0x565b78));
      ped.position.set(x, -0.15, 0);
      inked.add(ped);
      const spin = new THREE.Group();
      spin.position.x = x;
      this.scene.add(spin);
      this.slots.push({ idleT: 0, spin, model: null, id: null });
    }
    this.scene.add(inked);
    addOutlines(inked, 0.035);

    // height ruler + the Goliath = 1.00 benchmark line
    const ruler = new THREE.Mesh(new THREE.PlaneGeometry(REF_HEIGHT * 1.1 * 0.125, REF_HEIGHT * 1.1), new THREE.MeshBasicMaterial({ map: rulerTexture(), transparent: true }));
    ruler.position.set(0, (REF_HEIGHT * 1.1) / 2, -0.6);
    this.scene.add(ruler);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 0.02), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.75 }));
    line.position.set(0, REF_HEIGHT, -0.6);
    this.scene.add(line);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  setCharacter(slot: 0 | 1, def: CharacterDef | null): void {
    const s = this.slots[slot];
    if (s.id === (def?.id ?? null)) return;
    if (s.model) s.spin.remove(s.model.root);
    s.model = null;
    s.idleT = 0;
    s.id = def?.id ?? null;
    if (!def) return;
    s.model = createFighterModel(def);
    s.spin.add(s.model.root);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.dispose();
  }

  private resize(): void {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep both pedestals and Goliath's wing tips in frame at any aspect
    const fitH = 3.9 / 2 / Math.tan(THREE.MathUtils.degToRad(15));
    const fitW = 7.6 / 2 / Math.tan(THREE.MathUtils.degToRad(15)) / this.camera.aspect;
    this.camera.position.set(0, 1.5, Math.max(fitH, fitW));
    this.camera.lookAt(0, 1.38, 0);
    this.camera.updateProjectionMatrix();
  }

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.slots.forEach((s, i) => { s.spin.rotation.y += dt * 0.7 * (i === 0 ? 1 : -1); s.idleT += dt; const show = idleShow(s.model?.clips ?? null, s.idleT); s.model?.clips?.update(dt, show.cue); s.model?.appendages.forEach((a) => a.update(dt, show.mood)); });
    this.renderer.render(this.scene, this.camera);
  };
}
