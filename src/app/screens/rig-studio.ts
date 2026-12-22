import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Appendages, moodOf } from '../game/appendages';
import { hasHardWings } from '../game/roster';
import { addEnvironment, keepPbr } from '../game/toon';
import { Outline, Points, fitPoints } from './copy-points';

const HELPER = 'http://localhost:4318', NOTE = 'rig-studio-note', EXAMPLE = 'tarn', DRAFT = 'rig-studio-draft-';
const INSET = { x: 12, y: 12, w: 220, h: 250 };                          // the example picture, matches .example in the css
type View = 'front' | 'back' | 'left';
type Group = 'body' | 'hands' | 'wings' | 'tail';
interface PointDef { id: string; label: string; hint: string; group: Group; paired: boolean; view: View }
interface Version { key: string; name: string; at: number; auto?: boolean; points: Points }
interface HelperReply { ok: boolean; log: string[] }

const pair = (id: string, label: string, hint: string, group: Group = 'body', view: View = 'front'): PointDef => ({ id, label, hint, group, paired: true, view });
const one = (id: string, label: string, hint: string, group: Group = 'body', view: View = 'front'): PointDef => ({ id, label, hint, group, paired: false, view });
const POINTS: PointDef[] = [
  one('chin', 'Chin', 'the bottom tip of the chin, not the beard'),
  pair('shoulder', 'Shoulders', 'the middle of the ball of the shoulder'),
  pair('elbow', 'Elbows', 'the middle of the elbow'),
  pair('wrist', 'Wrists', 'where the hand meets the forearm'),
  one('groin', 'Groin', 'where the legs split'),
  pair('knee', 'Knees', 'the middle of the kneecap'),
  pair('ankle', 'Ankles', 'the ankle joint. On raised gargoyle feet that is the high, backward bend, not the toes'),
  pair('finger', 'Fingertips', 'the tip of the middle finger', 'hands'),
  pair('thumb', 'Thumb tips', 'the tip of the thumb', 'hands'),
  pair('wing_root', 'Wing roots', 'where the wing joins the back', 'wings', 'back'),
  pair('wing_top', 'Wing tops', 'the highest bend of the wing', 'wings', 'back'),
  pair('wing_tip', 'Wing tips', 'the lowest or furthest tip of the wing', 'wings', 'back'),
  one('tail_base', 'Tail base', 'where the tail leaves the body', 'tail', 'left'),
  one('tail_mid', 'Tail middle', 'halfway along the tail', 'tail', 'left'),
  one('tail_tip', 'Tail tip', 'the end of the tail', 'tail', 'left'),
];
const COLOURS: Record<Group, number> = { body: 0xffd23f, hands: 0x4fd1ff, wings: 0xa99cff, tail: 0x7dffb0 };
const MOVES: [id: string, label: string][] = [
  ['idle', 'Fighting stance'], ['walk_fwd', 'Walk forward'], ['walk_back', 'Walk backward'], ['l1', 'Light attack 1'], ['l2', 'Light attack 2'], ['l4', 'Light attack 3'], ['l5', 'Light attack 4'], ['l3', 'Light attack 5 (launcher)'], ['k1', 'Kick 1'], ['k2', 'Kick 2'], ['juggle', 'Air combo hit'], ['spike', 'Air combo finish'],
  ['heavy', 'Heavy attack'], ['air_attack', 'Air attack'], ['rush', 'Special move'], ['block', 'Block'], ['hit', 'Getting hit'], ['launched', 'Knocked into the air'],
  ['down', 'On the ground'], ['getup', 'Getting up'], ['dash', 'Dash'], ['step_l', 'Sidestep left'], ['step_r', 'Sidestep right'], ['air', 'Jump and hover'], ['victory', 'Victory'], ['emote', 'Taunt (also played while standing around)'], ['bored', 'Bored waiting (wings as a cloak)'],
  ['run', 'Run'], ['fire_rifle', 'Shoot a rifle'], ['fire_pistol', 'Shoot a handgun'], ['fire_arm', 'Shoot an arm weapon'], ['cast', 'Throw magic'], ['palm', 'Palm strike'],
];
/** The move sets in assets/moves and what is in them. */
const STYLES: Record<string, { label: string; what: string }> = {
  gargoyle: { label: 'Gargoyle', what: 'claw jabs, raking scratches, a double hammer fist uppercut that launches, running on two legs or four, climbing, gliding and five attacks out of the glide' },
  'muay-thai': { label: "Muay Thai (Tarn's)", what: 'punches, knees, elbows and kicks, plus running, climbing and gliding' },
  warlord: { label: 'Leader of the clan', what: 'stands tall and never hurries: an open-hand shove, backhand, hammer fist, stamping kicks, one hand round the throat, and arms folded for the taunt' },
  bruiser: { label: 'Gargoyle brawler', what: 'swinging haymakers, a headbutt, a belly bounce, a double overhead smash, and a slap on the belly for the taunt' },
  serpent: { label: 'Gliding serpent', what: 'sways low like a cobra, darts out at full stretch, sweeps, a kick off the hands, spinning heel kicks, and a spinning glide along the ground' },
  valkyrie: { label: 'Gargoyle woman warrior', what: 'slashing claws, high and spinning kicks, a rising claw, and taunts out of the wrestling ring' },
  vixen: { label: "Women's MMA champion", what: 'light on the feet: jab, cross, elbow, body shot, head kick, spinning heel kick, takedown; drops the guard, shakes a finger and beckons, and dances after a win' },
  police: { label: 'Police hand-to-hand', what: 'open-hand guard, palm strikes, forearm, knee, the door-opening kick, an arm-lock to the ground; the taunt is a drawn sidearm and the badge' },
  mma: { label: 'MMA, jiu-jitsu and Krav Maga', what: 'jab, cross, groin kick, a double-leg takedown, a superman punch, and the clips for the 50 hit combo and the arrows' },
  animal: { label: 'Animal', what: 'low and twitchy, moving on all fours, quick double slashes, a pounce, and a cackle' },
  brawler: { label: 'Big brawling wrestler', what: 'clubbing forearm, headbutt, big boot, clothesline, elbow drop, and a shoulder charge into a slam' },
  tactical: { label: 'Tactical striker', what: 'snapping lead hand, side kick, palm strike, spinning back kick, and parries' },
  operative: { label: 'Operative (close-quarters, upright)', what: 'tall and relaxed, traps and parries with one hand while the other strikes, elbows, a spinning elbow, a knee, a throw, and a look at the watch between exchanges' },
  commander: { label: 'Commander (upright boxer)', what: 'the same tall bearing as the operative with plainer moves: straight punches, an uppercut, a long front kick, and hands folded behind the back after a win' },
  sorcerer: { label: 'Sorcerer', what: 'floating just off the ground, sweeping hands, and the clip for throwing magic' },
};
/** What to offer first. Anyone can have any style. */
const SUGGESTED: Record<string, string> = { hunter: 'mma', coyote: 'operative', jackal: 'animal', hyena: 'animal', wolf: 'brawler', dingo: 'mma', fox: 'vixen', elisa: 'police', goliath: 'warlord', hudson: 'warlord', thailog: 'warlord', broadway: 'bruiser', lexington: 'serpent', demona: 'valkyrie', angela: 'valkyrie', xanatos: 'commander', oberon: 'sorcerer', puck: 'sorcerer' };

/** Dev page (?studio): place joints on a model, build its skeleton, fit Mixamo clips to it, put it in the game. Needs `npm run studio`. */
@Component({
  selector: 'app-rig-studio',
  templateUrl: './rig-studio.html',
  styleUrl: './rig-studio.css',
})
export class RigStudio {
  protected readonly moves = MOVES;
  protected readonly views: [View, string][] = [['front', 'Front'], ['left', 'Side'], ['back', 'Back']];
  protected readonly online = signal<boolean | null>(null);
  protected readonly models = signal<{ id: string; rigged: boolean; points?: boolean }[]>([]);
  protected readonly model = signal('');
  protected readonly placed = signal<Points>({});
  protected readonly example = signal(true);
  protected readonly copyFrom = signal(EXAMPLE);
  protected readonly undo = signal<Points | null>(null);
  protected readonly active = signal('chin');
  protected readonly mirror = signal(true);
  protected readonly groups = signal<Record<Group, boolean>>({ body: true, hands: true, wings: false, tail: false });
  protected readonly view = signal<View>('front');
  protected readonly mode = signal<'place' | 'result'>('place');
  protected readonly bones = signal(false);
  protected readonly missed = signal(false);
  protected readonly busy = signal('');
  protected readonly log = signal<string[]>([]);
  protected readonly failed = signal(false);
  protected readonly clips = signal<string[]>([]);
  protected readonly clip = signal('');
  protected readonly files = signal<string[]>([]);
  protected readonly choice = signal<Record<string, unknown>>({});
  /** The move set they have now; empty for none. */
  protected readonly style = signal('');
  protected readonly styles = signal<string[]>([]);
  /** The one picked in the list, not put on yet. */
  protected readonly wanted = signal('');
  protected readonly styleName = (id: string): string => STYLES[id]?.label ?? id;
  protected readonly styleInfo = computed(() => STYLES[this.wanted()]?.what ?? '');

  protected readonly slots = computed(() => POINTS.filter((p) => this.groups()[p.group]).flatMap((p) =>
    p.paired && !this.mirror()
      ? (['R', 'L'] as const).map((s) => ({ ...p, key: `${p.id}_${s}`, name: `${p.label.replace(/s$/, '')}, ${s === 'L' ? 'their left' : 'their right'}` }))
      : [{ ...p, key: p.id, name: p.label }]));
  protected readonly current = computed(() => this.slots().find((s) => s.key === this.active()) ?? this.slots()[0]);
  protected readonly missing = computed(() => this.slots().filter((s) => !this.isPlaced(s.key)));
  /** Tarn has his own moves and his own build; everything else works as for the others. */
  protected readonly isTarn = computed(() => this.model() === EXAMPLE);
  protected readonly versions = signal<Version[]>([]);
  protected readonly versionName = signal('');
  protected readonly donors = computed(() => this.models().filter((m) => m.points && m.id !== this.model()).map((m) => m.id));
  protected readonly donor = computed(() => (this.donors().includes(this.copyFrom()) ? this.copyFrom() : this.donors()[0] ?? ''));
  protected readonly rigged = computed(() => !!this.models().find((m) => m.id === this.model())?.rigged);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 60);
  private readonly holder = new THREE.Group();
  private readonly dots = new THREE.Group();
  private readonly ray = new THREE.Raycaster();
  private sample: { scene: THREE.Scene; camera: THREE.OrthographicCamera; dots: THREE.Group } | null = null;
  private subject: THREE.Object3D | null = null;
  private skeleton: THREE.SkeletonHelper | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private wings: Appendages | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private centreX = 0;
  private dragging = '';
  private load = 0;
  private raf = 0;
  private readonly timer = new THREE.Timer();

  constructor() {
    afterNextRender(() => { this.init(); void this.connect(); });
    inject(DestroyRef).onDestroy(() => { cancelAnimationFrame(this.raf); this.controls?.dispose(); this.renderer?.dispose(); });
  }

  // ---------------------------------------------------------------- helper program
  protected async connect(): Promise<void> {
    try {
      this.models.set(await (await fetch(`${HELPER}/models`)).json());
      this.online.set(true);
      if (!this.model()) {
        const asked = new URLSearchParams(location.search).get('studio');
        await this.pick(this.models().find((m) => m.id === asked)?.id ?? this.models()[0].id);
        const note = sessionStorage.getItem(NOTE);                       // putting a model in the game reloads this page
        sessionStorage.removeItem(NOTE);
        if (note && this.rigged()) { await this.showResult('idle'); this.log.set([note]); }
      }
    } catch { this.online.set(false); }
  }

  protected async refreshFiles(): Promise<void> {
    const c = await (await fetch(`${HELPER}/clips/${this.model()}`)).json();
    this.files.set(c.files);
    this.choice.set(c.chosen);
    this.styles.set([...Object.keys(STYLES).filter((s) => c.styles.includes(s)), ...c.styles.filter((s: string) => !STYLES[s])]);
    this.style.set(c.style ?? '');
    this.wanted.set(c.style || SUGGESTED[this.model()] || 'gargoyle');
  }

  protected async pick(id: string): Promise<void> {
    this.model.set(id);
    history.replaceState(null, '', `?studio=${id}`);
    this.log.set([]);
    this.failed.set(false);
    await Promise.all([this.refreshFiles(), this.refreshVersions()]);
    const draft = sessionStorage.getItem(DRAFT + id);                    // looking at another model must not lose unfinished work
    const saved = draft ? (JSON.parse(draft) as Points) : await this.savedPoints(id);
    this.undo.set(null);
    this.mirror.set(true);
    const has = (n: string) => !!saved && Object.keys(saved).some((k) => k.startsWith(n));
    this.placed.set(saved ?? {});
    this.groups.set({ body: true, hands: !saved || has('finger'), wings: has('wing'), tail: has('tail') });
    await this.showPlain();
    this.next();
  }

  private async refreshVersions(): Promise<void> { this.versions.set(await (await fetch(`${HELPER}/versions/${this.model()}`)).json()); }
  protected when(v: Version): string { return v.at ? new Date(v.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'as first made'; }
  protected isCurrent(v: Version): boolean {
    const p = this.placed(), k = Object.keys(v.points);
    return k.length === Object.keys(p).length && k.every((n) => p[n]?.every((x, i) => Math.abs(x - v.points[n][i]) < 1e-6));
  }
  protected async saveVersion(e: Event): Promise<void> {
    e.preventDefault();
    const r = await this.post(`versions/${this.model()}`, { name: this.versionName(), points: this.placed() });
    this.failed.set(!r.ok);
    this.log.set(r.ok ? [`Saved these points as "${this.versionName().trim() || 'Untitled'}".`] : r.log);
    if (r.ok) { this.versionName.set(''); await this.refreshVersions(); }
  }
  protected loadVersion(v: Version): void {
    this.undo.set(this.placed());
    const has = (n: string) => Object.keys(v.points).some((k) => k.startsWith(n));
    this.groups.set({ body: true, hands: has('finger'), wings: has('wing'), tail: has('tail') });
    this.set({ ...v.points });
    this.failed.set(false);
    this.log.set([`The points of "${v.name}" are back. Press Build skeleton to see them in motion, or Undo.`]);
    this.next();
  }
  protected async deleteVersion(v: Version): Promise<void> {
    if (!confirm(`Delete the saved points "${v.name}"? This cannot be undone.`)) return;
    const r = await this.post(`unversion/${this.model()}`, { key: v.key });
    if (!r.ok) { this.log.set(r.log); this.failed.set(true); }
    await this.refreshVersions();
  }

  private async savedPoints(id: string): Promise<Points | undefined> { return (await (await fetch(`${HELPER}/points/${id}`)).json()).points; }

  private async post(path: string, body: unknown = {}): Promise<HelperReply> {
    try {
      return await (await fetch(`${HELPER}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
    } catch { this.online.set(false); return { ok: false, log: ['The helper program stopped answering.'] }; }
  }

  private async run(label: string, path: string, body?: unknown): Promise<boolean> {
    this.busy.set(label);
    this.log.set([]);
    const r = await this.post(path, body);
    this.busy.set('');
    this.log.set(r.log);
    this.failed.set(!r.ok);
    return r.ok;
  }

  protected async build(): Promise<void> {
    const shown = new Set(POINTS.filter((p) => this.groups()[p.group]).map((p) => p.id));
    const points = Object.fromEntries(Object.entries(this.placed()).filter(([k]) => shown.has(k.replace(/_[LR]$/, ''))));
    if (await this.run(`Building the skeleton. This takes ${this.isTarn() ? 'a few minutes' : 'up to a minute'}…`, `rig/${this.model()}`, { points })) {
      sessionStorage.removeItem(DRAFT + this.model());
      this.models.update((l) => l.map((m) => (m.id === this.model() ? { ...m, points: true } : m)));
      await this.refreshVersions();
      await this.finished('check');
    }
  }

  protected async useStyle(style: string): Promise<void> { this.style.set(style); await this.fit(); }

  protected async fit(): Promise<void> {
    const saved = await this.post(`moves/${this.model()}`, { style: this.style(), files: this.choice() });
    if (!saved.ok) { this.log.set(saved.log); this.failed.set(true); return; }
    if (await this.run('Fitting the moves. This takes up to a minute…', `fit/${this.model()}`)) await this.finished(this.style() || this.isTarn() ? 'l3' : 'idle');
  }

  protected async install(): Promise<void> {
    sessionStorage.setItem(NOTE, `${this.model()} is in the game. Go back to the game and pick them.`);
    if (!(await this.run('Copying into the game…', `install/${this.model()}`))) sessionStorage.removeItem(NOTE);
  }

  private async finished(clip: string): Promise<void> {
    this.models.update((l) => l.map((m) => (m.id === this.model() ? { ...m, rigged: true } : m)));
    await this.showResult(clip);
  }

  protected chooseFile(move: string, file: string): void {
    this.choice.update((c) => { const n = { ...c }; if (file) n[move] = file; else delete n[move]; return n; });
  }
  protected fileFor(move: string): string {
    const v = this.choice()[move];
    return typeof v === 'string' ? v : ((v as { file?: string } | undefined)?.file ?? '');
  }

  // ---------------------------------------------------------------- showing models
  private init(): void {
    const canvas = this.canvas().nativeElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene.background = new THREE.Color(0x2a2f45);
    addEnvironment(this.renderer, this.scene);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x666677, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    this.camera.add(key);
    key.position.set(1, 2, 3);
    void this.loadExample();
    this.scene.add(this.camera, this.holder, this.dots, new THREE.GridHelper(4, 16, 0x6a6e96, 0x40455f));
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.zoomToCursor = true;
    this.look('front');
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      const w = canvas.clientWidth, h = Math.max(canvas.clientHeight, 1), r = this.renderer.getPixelRatio();
      if (canvas.width !== Math.floor(w * r) || canvas.height !== Math.floor(h * r)) this.renderer.setSize(w, h, false);
      const a = w / h, half = Math.max(1.3, 1.25 / a);
      if (this.camera.right !== half * a || this.camera.top !== half) {
        Object.assign(this.camera, { left: -half * a, right: half * a, top: half, bottom: -half });
        this.camera.updateProjectionMatrix();
      }
      this.timer.update(now);
      const dt = Math.min(this.timer.getDelta(), 0.1);
      if (this.mode() === 'result') { this.mixer?.update(dt); this.wings?.update(dt, moodOf(this.clip())); }
      for (const d of this.dots.children) d.scale.setScalar((d.name === this.active() || d.name.startsWith(`${this.active()}_`) ? 0.032 : 0.02) / this.camera.zoom);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      if (this.sample && this.exampleShown()) this.drawExample(this.sample);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private async show(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null> {
    const mine = ++this.load;
    const gltf = await new GLTFLoader().loadAsync(url);
    if (mine !== this.load) return null;
    this.holder.clear();
    if (this.skeleton) { this.scene.remove(this.skeleton); this.skeleton.dispose(); this.skeleton = null; }
    this.mixer = null;
    this.wings = null;
    this.holder.scale.setScalar(1);
    this.holder.position.set(0, 0, 0);
    this.holder.updateMatrixWorld(true);
    keepPbr(gltf.scene);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const s = 2.2 / Math.max(box.max.y - box.min.y, 1e-4);
    this.centreX = (box.min.x + box.max.x) / 2;
    this.holder.scale.setScalar(s);
    this.holder.position.set(-this.centreX * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
    this.holder.add(gltf.scene);
    this.holder.updateMatrixWorld(true);
    this.subject = gltf.scene;
    gltf.scene.traverse((o) => {
      o.frustumCulled = false;
      const m = (o as THREE.Mesh).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) x.side = THREE.DoubleSide;    // a click has to find the far side of an arm too
    });
    return gltf;
  }

  protected async showPlain(): Promise<void> {
    if (!(await this.show(`${HELPER}/source/${this.model()}`))) return;
    this.mode.set('place');
    this.clips.set([]);
    this.look('front');
    this.drawDots();
  }

  protected async showResult(clip = 'check'): Promise<void> {
    const gltf = await this.show(`${HELPER}/result/${this.model()}?${Date.now()}`).catch(() => { this.log.set(['There is no result yet. Press Build skeleton first.']); return null; });
    if (!gltf) return;
    this.mode.set('result');
    this.dots.clear();
    this.wings = Appendages.find(gltf.scene, hasHardWings(this.model()));
    this.skeleton = new THREE.SkeletonHelper(gltf.scene);
    this.skeleton.visible = this.bones();
    this.scene.add(this.skeleton);
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.actions = new Map(gltf.animations.map((a) => {
      a.tracks = a.tracks.filter((t) => !/^(Wing|Tail)_/.test(t.name));
      return [a.name, this.mixer!.clipAction(a)];
    }));
    this.clips.set([...this.actions.keys()]);
    this.look('front');
    this.camera.position.set(2, 1.6, 5);
    this.play(this.actions.has(clip) ? clip : this.clips()[0]);
  }

  protected play(name: string): void {
    this.clip.set(name);
    this.mixer?.stopAllAction();
    this.actions.get(name)?.reset().play();
  }

  // ---------------------------------------------------------------- Tarn as the example
  protected exampleShown(): boolean { return this.example() && this.mode() === 'place' && !this.isTarn() && this.online() === true; }

  private async loadExample(): Promise<void> {
    try {
      const points = await this.savedPoints(EXAMPLE);
      if (!points) return;
      const model = (await new GLTFLoader().loadAsync(`${HELPER}/source/${EXAMPLE}`)).scene, scene = new THREE.Scene(), dots = new THREE.Group();
      keepPbr(model);
      scene.background = new THREE.Color(0x3a4160);
      addEnvironment(this.renderer, scene);
      for (const p of POINTS) for (const key of p.paired ? [`${p.id}_L`, `${p.id}_R`] : [p.id]) if (points[key]) {
        const dot = this.makeDot(key, p.group);
        dot.position.set(...points[key]);
        dots.add(dot);
      }
      scene.add(new THREE.HemisphereLight(0xffffff, 0x666677, 2.4), model, dots);
      this.sample = { scene, dots, camera: new THREE.OrthographicCamera(-0.27 * INSET.w / INSET.h, 0.27 * INSET.w / INSET.h, 0.27, -0.27, 0.01, 10) };
    } catch { /* the studio works without the picture */ }
  }

  private drawExample({ scene, camera, dots }: { scene: THREE.Scene; camera: THREE.OrthographicCamera; dots: THREE.Group }): void {
    const s = this.current(), main = dots.getObjectByName(s.key) ?? dots.getObjectByName(`${s.id}_L`);
    if (!main) return;
    for (const d of dots.children) d.scale.setScalar(d === main || (s.paired && d.name.startsWith(`${s.id}_`)) ? 0.014 : 0.006);
    const v = s.view, p = main.position;
    camera.position.set(p.x + (v === 'left' ? 3 : 0), p.y, p.z + (v === 'front' ? 3 : v === 'back' ? -3 : 0));
    camera.lookAt(p);
    this.renderer.setScissorTest(true);
    this.renderer.setScissor(INSET.x, INSET.y, INSET.w, INSET.h);
    this.renderer.setViewport(INSET.x, INSET.y, INSET.w, INSET.h);
    this.renderer.render(scene, camera);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, this.canvas().nativeElement.clientWidth, this.canvas().nativeElement.clientHeight);
  }

  // ---------------------------------------------------------------- copying from another character
  protected async copyPoints(): Promise<void> {
    const id = this.donor(), subject = this.subject, mine = this.model();
    if (!id || !subject) return;
    const before = this.placed();
    this.busy.set(`Copying the points from ${id}…`);
    try {
      const from = await this.savedPoints(id), model = (await new GLTFLoader().loadAsync(`${HELPER}/source/${id}`)).scene;
      if (!from || mine !== this.model()) return;
      const all = fitPoints(from, new Outline(this.renderer, model), before, new Outline(this.renderer, subject)), added = Object.keys(all).filter((k) => !before[k]);
      this.failed.set(false);
      if (!added.length) { this.log.set(['Every point is already placed, so nothing was copied. To replace them all, press Start over and copy again.']); return; }
      this.undo.set(before);
      this.groups.update((g) => ({ ...g, hands: g.hands || added.some((k) => k.startsWith('finger')) }));
      this.set({ ...before, ...all });
      this.log.set([`Filled in ${added.length} points from ${id}. It is a first guess: check every dot in the front and side views and drag the ones that are off.`,
        ...(added.some((k) => /^(wing|tail)/.test(k)) && (this.groups().wings || this.groups().tail) ? ['Wings and tails differ most. Expect to move those dots yourself.'] : [])]);
    } catch (e) {
      this.failed.set(true);
      this.log.set([`The points could not be copied: ${e instanceof Error ? e.message : String(e)}`]);
    } finally { this.busy.set(''); }
  }

  protected undoCopy(): void { const old = this.undo(); if (old) { this.set(old); this.undo.set(null); this.log.set([]); this.next(); } }

  protected toggleBones(): void {
    this.bones.update((b) => !b);
    if (this.skeleton) this.skeleton.visible = this.bones();
  }

  protected look(v: View): void {
    this.view.set(v);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(0, 1.1, 0);
    this.camera.position.set(v === 'left' ? 8 : 0, 1.1, v === 'front' ? 8 : v === 'back' ? -8 : 0);
    const placing = this.mode() === 'place';
    this.controls.enableRotate = !placing;
    this.controls.mouseButtons = { LEFT: placing ? null : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    this.controls.update();
    this.camera.updateMatrixWorld(true);        // a click can come before the next frame is drawn
  }

  // ---------------------------------------------------------------- placing points
  protected isPlaced(key: string): boolean { const p = this.placed(); return !!(p[key] ?? p[`${key}_L`]); }

  protected select(key: string): void {
    this.active.set(key);
    const want = this.current().view;
    if (this.mode() === 'place' && want !== this.view()) this.look(want);
  }

  private next(): void { const m = this.missing()[0]; if (m) this.select(m.key); }

  protected toggleGroup(g: Group): void {
    this.groups.update((s) => ({ ...s, [g]: !s[g] }));
    this.drawDots();
    this.next();
  }
  protected toggleMirror(): void { this.mirror.update((m) => !m); this.active.set(this.slots()[0].key); this.next(); }
  protected clear(): void { this.undo.set(this.placed()); this.set({}); this.next(); }

  private set(points: Points): void {
    this.placed.set(points);
    sessionStorage.setItem(DRAFT + this.model(), JSON.stringify(points));
    this.drawDots();
  }

  private aim(e: PointerEvent, dx = 0, dy = 0): void {
    const r = this.canvas().nativeElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX + dx - r.left) / r.width) * 2 - 1, 1 - ((e.clientY + dy - r.top) / r.height) * 2), this.camera);
  }

  /** What was clicked; a click that slips between fingers, onto the wing behind or past an edge, snaps to the nearest part in front. */
  private touch(e: PointerEvent): THREE.Vector3 | null {
    const reach = (): number => (this.subject && this.ray.intersectObject(this.subject, true)[0]?.distance) ?? Infinity;
    this.aim(e);
    const centre = reach();
    let best = centre, at: [number, number] = [0, 0];
    for (let i = 0; i < 16; i++) {
      const rad = i < 8 ? 4 : 9, dx = rad * Math.cos((i * Math.PI) / 4), dy = rad * Math.sin((i * Math.PI) / 4);
      this.aim(e, dx, dy);
      const d = reach();
      if (d < best - 0.15) { best = d; at = [dx, dy]; }
    }
    this.aim(e, ...at);
    return this.inside();
  }

  /** The middle of the first solid thing under the pointer, in the model's own coordinates. */
  private inside(): THREE.Vector3 | null {
    if (!this.subject) return null;
    const hits = this.ray.intersectObject(this.subject, true);
    if (!hits.length) return null;
    const depth = (h: THREE.Intersection) => h.distance - hits[0].distance;
    // legs may be inside loose trousers, so go right through; elsewhere stop at the first solid, or the wing behind would count too
    const far = /^(groin|knee|ankle)/.test(this.dragging || this.current().id) ? hits.filter((h) => depth(h) < 0.45).at(-1) : hits.find((h) => depth(h) > 0.012);
    const p = hits[0].point.clone();
    if (far && depth(far) < 0.55) p.lerp(far.point, 0.5);
    return this.holder.worldToLocal(p);
  }

  protected down(e: PointerEvent): void {
    if (e.button !== 0 || this.mode() !== 'place' || this.busy()) return;
    this.aim(e);
    let grab = '', best = 0.05 / this.camera.zoom;
    for (const d of this.dots.children) {
      const gap = this.ray.ray.distanceToPoint(d.position);
      if (gap < best) { best = gap; grab = d.name; }
    }
    // an existing dot is picked up, unless the point we are asking for still has to be placed
    if (grab && this.isPlaced(this.current().key)) {
      this.dragging = grab;
      this.active.set(this.mirror() ? grab.replace(/_[LR]$/, '') : grab);
    } else {
      const p = this.touch(e);
      this.missed.set(!p);
      if (!p) return;
      const s = this.current();
      this.dragging = s.paired && this.mirror() ? `${s.id}_${p.x >= this.centreX ? 'L' : 'R'}` : s.key;
      this.put(this.dragging, p);
    }
    this.canvas().nativeElement.setPointerCapture(e.pointerId);
  }

  protected move(e: PointerEvent): void {
    if (!this.dragging) return;
    this.aim(e);
    const dot = this.dots.getObjectByName(this.dragging);
    if (!dot) return;
    let p = this.view() === 'left' ? null : this.touch(e);
    if (!p) {                                                         // slide across the screen, keeping its depth
      const flat = new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()), dot.position);
      const hit = this.ray.ray.intersectPlane(flat, new THREE.Vector3());
      if (!hit) return;
      p = this.holder.worldToLocal(hit);
    }
    this.put(this.dragging, p);
  }

  protected up(): void { if (this.dragging) { this.dragging = ''; this.next(); } }

  private put(key: string, p: THREE.Vector3): void {
    const side = /_([LR])$/.exec(key)?.[1];
    const n: Points = { ...this.placed(), [key]: [p.x, p.y, p.z] };
    if (side && this.mirror()) n[key.slice(0, -1) + (side === 'L' ? 'R' : 'L')] = [2 * this.middle() - p.x, p.y, p.z];
    this.undo.set(null);
    this.set(n);
  }
  private middle(): number { const p = this.placed(); return p['chin'] && p['groin'] ? (p['chin'][0] + p['groin'][0]) / 2 : p['chin']?.[0] ?? this.centreX; }

  private makeDot(name: string, group: Group): THREE.Mesh {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: COLOURS[group], depthTest: false, transparent: true, opacity: 0.92 }));
    dot.name = name;
    dot.renderOrder = 10;
    return dot;
  }

  private drawDots(): void {
    const want = this.placed(), old = new Map(this.dots.children.map((d) => [d.name, d]));
    for (const p of POINTS) for (const key of p.paired ? [`${p.id}_L`, `${p.id}_R`] : [p.id]) {
      const at = want[key], d = old.get(key);
      if (!at || !this.groups()[p.group]) { if (d) this.dots.remove(d); continue; }
      let dot = d;
      if (!dot) {
        dot = this.makeDot(key, p.group);
        this.dots.add(dot);
      }
      dot.position.copy(this.holder.localToWorld(new THREE.Vector3(...at)));
    }
  }
}
