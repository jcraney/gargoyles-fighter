import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Appendages, CLOAK_POSE_TIME, MOODS, moodOf, type AppendageMood } from '../game/appendages';
import { hasHardWings } from '../game/roster';
import { addEnvironment, keepPbr } from '../game/toon';

/** Dev page (open with ?rigs, or ?rigs=<id> for any file in the folder): plays the clips baked into assets/models/rigged/<id>.glb. */
const RIGGED = ['test_winged', 'test_glider', 'brooklyn', 'fox', 'xanatos'];
const LOOPS = new Set(['idle', 'walk_fwd', 'walk_back', 'jump_hover', 'victory']);

@Component({
  selector: 'app-rig-viewer',
  template: `
    <header>
      <h1>Rig viewer</h1>
      <nav aria-label="Character">
        @for (id of ids; track id) {
          <button type="button" [class.on]="id === character()" [attr.aria-pressed]="id === character()" (click)="load(id)">{{ id }}</button>
        }
      </nav>
      <label><input type="checkbox" [checked]="bones()" (change)="toggleBones()" /> Show skeleton</label>
      <label>Speed
        <select (change)="setSpeed($any($event.target).value)" aria-label="Playback speed">
          <option value="1">1x</option><option value="0.5">0.5x</option><option value="0.25">0.25x</option>
        </select>
      </label>
    </header>
    <canvas #view aria-label="Animated character preview"></canvas>
    <nav class="clips" aria-label="Animation clip">
      @for (c of clips(); track c) {
        <button type="button" [class.on]="c === clip()" [attr.aria-pressed]="c === clip()" (click)="play(c)">{{ c }}</button>
      }
    </nav>
    @if (hasAppendages()) {
      <nav class="clips" aria-label="Wing and tail mood">
        <button type="button" [class.on]="mood() === null" [attr.aria-pressed]="mood() === null" (click)="mood.set(null)">wings: from clip</button>
        @for (m of moods; track m) {
          <button type="button" [class.on]="m === mood()" [attr.aria-pressed]="m === mood()" (click)="mood.set(m)">{{ m }}</button>
        }
      </nav>
    }
    <p role="status">{{ status() }}</p>
  `,
  styles: `
    :host { display: grid; grid-template-rows: auto 1fr; grid-auto-rows: auto; height: 100vh; background: #14141f; color: #f4ecd8; font-family: Arial, sans-serif; }
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 10px 14px; }
    h1 { font-size: 18px; margin: 0 8px 0 0; }
    nav { display: flex; flex-wrap: wrap; gap: 6px; }
    .clips { padding: 10px 14px 0; }
    button { background: #2a2c44; color: inherit; border: 1px solid #50547a; border-radius: 4px; padding: 6px 10px; font-size: 13px; cursor: pointer; }
    button.on { background: #f2c230; color: #14141f; border-color: #f2c230; font-weight: 700; }
    button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    canvas { width: 100%; height: 100%; min-height: 0; display: block; }
    p { margin: 0; padding: 8px 14px 12px; font-size: 13px; color: #b9bbd0; }
    label { font-size: 13px; display: flex; align-items: center; gap: 6px; }
  `,
})
export class RigViewer {
  private readonly asked = new URLSearchParams(location.search).get('rigs') ?? '';
  protected readonly ids = /^\w+$/.test(this.asked) && !RIGGED.includes(this.asked) ? [this.asked, ...RIGGED] : RIGGED;
  protected readonly moods = MOODS;
  protected readonly mood = signal<AppendageMood | null>('rest');
  protected readonly hasAppendages = signal(false);
  private appendages: Appendages | null = null;
  /** Clips made for Mixamo skeletons say nothing about wings; the older files have wing motion in them. */
  private bodyOnly = false;
  protected readonly character = signal('');
  protected readonly clips = signal<string[]>([]);
  protected readonly clip = signal('');
  protected readonly status = signal('Loading…');
  protected readonly bones = signal(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('view');
  private renderer!: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  private controls!: OrbitControls;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private model: THREE.Object3D | null = null;
  private helper: THREE.SkeletonHelper | null = null;
  private speed = 1;
  private readonly clock = new THREE.Clock();
  private raf = 0;

  constructor() {
    afterNextRender(() => this.init());
    inject(DestroyRef).onDestroy(() => { cancelAnimationFrame(this.raf); this.renderer?.dispose(); });
  }

  private init(): void {
    const canvas = this.canvas().nativeElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene.background = new THREE.Color(0x1b1c2c);
    addEnvironment(this.renderer, this.scene);
    this.scene.add(new THREE.HemisphereLight(0xcfd6ff, 0x3a2540, 1.0));
    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(3, 6, 6);
    this.scene.add(key);
    const grid = new THREE.GridHelper(8, 16, 0x6a6e96, 0x34364e);
    this.scene.add(grid);
    this.camera.position.set(3.2, 1.9, 5.6);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 1.15, 0);
    this.controls.enableDamping = true;
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) || canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / Math.max(h, 1);
        this.camera.updateProjectionMatrix();
      }
      const dt = Math.min(this.clock.getDelta(), 0.1) * this.speed;
      this.mixer?.update(dt);
      const mood = this.mood() ?? (this.bodyOnly ? moodOf(this.clip()) : null);
      if (mood) this.appendages?.update(dt, mood);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    tick();
    void this.load(this.ids.includes(this.asked) ? this.asked : RIGGED[0]);
  }

  protected async load(id: string): Promise<void> {
    this.character.set(id);
    this.status.set(`Loading ${id}…`);
    try {
      const gltf = await new GLTFLoader().loadAsync(`assets/models/rigged/${id}.glb`);
      if (this.character() !== id) return;
      if (this.model) this.scene.remove(this.model);
      if (this.helper) this.scene.remove(this.helper);
      this.model = gltf.scene;
      keepPbr(this.model);
      this.model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.model);
      const s = 2.4 / Math.max(box.max.y - box.min.y, 1e-4);          // Mixamo files arrive in all sorts of units
      this.model.scale.multiplyScalar(s);
      this.model.position.y = -box.min.y * s;
      this.appendages = Appendages.find(this.model, hasHardWings(this.character()));
      this.hasAppendages.set(!!this.appendages);
      this.bodyOnly = !!this.model.getObjectByName('mixamorigHips');
      this.mood.set(null);
      this.model.traverse((o) => { o.frustumCulled = false; });
      this.scene.add(this.model);
      this.helper = new THREE.SkeletonHelper(this.model);
      this.helper.visible = this.bones();
      this.scene.add(this.helper);
      this.mixer = new THREE.AnimationMixer(this.model);
      this.actions = new Map(gltf.animations.map((a) => [a.name, this.mixer!.clipAction(a)]));
      const waiting = this.actions.get('bored');
      if (waiting && this.appendages) {
        waiting.play().time = CLOAK_POSE_TIME;
        this.mixer.update(0);
        this.appendages.tailor();
        this.mixer.stopAllAction();
      }
      this.current = null;
      this.clips.set(gltf.animations.map((a) => a.name));
      this.play(this.actions.has(this.clip()) ? this.clip() : (gltf.animations.find((a) => a.name.includes('idle')) ?? gltf.animations[0])?.name ?? '');
    } catch {
      this.status.set(`Could not load assets/models/rigged/${id}.glb`);
    }
  }

  protected play(name: string): void {
    const next = this.actions.get(name);
    if (!next) return;
    this.clip.set(name);
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);      // every clip repeats here so it can be studied
    next.play();
    if (this.current && this.current !== next) this.current.crossFadeTo(next, 0.12, false);
    this.current = next;
    const d = next.getClip().duration.toFixed(2);
    this.status.set(`${this.character()} · ${name} · ${d}s · ${LOOPS.has(name) || name.includes('idle') ? 'looping clip' : 'one-shot clip, repeated here'} · drag to orbit, scroll to zoom`);
  }

  protected toggleBones(): void {
    this.bones.update((v) => !v);
    if (this.helper) this.helper.visible = this.bones();
  }

  protected setSpeed(v: string): void { this.speed = Number(v) || 1; }
}
