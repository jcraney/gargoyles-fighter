import * as THREE from 'three';
import { CharacterDef, RangedDef, WRIST_LASER } from './roster';
import { createFighterModel } from './model';
import { Fighter, MOVES, MoveDef } from './fighter';
import { PadReader } from './gamepad';
import { NetSession } from './net';
import { Keyboard, P1_KEYS, P2_KEYS, InputFrame, neutralInput } from './input';
import { CpuBrain } from './ai';
import { Fx, ImpactKind } from './fx';
import { ARENA_RADIUS, buildStage, type Stage } from './stage';
import { RAGE_HITS, Wreckage } from './wreckage';
import { Finale } from './finale';
import { Barrage, type BarrageHost } from './barrage';
import { TowerToss, pickTower } from './tower-toss';
import { Falcon } from './companion';
import { Forearm, Holster, Shot, shotMesh } from './ranged';
import { Gadgets } from './gadgets';
import { JetPack } from './jets';
import { loadAirship, loadWeapon } from './prop';
import { Glass } from './glass';
import { FightSounds } from './fight-sounds';
import { TARN_ROAR, sound } from './sound';
import { addEnvironment, addOutlines } from './toon';

export type MatchMode = 'cpu' | 'versus' | 'demo' | 'online';
export type MatchPhase = 'intro' | 'fight' | 'ko' | 'over';

export interface HudState {
  phase: MatchPhase;
  banner: string;
  timer: number;
  hp: [number, number];
  energy: [number, number];
  combo: [number, number];
  winner: number | null;
  paused: boolean;
  models: [boolean, boolean];
  /** Online: nothing moves until the other player's buttons arrive. */
  waiting: boolean;
}

/** The scream in the `victory` clip starts here (see RAGE in scripts/rig_tarn.py). */
const ROAR_AT = 11.6 / 16;
const V = new THREE.Vector3();
const STEP = 1 / 60;
let pending = 0, quietSince = 0;
{
  const m = THREE.DefaultLoadingManager;
  m.onStart = (_u, done, total) => { pending = total - done; };
  m.onProgress = (_u, done, total) => { pending = total - done; };
  m.onLoad = () => { pending = 0; };
}
/** Weapons and birds load after the fighters: resolves once nothing has been loading for a moment. */
const settled = async (): Promise<void> => {
  quietSince = performance.now();
  for (const t0 = performance.now(); performance.now() - quietSince < 700 && performance.now() - t0 < 20_000;) {
    await new Promise((r) => setTimeout(r, 100));
    if (pending > 0) quietSince = performance.now();
  }
};

/** The match: owns the renderer, the loop, both fighters, the camera and all hit resolution. */
export class FightEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 400);
  private fighters: [Fighter, Fighter];
  private brains: [CpuBrain | null, CpuBrain | null];
  private shadows: THREE.Mesh[] = [];
  private keys = new Keyboard();
  private readonly pads = [new PadReader(0), new PadReader(1)];
  private fx: Fx;
  private projectiles: Shot[] = [];
  private holsters: Holster[] = [];
  private forearms: (Forearm | null)[] = [];
  private gadgets!: Gadgets;
  private readonly jets: (JetPack | null)[];
  private flashMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private raf = 0;
  private last = 0;
  /** Online: steps played, time not played yet, whether everything is loaded, and how long the other player has been silent. */
  private frame = 0; private owed = 0; private loaded = false; private silent = 0;
  private time = 0;
  private phase: MatchPhase = 'intro';
  private phaseT = 0;
  private timer = 99;
  private hitstop = 0;
  private shake = 0;
  private timeScale = 1;
  /** A moment of slow motion: how slow, and for how many more seconds. */
  private slow = { rate: 1, left: 0 };
  private paused = false;
  private winner: number | null = null;
  private right = new THREE.Vector3(1, 0, 0);
  private depth = new THREE.Vector3(0, 0, 1);
  private camYaw = 0;
  /** 0..1: how much the view makes room for somebody high up. */
  private high = 0;
  private camPos = new THREE.Vector3(0, 3, 12);
  private camLook = new THREE.Vector3(0, 1.3, 0);
  private lastHud = '';
  private ro: ResizeObserver;
  private modelsReady: [boolean, boolean] = [false, false];
  private occluders: THREE.Object3D[] = [];
  private stage!: Stage;
  private wreckage: Wreckage | null = null;
  private rageAt = 0;
  private finale: Finale | null = null;
  private barrage: Barrage | TowerToss | null = null;
  private falcons: (Falcon | null)[] = [];
  private glass: Glass | null = null;
  private readonly sounds: FightSounds;
  /** How far out each fighter was a moment ago. */
  private readonly reach = [0, 0];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    defs: [CharacterDef, CharacterDef],
    private readonly mode: MatchMode,
    private readonly onHud: (s: HudState) => void,
    /** Online: the line to the other player. */
    private readonly net: NetSession | null = null,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true;
    addEnvironment(this.renderer, this.scene);
    this.stage = buildStage(this.scene);
    this.occluders = this.stage.occluders;
    this.fx = new Fx(this.scene);
    this.scene.add(this.camera);

    this.flashMesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false }));
    this.flashMesh.position.z = -0.5;
    this.flashMesh.renderOrder = 50;
    this.flashMesh.userData['noOutline'] = true;
    this.camera.add(this.flashMesh);

    const make = (i: number): Fighter => {
      const model = createFighterModel(defs[i]);
      void model.ready.then((ok) => { this.modelsReady[i] = ok; });
      const f = new Fighter(defs[i], model, i, this.stage.towers);
      f.pos.set(i === 0 ? -3.2 : 3.2, 0, 0);
      f.face.set(i === 0 ? 1 : -1, 0);
      this.scene.add(model.root);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0x05060d, transparent: true, opacity: 0.45, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2;
      this.scene.add(sh);
      this.shadows.push(sh);
      return f;
    };
    this.fighters = [make(0), make(1)];
    this.falcons = this.fighters.map((f) => (f.def.companion === 'falcon' ? new Falcon(this.scene, f) : null));
    this.holsters = this.fighters.map((f) => new Holster(this.scene, f));
    this.forearms = this.fighters.map((f) => (f.def.launcher ? new Forearm(f, 'launcher', 'Left') : f.def.id === 'coyote' || f.def.id === 'xanatos' ? new Forearm(f, `wrist-laser-${f.def.id}`, 'Right', true) : null));
    this.jets = this.fighters.map((f) => (f.def.jets ? new JetPack(this.scene, f) : null));
    if (defs.some((d) => d.special.kind === 'barrage')) { void loadAirship(15); void loadWeapon('arrow'); }      // so they are there when the special calls them
    this.gadgets = new Gadgets(this.scene, this.fighters);
    this.sounds = new FightSounds(this.fighters);
    this.brains = [mode === 'demo' ? new CpuBrain(0.7) : null, mode === 'versus' || mode === 'online' ? null : new CpuBrain(0.6)];

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.updateCamera(1, true);
    if (net) void this.fighters[0].model.ready.then(() => this.fighters[1].model.ready).then(() => this.stage.ready).then(settled).then(() => { this.loaded = true; });
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.keys.dispose();
    this.wreckage?.dispose();
    this.glass?.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.renderer.dispose();
  }

  setPaused(p: boolean): void { this.paused = p; this.emitHud(); }
  get isPaused(): boolean { return this.paused; }
  /** Agent/test hook: press or release a key code for either player. */
  injectKey(code: string, down: boolean): void { this.keys.inject(code, down); }
  /** Agent/test hook: play this many seconds at once, in even steps, and show the result. Works while paused. */
  advance(seconds: number): void {
    for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { for (const p of this.pads) p.poll(); this.step(1 / 60); this.endInput(); }
    this.draw();
  }
  snapshot(): HudState & { fighters: { id: string; state: string; x: number; y: number; z: number; scale: number }[] } {
    return { ...this.hud(), fighters: this.fighters.map((f) => ({ id: f.def.id, state: f.state, x: f.pos.x, y: f.pos.y, z: f.pos.z, scale: f.model.scaleRef.scale.x })) };
  }

  private resize(): void {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    // the first frame's timestamp can predate the constructor's, which would run the match backwards
    const dt = THREE.MathUtils.clamp((now - this.last) / 1000, 0, 1 / 30);
    this.last = now;
    for (const p of this.pads) p.poll();
    if (this.net) { this.online(this.net, dt); this.draw(); return; }
    if (!this.paused) this.step(dt);
    this.endInput();
    this.draw();
  };

  /** Even steps, each one only once both players' buttons for it are here. */
  private online(net: NetSession, dt: number): void {
    if (!this.loaded) { this.emitHud(); return; }
    net.loaded();
    if (!net.bothReady && this.frame === 0) { if (net.state === 'left') this.finish(net.side, 'LEFT'); this.emitHud(); return; }
    const live = (): boolean => this.phase === 'intro' || this.phase === 'fight';
    this.owed = Math.min(this.owed + dt, 0.1);
    let waiting = false;
    while (this.owed >= STEP) {
      if (!live()) { this.step(STEP); this.endInput(); this.owed -= STEP; continue; }
      if (!net.has(this.frame)) {
        waiting = true; this.owed = Math.min(this.owed, STEP);
        if (net.result) this.finish(net.result.winner, 'KO');                 // the other side saw the end first
        else if (net.state === 'left') this.finish(net.side, 'LEFT');
        break;
      }
      net.press(this.frame, this.pads[0].into(this.keys.read(P1_KEYS)));
      this.endInput();
      this.step(STEP);
      const off = net.settle(this.frame, this.snap());
      if (off && live()) this.correct(off);
      this.frame++; this.owed -= STEP;
      if (!live()) net.ended(this.winner);
    }
    const before = this.silent > 0.5;
    this.silent = waiting ? this.silent + dt : 0;
    if (before !== this.silent > 0.5) this.emitHud();
  }
  private snap(): number[] { return [...this.fighters.flatMap((f) => [f.pos.x, f.pos.y, f.pos.z, f.hp, f.energy]), this.timer]; }
  private correct(off: number[]): void {
    this.fighters.forEach((f, i) => {
      const [x, y, z, hp, energy] = off.slice(i * 5);
      f.pos.x += x; f.pos.y = Math.max(0, f.pos.y + y); f.pos.z += z;
      f.hp = Math.max(1, f.hp + hp); f.energy = THREE.MathUtils.clamp(f.energy + energy, 0, 100);
    });
    this.timer += off[10];
  }
  /** Agent/test hook. */
  get netInfo(): object | null { return this.net && { frame: this.frame, delay: this.net.delay, rtt: this.net.rtt, fixes: this.net.fixes, state: this.net.state, loaded: this.loaded, silent: this.silent }; }

  private endInput(): void {
    this.keys.endFrame();
    for (const p of this.pads) p.endFrame();
  }
  private rumble(f: Fighter, strong: number, weak: number, ms: number): void { if (this.net ? f.index === this.net.side : !this.brains[f.index]) this.pads[this.net ? 0 : f.index].rumble(strong, weak, ms); }

  private draw(): void {
    if (this.glass) this.glass.render(this.renderer, this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  /** Something hit the lens. It stays broken until the next match. */
  private breakGlass(): void {
    this.glass ??= new Glass();
    this.flashMesh.material.color.setHex(0xffffff);
    this.flashMesh.material.opacity = 0.9;
    sound.glass();
  }

  private step(realDt: number): void {
    this.fx.update(realDt);
    this.wreckage?.update(realDt);
    this.glass?.update(realDt);
    this.shake *= Math.exp(-realDt * 9);
    this.flashMesh.material.opacity *= Math.exp(-realDt * 14);
    // a blow holds the picture almost still, but never quite
    const held = this.hitstop > 0;
    this.hitstop -= realDt;
    const dt = realDt * (held ? 0.07 : this.slow.left > 0 ? Math.min(this.timeScale, this.slow.rate) : this.timeScale);
    this.slow.left -= realDt;
    this.time += dt;
    this.phaseT += realDt;
    const [a, b] = this.fighters;

    // fighting axis: P1 → P2 is screen-right, `depth` points at the camera
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const sep = Math.hypot(dx, dz);
    if (sep > (a.offGround || b.offGround ? 1.2 : 1e-3) && !this.finale && !this.barrage) {
      // somebody may have flown over the other one: the view stays on its side, so left and right never swap under the player's thumbs
      const s = dx * this.right.x + dz * this.right.z < 0 ? -1 / sep : 1 / sep;
      this.right.set(dx * s, 0, dz * s); this.depth.set(-this.right.z, 0, this.right.x);
    }

    if (this.phase === 'intro' && this.phaseT > 1.7) this.setPhase('fight');
    this.finale?.update(dt);
    this.barrage?.update(dt);
    if (this.barrage?.gone) this.barrage = null;
    if (this.phase === 'fight' && !this.directed) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = 0; this.finish(a.hpRatio === b.hpRatio ? null : a.hpRatio > b.hpRatio ? 0 : 1, 'TIME UP'); }
    }
    if (this.phase === 'ko') {
      this.timeScale = this.phaseT < 1.1 ? 0.28 : 1;
      if (this.phaseT > 2.6) this.setPhase('over');
    }

    const live = this.phase === 'fight';
    const inputs: [InputFrame, InputFrame] = [neutralInput(), neutralInput()];
    if (this.net) { if (live) [inputs[0], inputs[1]] = this.net.inputs(this.frame); }
    else if (live) {
      this.fighters.forEach((f, i) => {
        const brain = this.brains[i];
        inputs[i] = brain ? brain.think(dt, f, this.fighters[1 - i], this.right) : this.pads[i].into(this.keys.read(i === 0 ? P1_KEYS : P2_KEYS));
      });
    }
    this.fighters.forEach((f, i) => f.update(dt, inputs[i], this.fighters[1 - i], this.right, this.depth));

    if (!this.finale && !this.barrage && !((a.offGround || b.offGround) && Math.abs(a.pos.y - b.pos.y) > 1.6)) this.separate(a, b);
    for (const f of this.fighters) {
      if (f.act) continue;
      // the towers stand outside the walls: whoever comes off one is let back in, not snapped back
      const r = Math.hypot(f.pos.x, f.pos.z), limit = f.offGround ? 12.5 : Math.max(ARENA_RADIUS, this.reach[f.index] - 14 * dt), at = Math.min(r, limit);
      this.reach[f.index] = at;
      if (r > limit) { f.pos.x *= limit / r; f.pos.z *= limit / r; }
    }

    this.fighters.forEach((f, i) => {
      const o = this.fighters[1 - i];
      if (f.wantsSlam) { f.wantsSlam = false; this.slam(f, o); }
      if (f.wantsCrash) { f.wantsCrash = false; this.blast(V.copy(f.pos).setY(0.1).clone(), 0.8); }
      if (f.wantsHelp) { f.wantsHelp = false; this.falcons[i]?.attack(); }
      if (this.falcons[i]?.update(dt, o) && !o.act) this.connect(f, o, MOVES.peck, f.face.x, f.face.y);
      if (f.wantsShot) { f.wantsShot = false; this.spawnProjectile(f); }
      if (f.activeHit && f.move && o.hittable && this.inHitbox(f, o, f.move)) this.connect(f, o, f.move, f.face.x, f.face.y);
    });
    this.updateProjectiles(dt);
    this.gadgets.update(dt, (f, o, m) => this.connect(f, o, m, f.face.x, f.face.y), (f) => this.holsters[f.index].muzzle(V, 'arm'));

    this.fighters.forEach((f, i) => {
      f.animate(dt, this.time);
      this.holsters[i].update();
      this.forearms[i]?.update(dt);
      this.jets[i]?.update(dt);
      const sh = this.shadows[i];
      const s = f.radius * 1.9 * Math.max(0.35, 1 - f.pos.y * 0.14);
      sh.scale.setScalar(s);
      sh.position.set(f.pos.x, 0.02, f.pos.z);
      sh.visible = !f.act || f.pos.y < 0.5;
    });
    this.finale?.after(dt);
    this.sounds.update(dt, (f) => this.pan(f.pos));
    this.rage();
    this.updateCamera(realDt);
    this.emitHud();
  }

  /** Fists first into the roof: everyone standing near is thrown off their feet. */
  private slam(f: Fighter, o: Fighter): void {
    this.blast(V.copy(f.pos).setY(0.1).clone(), 1);
    const x = o.pos.x - f.pos.x, z = o.pos.z - f.pos.z, d = Math.hypot(x, z);
    if (d < 3 + o.radius && o.pos.y < 0.9 && o.hittable) this.connect(f, o, MOVES.slam, d > 0.01 ? x / d : f.face.x, d > 0.01 ? z / d : f.face.y);
  }
  private blast(at: THREE.Vector3, size: number): void {
    this.fx.impact(at, size > 1.2 ? 'special' : 'heavy', '#ffb35a');
    this.shake = Math.max(this.shake, 0.3 * size);
    sound.crash(size, this.pan(at)); sound.land(1.6 * size, this.pan(at));
  }
  private startBarrage(f: Fighter, o: Fighter): void {
    const host: BarrageHost = {
      scene: this.scene,
      hurt: (t, m, at, show) => {
        t.hp = Math.max(1, t.hp - Math.round(m.dmg * f.def.stats.power));
        if (show) this.fx.impact(at, m.kind, f.def.special.color);
        sound.hit(m.kind === 'special' ? 'heavy' : m.kind, this.pan(t.pos));
      },
      finish: (m) => this.connect(f, o, m, f.face.x, f.face.y),
      blast: (at, size) => this.blast(at, size),
      muzzle: (out) => this.forearms[f.index]?.muzzle(out) ?? null,
      shake: (k) => { this.shake = Math.max(this.shake, k); },
    };
    // a stage without towers (its model is missing) has nothing to be thrown into: he does the damage of a plain hit instead
    if (f.def.special.kind === 'barrage') { this.barrage = new Barrage(f, o, host, this.seat()); return; }
    this.wreckage ??= new Wreckage(this.scene, this.stage);
    this.barrage = new TowerToss(f, o, host, pickTower(this.stage.towers, o.pos, this.seat()), this.wreckage, this.seat());
  }
  /** About where the camera is, but the same on every screen: what happens in a fight must not depend on the shape of the window. */
  private seat(): THREE.Vector3 { return this.fighters[0].pos.clone().add(this.fighters[1].pos).multiplyScalar(0.5).addScaledVector(this.depth, 9).setY(2.6); }
  /** Both fighters are being moved by a script. */
  private get directed(): boolean { return !!this.barrage && !this.barrage.over; }

  private setPhase(p: MatchPhase): void {
    this.phase = p;
    this.phaseT = 0;
    if (p === 'fight') sound.bell();
    if (p === 'over' && this.winner !== null) this.fighters[this.winner].won = true;
  }

  /** Some winners take the place apart: every time their victory clip lands on the floor, something breaks. */
  private rage(): void {
    const f = this.winner !== null && this.phase === 'over' ? this.fighters[this.winner] : null, clips = f?.model.clips;
    if (!f?.def.wrecksStage || !clips?.has('victory') || f.state !== 'idle') return;
    if (f.act) return;
    const now = clips.time('victory') / clips.duration('victory'), before = this.rageAt, wrapped = now < before - 0.5;
    this.rageAt = now;
    if (before < ROAR_AT && now >= ROAR_AT) sound.roar(TARN_ROAR, 1.1, this.pan(f.pos));
    for (const h of RAGE_HITS) {
      if (!(wrapped ? h.at > before || h.at <= now : h.at > before && h.at <= now)) continue;
      this.wreckage ??= new Wreckage(this.scene, this.stage);
      this.shake = Math.max(this.shake, this.wreckage.stomp(f.pos, h.power, !!h.wall, this.camPos));
    }
    // one time through, then he takes a piece of the castle home
    if (wrapped && this.wreckage && clips.has('soar') && this.stage.towers.length) this.finale = new Finale(f, this.stage, this.wreckage, this.camPos, () => this.breakGlass());
  }

  private finish(winner: number | null, _why: string): void {
    this.winner = winner;
    this.setPhase('ko');
  }

  /** Fighters are solid cylinders: they can circle each other but never pass through. */
  private separate(a: Fighter, b: Fighter): void {
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz), min = a.radius + b.radius;
    if (d >= min) return;
    const nx = d > 1e-3 ? dx / d : this.right.x, nz = d > 1e-3 ? dz / d : this.right.z;
    const push = (min - d) / 2;
    a.pos.x -= nx * push; a.pos.z -= nz * push;
    b.pos.x += nx * push; b.pos.z += nz * push;
  }

  /** Strike box in the attacker's facing frame, so a sidestep genuinely evades a committed swing. */
  private inHitbox(att: Fighter, def: Fighter, m: MoveDef): boolean {
    const rx = def.pos.x - att.pos.x, rz = def.pos.z - att.pos.z;
    const fwd = rx * att.face.x + rz * att.face.y;
    const lat = Math.abs(rx * -att.face.y + rz * att.face.x);
    const dy = Math.abs(def.pos.y - att.pos.y);
    return fwd > -0.2 && fwd < m.range * att.reach + def.radius && lat < 0.55 + def.radius && dy < (att.gliding && m.id !== 'g_bomb' ? 1.15 : 1.9) * Math.max(att.def.scale, def.def.scale);
  }

  private connect(att: Fighter, def: Fighter, m: MoveDef, dirX: number, dirZ: number): void {
    const power = att.power;                                                      // before the strike changes how he flies
    att.registerHit(m);
    const res = def.takeHit(m, power, dirX, dirZ);
    if (m.id === 'taser') sound.gadget('taser', this.pan(def.pos));
    const kind: ImpactKind = res.blocked ? 'block' : m.kind;
    if (kind === 'block') sound.block(this.pan(def.pos)); else sound.hit(kind, this.pan(def.pos));
    if (res.parried) { att.stagger(-dirX, -dirZ); this.slow = { rate: 0.35, left: 0.3 }; }
    if (res.ko) sound.ko();
    const jolt = res.ko ? 1 : m.kind === 'light' ? 0.35 : m.kind === 'heavy' ? 0.7 : 1;
    this.rumble(def, res.blocked ? 0.15 : jolt, res.blocked ? 0.3 : jolt * 0.7, res.ko ? 500 : 90 + 170 * jolt);
    this.rumble(att, 0, jolt * 0.45, 70);
    const at = new THREE.Vector3(def.pos.x - dirX * def.radius, def.pos.y + 1.45 * def.def.scale, def.pos.z - dirZ * def.radius);
    this.fx.impact(at, kind, att.def.special.color);
    this.hitstop = res.blocked ? m.stop * 0.5 : res.ko ? 0.32 : m.stop;
    this.shake = Math.max(this.shake, res.blocked ? 0.05 : m.kind === 'light' ? 0.09 : m.kind === 'heavy' ? 0.24 : 0.42);
    if (!res.blocked && m.kind !== 'light') this.flashMesh.material.opacity = m.kind === 'special' ? 0.7 : 0.35;
    if ((m.id === 'grab' || (m.id === 'opener' && this.stage.towers.length)) && !res.blocked && !res.ko) { this.startBarrage(att, def); return; }
    if (res.ko) { this.flashMesh.material.opacity = 0.85; this.finish(att.index, 'KO'); }
  }

  private spawnProjectile(f: Fighter): void {
    if (f.move?.id === 'fire') { this.fire(f, f.move); return; }
    if (f.move?.id === 'wrist' || f.move?.id === 'opener') { this.fire(f, f.move, WRIST_LASER); return; }
    if (f.move?.id === 'gas' || f.move?.id === 'sonic') {
      this.gadgets.release(f, f.move.id, this.holsters[f.index].muzzle(V, f.move.id === 'gas' ? 'arm' : 'cast'));
      sound.gadget(f.move.id, this.pan(f.pos));
      return;
    }
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), new THREE.MeshBasicMaterial({ color: f.def.special.color }));
    mesh.scale.set(0.8, 0.8, 1.9);
    mesh.position.set(f.pos.x + f.face.x * 0.9, f.pos.y + 1.5 * f.def.scale, f.pos.z + f.face.y * 0.9);
    mesh.rotation.y = Math.atan2(f.face.x, f.face.y);
    addOutlines(mesh, 0.05);
    this.scene.add(mesh);
    const vel = new THREE.Vector3(f.face.x, 0, f.face.y), o = this.fighters[1 - f.index];
    if (f.jetting) { vel.set(o.pos.x, o.pos.y + 1.2 * o.def.scale, o.pos.z).sub(mesh.position).normalize(); mesh.lookAt(V.copy(mesh.position).add(vel)); }
    this.projectiles.push({ mesh, vel: vel.multiplyScalar(17), owner: f.index, life: 1.5, move: MOVES.shot, def: null });
    this.shake = Math.max(this.shake, 0.08);
  }
  /** One shot from a gun, or one piece of magic. Aimed when it leaves: who steps aside or is down on all fours is missed. */
  private fire(f: Fighter, move: MoveDef, d: RangedDef = f.def.ranged!): void {
    const o = this.fighters[1 - f.index], mesh = shotMesh(d);
    if (d.style !== 'arm' || !this.forearms[f.index]?.muzzle(mesh.position)) this.holsters[f.index].muzzle(mesh.position, d.style);
    const vel = new THREE.Vector3(f.face.x, 0, f.face.y);
    if (o.pos.y > 0.6 || f.pos.y > 0.6) vel.set(o.pos.x, o.pos.y + 1.2 * o.def.scale, o.pos.z).sub(mesh.position).normalize();
    // several sparks fan out and find their own way back
    if (d.homing && d.shots > 1) { const n = this.projectiles.length % 3 - 1; vel.addScaledVector(this.depth, 0.55 * n).setY(vel.y + 0.25 * Math.abs(n)).normalize(); }
    vel.multiplyScalar(d.speed);
    mesh.lookAt(V.copy(mesh.position).add(vel));
    this.scene.add(mesh);
    this.projectiles.push({ mesh, vel, owner: f.index, life: 28 / d.speed, move, def: d });
    this.fx.flash(mesh.position, d.color, d.look === 'storm' ? 1.7 : 1);
    sound.fire(d.look, this.pan(f.pos));
  }

  private updateProjectiles(dt: number): void {
    this.projectiles = this.projectiles.filter((p) => {
      p.life -= dt;
      const target = this.fighters[1 - p.owner];
      if (p.def?.homing && target.hittable && !target.low) {
        const v = p.vel.length();
        V.copy(target.pos).setY(target.pos.y + 1.2 * target.def.scale).sub(p.mesh.position).normalize().multiplyScalar(v);
        p.vel.lerp(V, 1 - Math.exp(-dt * p.def.homing)).setLength(v);
      }
      if (p.def) { p.mesh.lookAt(V.copy(p.mesh.position).add(p.vel)); if (p.def.look !== 'laser' && p.def.look !== 'bullet') p.mesh.rotateZ(this.time * 9); }
      p.mesh.position.addScaledVector(p.vel, dt);
      const hx = target.pos.x - p.mesh.position.x, hz = target.pos.z - p.mesh.position.z;
      const hy = Math.abs(target.pos.y + 1.2 * target.def.scale - p.mesh.position.y);
      let dead = p.life <= 0;
      if (!dead && target.hittable && !target.low && Math.hypot(hx, hz) < target.radius + 0.4 && hy < 1.5) {
        const l = Math.hypot(p.vel.x, p.vel.z) || 1;
        this.connect(this.fighters[p.owner], target, p.move, p.vel.x / l, p.vel.z / l);
        dead = true;
      }
      if (dead) { this.scene.remove(p.mesh); p.mesh.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
      return !dead;
    });
  }

  /** How far left or right something is on screen, for the speakers. */
  private pan(at: THREE.Vector3): number { return THREE.MathUtils.clamp(V.copy(at).project(this.camera).x * 0.6, -0.7, 0.7); }

  /** The finale has its own camera. */
  private directedCamera(dt: number, f: Finale): void {
    const s = f.shot, k = 1 - Math.exp(-dt * s.rate), j = Math.max(s.shake, this.shake) * 0.6;
    this.camPos.lerp(s.pos, k);
    this.camLook.lerp(s.look, 1 - Math.exp(-dt * s.rate * 1.8));
    this.camera.fov += (s.fov - this.camera.fov) * k;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.position.x += (Math.random() - 0.5) * j;
    this.camera.position.y += (Math.random() - 0.5) * j;
    this.camera.lookAt(this.camLook);
    // walls are only cut away while it is still coming in from outside them
    this.stage.update(Math.hypot(this.camPos.x, this.camPos.z) > 8.8 ? this.camPos : V.set(0, 0, 0));
    for (const o of this.fighters) if (!o.act && this.camPos.distanceTo(V.copy(o.pos).setY(1.2)) < 2.6) o.model.root.visible = false;   // a loser on their feet would fill the picture
  }

  /** Side-on camera perpendicular to the fighting axis; zooms with separation and keeps both framed. */
  private updateCamera(dt: number, snap = false): void {
    if (this.finale) { this.directedCamera(dt, this.finale); return; }
    if (this.barrage && this.directed) {
      const s = this.barrage.shot, k = 1 - Math.exp(-dt * s.rate);
      this.camPos.lerp(s.pos, k); this.camLook.lerp(s.look, k);
      this.camera.position.copy(this.camPos).add(V.set(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(this.shake));
      this.camera.lookAt(this.camLook);
      this.stage.update(this.camPos);
      return;
    }
    const [a, b] = this.fighters;
    const sep = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    const top = Math.max(a.pos.y, b.pos.y);
    const yaw = Math.atan2(this.depth.x, this.depth.z);
    let d = yaw - this.camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const k = snap ? 1 : 1 - Math.exp(-dt * 5);
    // turn faster the further the camera has fallen behind the fighting axis, so it never looks down the line
    this.camYaw += d * (snap ? 1 : 1 - Math.exp(-dt * (3.5 + 10 * Math.abs(d))));
    const aspectFix = Math.max(1, 1.6 / this.camera.aspect);
    let dist = THREE.MathUtils.clamp((5.2 + sep * 0.95 + top * 0.5) * aspectFix, 7, 22), rise = 0;
    this.high += ((a.offGround || b.offGround ? 1 : 0) - this.high) * k;
    if (this.high > 0.01) {
      // someone is up a tower or on the wind: step back until roof and flier both fit
      const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), need = Math.max((sep / 2 + 2.4) / (half * this.camera.aspect), (top + 4.2) / 2 / half);
      dist = THREE.MathUtils.lerp(dist, THREE.MathUtils.clamp(need, 9, 26), this.high);
      rise = this.high;
    }
    const star = this.phase === 'over' && this.winner !== null ? this.fighters[this.winner].pos : null;      // after the match the winner gets the picture
    const mx = star ? star.x * 0.8 + (a.pos.x + b.pos.x) * 0.1 : (a.pos.x + b.pos.x) / 2, mz = star ? star.z * 0.8 + (a.pos.z + b.pos.z) * 0.1 : (a.pos.z + b.pos.z) / 2;
    const want = new THREE.Vector3(mx + Math.sin(this.camYaw) * dist, 1.9 + sep * 0.07 + top * 0.45, mz + Math.cos(this.camYaw) * dist);
    const look = new THREE.Vector3(mx, THREE.MathUtils.lerp(1.25 + (a.pos.y + b.pos.y) * 0.3, 1.1 + top * 0.5, rise), mz);
    this.camPos.lerp(want, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.camera.lookAt(this.camLook);
    this.stage.update(this.camPos);
    // the camera often sits outside the parapet: hide the battlements on its side so they never block the fight
    const cr = Math.hypot(this.camPos.x, this.camPos.z);
    for (const o of this.occluders) {
      const or = Math.hypot(o.position.x, o.position.z);
      const facing = (o.position.x * this.camPos.x + o.position.z * this.camPos.z) / Math.max(1e-3, or * cr);
      o.visible = !(cr > ARENA_RADIUS - 2.5 && facing > 0.35);
    }
  }

  private hud(): HudState {
    const [a, b] = this.fighters;
    let banner = '';
    if (this.phase === 'intro') banner = this.phaseT < 0.9 ? 'READY' : 'FIGHT!';
    else if (this.phase === 'ko') banner = this.timer <= 0 ? 'TIME UP' : 'K.O.';
    return {
      phase: this.phase, banner,
      timer: Math.ceil(this.timer),
      hp: [Math.round(a.hpRatio * 200) / 200, Math.round(b.hpRatio * 200) / 200],
      energy: [Math.floor(a.energy), Math.floor(b.energy)],
      combo: [a.combo, b.combo],
      winner: this.winner,
      paused: this.paused,
      waiting: !!this.net && (this.silent > 0.5 || (this.frame === 0 && !this.net.bothReady)),
      models: [this.modelsReady[0], this.modelsReady[1]],
    };
  }

  private emitHud(): void {
    const h = this.hud();
    const key = JSON.stringify(h);
    if (key !== this.lastHud) { this.lastHud = key; this.onHud(h); }
  }
}
