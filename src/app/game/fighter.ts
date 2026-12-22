import * as THREE from 'three';
import { CharacterDef, GadgetId, GadgetKey, WRIST_LASER } from './roster';
import { FighterModel } from './model';
import { InputFrame, neutralInput } from './input';
import { AppendageMood } from './appendages';
import { TO_CAMERA, idleShow } from './idle-show';
import { ClipCue } from './body-clips';
import { Aloft, JET_CEILING } from './aloft';
import type { Tower } from './stage';

export type MoveId = 'l1' | 'l2' | 'l3' | 'l4' | 'l5' | 'k1' | 'k2' | 'heavy' | 'air' | 'juggle' | 'spike' | 'rush' | 'shot' | 'grab' | 'opener' | 'tower' | GlideMove | 'slam' | 'peck' | 'bolt' | 'bomb' | 'fire' | GadgetId;
/** Strikes out of the glide: a raking pass, feet first like an eagle, a spin with the wings out, a somersault into a heel, wings shut and fists first. */
export type GlideMove = 'g_rake' | 'g_talon' | 'g_roll' | 'g_flip' | 'g_bomb';
export interface MoveDef {
  id: MoveId; kind: 'light' | 'heavy' | 'special';
  startup: number; active: number; recover: number;
  dmg: number; range: number; kb: number; stun: number; launch: number;
  /** Hitstop (freeze) seconds on connect. */
  stop: number;
  /** Forward speed while winding up / swinging. */
  lunge: number;
  /** Energy gained by the attacker on hit. */
  gain: number;
  /** What the punch and the kick button lead to from here. */
  chain?: MoveId; kick?: MoveId;
  /** Where it lands: from his right (-1) to his left (1) as the one who throws it sees it, and how high: 1 head, 0 body, -1 legs. */
  at?: readonly [side: number, height: number];
  /** How far his fist or foot gets, in his own heights: he steps in until that is the distance. */
  far?: number;
  /** Drives the other one down into the roof. */
  down?: boolean;
}

export const MOVES: Record<MoveId, MoveDef> = {
  // Punches run l1 l2 l4 l5 l3, kicks k1 k2 heavy, and the two mix: every string goes forward through this list and ends in a launcher
  l1: { id: 'l1', kind: 'light', startup: 0.07, active: 0.09, recover: 0.16, dmg: 24, range: 1.55, kb: 2.4, stun: 0.34, launch: 0, stop: 0.045, lunge: 3, gain: 6, chain: 'l2', kick: 'k1', at: [1, 1], far: 0.45 },
  l2: { id: 'l2', kind: 'light', startup: 0.07, active: 0.09, recover: 0.18, dmg: 27, range: 1.6, kb: 2.6, stun: 0.36, launch: 0, stop: 0.05, lunge: 3.5, gain: 6, chain: 'l4', kick: 'k2', at: [-1, 1], far: 0.43 },
  l4: { id: 'l4', kind: 'light', startup: 0.08, active: 0.08, recover: 0.2, dmg: 28, range: 1.6, kb: 2.4, stun: 0.38, launch: 0, stop: 0.055, lunge: 3.5, gain: 6, chain: 'l5', kick: 'heavy', at: [1, 0], far: 0.38 },
  l5: { id: 'l5', kind: 'light', startup: 0.09, active: 0.08, recover: 0.22, dmg: 32, range: 1.65, kb: 3, stun: 0.42, launch: 0, stop: 0.06, lunge: 3.5, gain: 7, chain: 'l3', kick: 'heavy', at: [-1, 1], far: 0.4 },
  l3: { id: 'l3', kind: 'light', startup: 0.1, active: 0.1, recover: 0.3, dmg: 50, range: 1.75, kb: 5.5, stun: 0.4, launch: 7.6, stop: 0.09, lunge: 4.5, gain: 10, at: [0, 1], far: 0.42 },
  k1: { id: 'k1', kind: 'light', startup: 0.1, active: 0.09, recover: 0.22, dmg: 30, range: 1.75, kb: 2.6, stun: 0.38, launch: 0, stop: 0.055, lunge: 3, gain: 7, chain: 'l2', kick: 'k2', at: [-1, -1], far: 0.46 },
  k2: { id: 'k2', kind: 'light', startup: 0.13, active: 0.09, recover: 0.27, dmg: 42, range: 1.85, kb: 3.4, stun: 0.45, launch: 0, stop: 0.07, lunge: 3, gain: 8, chain: 'l5', kick: 'heavy', at: [1, 1], far: 0.5 },
  heavy: { id: 'heavy', kind: 'heavy', startup: 0.24, active: 0.1, recover: 0.36, dmg: 84, range: 1.95, kb: 7.5, stun: 0.5, launch: 8.4, stop: 0.13, lunge: 3.5, gain: 14, at: [-1, 1], far: 0.5 },
  // in the air after the one he has just launched: keeps him up, or sends him down
  juggle: { id: 'juggle', kind: 'light', startup: 0.08, active: 0.14, recover: 0.16, dmg: 34, range: 1.8, kb: 2.2, stun: 0.4, launch: 6, stop: 0.07, lunge: 0, gain: 7, at: [1, 1] },
  spike: { id: 'spike', kind: 'heavy', startup: 0.14, active: 0.16, recover: 0.24, dmg: 72, range: 1.9, kb: 3, stun: 0.5, launch: 1, stop: 0.15, lunge: 0, gain: 12, at: [0, 1], down: true },
  air: { id: 'air', kind: 'light', startup: 0.08, active: 0.22, recover: 0.14, dmg: 46, range: 1.65, kb: 5, stun: 0.36, launch: 0, stop: 0.07, lunge: 0, gain: 9 },
  rush: { id: 'rush', kind: 'special', startup: 0.28, active: 0.42, recover: 0.4, dmg: 190, range: 1.9, kb: 13, stun: 0.6, launch: 8.5, stop: 0.2, lunge: 15, gain: 0 },
  shot: { id: 'shot', kind: 'special', startup: 0.3, active: 0, recover: 0.42, dmg: 170, range: 0, kb: 11, stun: 0.55, launch: 6, stop: 0.16, lunge: 0, gain: 0 },
  // the rush that opens a barrage: only if it lands clean does the rest follow (barrage.ts)
  grab: { id: 'grab', kind: 'special', startup: 0.28, active: 0.42, recover: 0.4, dmg: 20, range: 1.9, kb: 0, stun: 0.5, launch: 0, stop: 0.12, lunge: 15, gain: 0 },
  // out of the glide; damage also grows with speed
  g_rake: { id: 'g_rake', kind: 'light', startup: 0.11, active: 0.26, recover: 0.2, dmg: 46, range: 1.6, kb: 5, stun: 0.4, launch: 0, stop: 0.07, lunge: 0, gain: 10 },
  g_talon: { id: 'g_talon', kind: 'heavy', startup: 0.17, active: 0.34, recover: 0.22, dmg: 78, range: 1.6, kb: 13, stun: 0.5, launch: 4.5, stop: 0.13, lunge: 0, gain: 14 },
  g_roll: { id: 'g_roll', kind: 'light', startup: 0.08, active: 0.38, recover: 0.16, dmg: 54, range: 1.75, kb: 6, stun: 0.45, launch: 5, stop: 0.08, lunge: 0, gain: 10 },
  g_flip: { id: 'g_flip', kind: 'heavy', startup: 0.27, active: 0.26, recover: 0.25, dmg: 82, range: 1.7, kb: 4, stun: 0.6, launch: 3, stop: 0.14, lunge: 0, gain: 14 },
  g_bomb: { id: 'g_bomb', kind: 'heavy', startup: 0.14, active: 3, recover: 0, dmg: 96, range: 1.3, kb: 8, stun: 0.6, launch: 6, stop: 0.16, lunge: 0, gain: 14 },
  /** The ground wave when fists first meets the roof. */
  slam: { id: 'slam', kind: 'heavy', startup: 0, active: 0, recover: 0, dmg: 60, range: 0, kb: 8, stun: 0.5, launch: 6, stop: 0.12, lunge: 0, gain: 10 },
  /** Gun or magic; the character's `ranged` fills in the numbers. */
  fire: { id: 'fire', kind: 'light', startup: 0.2, active: 0, recover: 0.3, dmg: 15, range: 0, kb: 2, stun: 0.3, launch: 0, stop: 0.03, lunge: 0, gain: 3 },
  // built into the armour (gadgets.ts draws them); damage of gas comes from the cloud
  wrist: { id: 'wrist', kind: 'light', startup: 0.2, active: 0, recover: 0.3, dmg: WRIST_LASER.dmg, range: 0, kb: 4, stun: 0.35, launch: 0, stop: 0.05, lunge: 0, gain: 4 },
  gas: { id: 'gas', kind: 'light', startup: 0.2, active: 0, recover: 0.36, dmg: 6, range: 0, kb: 0, stun: 0.3, launch: 0, stop: 0, lunge: 0, gain: 2 },
  taser: { id: 'taser', kind: 'heavy', startup: 0.16, active: 0.12, recover: 0.26, dmg: 40, range: 1.8, kb: 0.5, stun: 1.15, launch: 0, stop: 0.12, lunge: 4.5, gain: 8 },
  sonic: { id: 'sonic', kind: 'light', startup: 0.2, active: 0, recover: 0.38, dmg: 18, range: 0, kb: 2.5, stun: 1.1, launch: 0, stop: 0.05, lunge: 0, gain: 5 },
  // the shot that opens the tower toss, and the drop that ends it (tower-toss.ts)
  opener: { id: 'opener', kind: 'special', startup: 0.3, active: 0, recover: 0.42, dmg: 20, range: 0, kb: 1, stun: 0.6, launch: 0, stop: 0.08, lunge: 0, gain: 0 },
  tower: { id: 'tower', kind: 'special', startup: 0, active: 0, recover: 0, dmg: 70, range: 0, kb: 1.5, stun: 0.6, launch: 3, stop: 0.12, lunge: 0, gain: 0 },
  // not thrown by the fighter's own hands: companion.ts and barrage.ts
  peck: { id: 'peck', kind: 'light', startup: 0, active: 0, recover: 0, dmg: 42, range: 0, kb: 3, stun: 0.45, launch: 0, stop: 0.06, lunge: 0, gain: 6 },
  bolt: { id: 'bolt', kind: 'light', startup: 0, active: 0, recover: 0, dmg: 9, range: 0, kb: 1, stun: 0.4, launch: 0, stop: 0, lunge: 0, gain: 0 },
  bomb: { id: 'bomb', kind: 'special', startup: 0, active: 0, recover: 0, dmg: 80, range: 0, kb: 11, stun: 0.6, launch: 9, stop: 0.2, lunge: 0, gain: 0 },
};

/** While set, a director (finale.ts) moves the fighter instead of the player: gameplay leaves position and facing alone. */
export interface Act { cue: ClipCue; mood: AppendageMood; /** Forward tilt of the whole body, radians. */ pitch: number; /** Lean into a turn while gliding, radians: + drops the right wing. */ bank: number; glow: boolean }

export type FighterState = 'idle' | 'walk' | 'air' | 'dash' | 'step' | 'attack' | 'block' | 'hit' | 'launched' | 'down' | 'ko'
  /** Flying after the one he launched. */
  | 'chase'
  | 'run' | 'prowl' | 'seek' | 'climb' | 'perch' | 'glide' | 'slam' | 'taunt'
  /** Jets: running up on the ground, and standing in the air on their thrust. */
  | 'spool' | 'jet';

export const SPECIAL_COST = 50;
/** Seconds between two shots of a burst (the kicks in scripts/styles/ranged.py), and between two bursts. */
const SHOT_GAP = 0.16, RELOAD = 1.6;
/** Seconds before a gadget works again. */
const RECHARGE: Record<GadgetId, number> = { wrist: 1.6, gas: 6, taser: 4, sonic: 5.5 };
/** How long left and right stay swapped after a sound wave, stagger included. */
const DAZE = 2.8;
const GRAVITY = 24;
/** Jets: seconds of flight in a full tank, how much a take-off needs, and how long the engines run up while the wings lock out. */
const TANK = 11, LIFT_FUEL = 3, SPOOL = 0.6;
/** What an older skeleton without the newer clips does instead. */
const INSTEAD: Record<string, string> = { l4: 'l1', l5: 'l2', k1: 'l3', k2: 'l3', juggle: 'air_attack', spike: 'air_attack', hit_l: 'hit', hit_r: 'hit', hit_body: 'hit', run: 'walk_fwd', run4: 'walk_fwd', crawl: 'walk_fwd', climb: 'walk_fwd', perch: 'block', glide: 'air', stance: 'idle', g_rake: 'air_attack', g_talon: 'air_attack', g_roll: 'air', g_flip: 'air_attack', g_bomb: 'air_attack', slam: 'block', shoot: 'l2', signal: 'block', fire_rifle: 'block', fire_pistol: 'l1', fire_arm: 'l1', cast: 'l2', palm: 'l2', emote: 'victory' };
/** Glide strikes hold their pose this much longer than the clip, from the moment given, so they can still arrive. */
const HOLD = 0.12, HELD: Partial<Record<MoveId, number>> = { g_rake: 0.2, g_talon: 0.32, g_flip: 0.36 };
const heldTime = (id: MoveId | undefined, t: number): number => { const h = id && HELD[id]; return h && t > h ? Math.max(h, t - HOLD) : t; };
const TURN = Math.PI * 2;
/** Seconds a button press is remembered while he is busy, how long a launched opponent can be followed, and how early a guard turns a blow aside. */
const MEMORY = 0.2, FOLLOW = 0.6, PARRY = 0.13;
const PRESSES = ['light', 'heavy', 'special', 'shoot', 'dash', 'jumpP', 'taunt'] as const;
/** Share of a side step that is over. */
const t0 = (t: number): number => t / 0.2;
const swift = (x: number): number => x * x * (3 - 2 * x);
const STILL = neutralInput();
const AIM = new THREE.Vector3();
const UPRIGHT = new THREE.Vector3(), TILT = new THREE.Euler();

export class Fighter {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** Facing direction in the XZ plane (x → world X, y → world Z). */
  readonly face = new THREE.Vector2(1, 0);
  state: FighterState = 'idle';
  private camYaw = 0;
  /** How far the body is turned from the opponent toward the camera, for showing off. */
  private showYaw = 0;
  stateT = 0;
  hp: number;
  energy = 0;
  move: MoveDef | null = null;
  hasHit = false;
  onGround = true;
  invuln = 0;
  combo = 0;
  comboT = 0;
  /** Set when a projectile special reaches its release frame; consumed by the engine. */
  wantsShot = false;
  hovering = false;
  /** Fists have just met the roof; consumed by the engine. */
  wantsSlam = false;
  /** Calls the companion; consumed by the engine. */
  wantsHelp = false;
  /** Set by the engine once the match is decided. */
  won = false;
  act: Act | null = null;
  /** Electricity still running through them, and how long the sound still rings in their ears. */
  shocked = 0; dazed = 0;
  /** Above 0 while in a cloud of gas (gadgets.ts keeps it up): slow, and no dashing. */
  choking = 0;
  private readonly charge: Partial<Record<GadgetId, number>> = {};

  private buffered: MoveId | null = null;
  /** Presses that came while he could not act on them, and how old they are. */
  private readonly wish: Partial<Record<(typeof PRESSES)[number], number>> = {};
  /** The step a blow takes: how far in all, and how much of it is done. */
  private stepIn = 0; private stepped = 0;
  /** Above 0: he can go after the one he has just launched. */
  private follow = 0; private juggles = 0; private chaseWith: MoveId = 'juggle';
  /** Thrown down so hard that the roof shakes; consumed by the engine. */
  wantsCrash = false; private smashed = false;
  /** Which way the last blow came from. */
  private hurt = 'hit';
  private yaw: number | null = null;
  private stunT = 0;
  private hoverLeft = 0;
  private dashCd = 0;
  private airAttacked = false;
  private shotsFired = 0;
  private reload = 0;
  /** This character's own numbers for `fire`. */
  readonly fire: MoveDef | null;
  private readonly dir = new THREE.Vector3();
  private flash = 0;
  private punchSide = 1;
  private lean = 0; private yOff = 0; private zOff = 0; private roll = 0; private sy = 1;
  private armL = 0.1; private armR = 0.1; private wing = 0.25;
  private revealed = false;
  /** The whole body tilted and rolled round its hips while on the wind. */
  private pitch = 0; private bank = 0; private hips = 0;

  /** On the wind, also while striking out of it. */
  gliding = false;
  /** Flying on engines. */
  jetting = false;
  /** How hard the jets burn, 0 to 1, and what is left in the tank, in seconds. */
  thrust = 0; fuel = TANK;
  private landing = false;
  private readonly aloft: Aloft;
  /** Prowling fast rather than creeping. */
  private gallop = false;

  readonly radius: number;
  readonly reach: number;

  constructor(readonly def: CharacterDef, readonly model: FighterModel, readonly index: number, towers: readonly Tower[] = []) {
    this.aloft = new Aloft(this, towers);
    this.hp = def.stats.hp;
    const g = def.ranged;
    this.fire = g ? { ...MOVES.fire, dmg: g.dmg, stun: g.stun ?? MOVES.fire.stun, recover: 0.26 + (g.shots - 1) * SHOT_GAP, kb: g.look === 'storm' ? 8 : 2, launch: g.look === 'storm' ? 4.5 : 0 } : null;
    this.radius = 0.42 * def.build.width * def.scale;
    this.reach = 0.55 + 0.45 * def.scale;
  }

  get hpRatio(): number { return this.hp / this.def.stats.hp; }
  /** Gargoyle by birth: claws for stone, four legs or two, wings for the wind. */
  get wild(): boolean { return !!this.def.eyes && this.def.wings !== 'none'; }
  get offGround(): boolean { return this.gliding || this.jetting || this.state === 'climb' || this.state === 'perch'; }
  /** Low enough for a shot to pass over. */
  get low(): boolean { return this.state === 'prowl' || this.state === 'seek'; }
  /** Damage factor of the current strike. */
  get power(): number { return this.def.stats.power * (this.gliding ? this.aloft.force : 1) * Math.max(0.5, 1 - 0.07 * this.combo); }
  get canFire(): boolean { return !!this.fire && this.reload <= 0; }
  /** The gadget on this key, if it is charged. */
  ready(key: GadgetKey): GadgetId | null { const id = this.def.gadgets?.[key]; return id && (this.charge[id] ?? 0) <= 0 ? id : null; }
  private useGadget(inp: InputFrame): boolean {
    if (!inp.block || !this.onGround) return false;
    const id = (inp.shoot && this.ready('shoot')) || (inp.heavy && this.ready('heavy')) || (inp.light && this.ready('light'));
    if (!id) return false;
    this.charge[id] = RECHARGE[id];
    this.vel.x = this.vel.z = 0;
    this.startMove(id);
    return true;
  }
  get specialCost(): number { return this.def.special.cost ?? SPECIAL_COST; }
  get attacking(): boolean { return this.state === 'attack'; }
  /** True while the current strike's hitbox is live and has not connected yet. */
  get activeHit(): boolean {
    const m = this.move;
    return this.state === 'attack' && !!m && m.active > 0 && !this.hasHit && this.stateT >= m.startup && this.stateT < m.startup + m.active;
  }
  get hittable(): boolean { return this.state !== 'ko' && this.state !== 'down' && this.invuln <= 0; }

  private setState(s: FighterState, force = false): void {
    if (this.state !== s || force) { this.state = s; this.stateT = 0; }
    if (s !== 'glide' && s !== 'attack') { this.gliding = false; if (s !== 'jet') this.jetting = false; }
  }

  private takeOff(speed: number, rise: number): void {
    this.aloft.launch(speed, rise);
    this.onGround = false; this.airAttacked = true; this.move = null;
    this.setState('glide', true);
    this.gliding = true;
  }

  private startMove(id: MoveId): void {
    for (const k of PRESSES) delete this.wish[k];
    this.stepIn = this.stepped = 0;
    this.move = (id === 'fire' && this.fire) || MOVES[id];
    this.hasHit = false;
    this.buffered = null;
    this.shotsFired = 0;
    this.punchSide = -this.punchSide;
    this.setState('attack', true);
  }

  /** Steps in as far as this blow needs, so that it lands at arm's length whatever the distance was. */
  private measure(opp: Fighter): void {
    const m = this.move;
    if (!m?.far || !this.onGround) return;
    const d = Math.hypot(opp.pos.x - this.pos.x, opp.pos.z - this.pos.z), right = m.far * 2.4 * this.def.scale + opp.radius * 0.55, most = m.kind === 'heavy' ? 2.1 : this.combo > 0 ? 1.9 : 1.15;
    this.stepIn = Math.abs(opp.pos.y - this.pos.y) > 1.5 ? 0.3 : THREE.MathUtils.clamp(d - right, -0.12, most);
    if (d - right > most + 0.8) this.stepIn = 0.45;           // out of reach anyway: no lunge at the air
  }
  private recall(inp: InputFrame, dt: number): InputFrame {
    const out = { ...inp };
    for (const k of PRESSES) {
      if (inp[k]) this.wish[k] = 0;
      const age = this.wish[k];
      if (age === undefined) continue;
      if (age > MEMORY) delete this.wish[k]; else { this.wish[k] = age + dt; out[k] = true; }
    }
    return out;
  }
  private faceOpp(opp: Fighter): void {
    const dx = opp.pos.x - this.pos.x, dz = opp.pos.z - this.pos.z;
    const l = Math.hypot(dx, dz);
    if (l > 1e-3) this.face.set(dx / l, dz / l);
  }

  update(dt: number, inp: InputFrame, opp: Fighter, right: THREE.Vector3, depth: THREE.Vector3): void {
    this.flash = Math.max(0, this.flash - dt * 7);
    this.mark.copy(opp.pos);
    if (this.act) { this.shocked = this.dazed = this.choking = 0; return; }
    this.shocked -= dt; this.dazed -= dt; this.choking -= dt;
    for (const k in this.charge) this.charge[k as GadgetId]! -= dt;
    if (this.dazed > 0) inp = { ...inp, mx: -inp.mx, sideP: -inp.sideP };
    if (this.choking > 0) inp = { ...inp, dash: false, dashH: false };
    this.camYaw = Math.atan2(depth.x, depth.z);
    this.stateT += dt;
    this.dashCd -= dt;
    this.reload -= dt;
    this.invuln -= dt;
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    if (this.state !== 'ko') this.energy = Math.min(100, this.energy + 2.5 * dt);
    this.hovering = false;
    this.follow -= dt;
    const now = inp;
    inp = this.recall(inp, dt);
    if (this.jetting) this.fuel -= dt; else if (this.onGround) this.fuel = Math.min(TANK, this.fuel + dt * 1.6);
    const s = this.state;
    if (s === 'idle' || s === 'walk' || s === 'air' || s === 'block' || s === 'hit' || s === 'spool' || s === 'jet') this.faceOpp(opp);
    const spd = 3.5 * this.def.stats.speed * (this.choking > 0 ? 0.5 : 1);

    switch (s) {
      case 'idle':
      case 'walk': {
        if (this.groundActions(inp, right, depth)) break;
        const toward = Math.sign(this.face.x * right.x + this.face.y * right.z);
        const backing = inp.mx !== 0 && Math.sign(inp.mx) !== toward;
        const quick = inp.dashH && this.dashCd < 0.35;
        if (inp.mx !== 0 && quick && !inp.prowl) { this.setState('run'); break; }
        if (inp.prowl && this.wild) { this.setState('prowl'); break; }
        const v = inp.mx * spd * (backing ? 0.75 : 1);
        const k = 1 - Math.exp(-dt * (inp.mx !== 0 ? 16 : 20));
        this.vel.x += (right.x * v - this.vel.x) * k;
        this.vel.z += (right.z * v - this.vel.z) * k;
        this.setState(inp.mx !== 0 ? 'walk' : 'idle');
        break;
      }
      case 'run':
      case 'prowl': {
        // on two legs or four he looks where he is going, and only turns to fight when he strikes
        const four = s === 'prowl', on = four ? inp.prowl : inp.mx !== 0 && inp.dashH;
        this.faceOpp(opp);
        if (this.groundActions({ ...inp, dash: false, sideP: 0 }, right, depth)) break;
        if (!on) { this.setState('idle'); break; }
        this.gallop = four && inp.dashH;
        const v = inp.mx * spd * (four ? (this.gallop ? 2.35 : 0.62) : 1.95);
        const k = 1 - Math.exp(-dt * 12);
        this.vel.x += (right.x * v - this.vel.x) * k; this.vel.z += (right.z * v - this.vel.z) * k;
        if (inp.mx !== 0) this.face.set(right.x * inp.mx, right.z * inp.mx);
        break;
      }
      case 'seek':
        if (!inp.climb || this.stateT > 3) { this.vel.x = this.vel.z = 0; this.setState('idle'); }
        else if (this.aloft.approach()) { this.onGround = false; this.setState('climb'); }
        break;
      case 'climb': {
        const end = this.aloft.climb(dt, inp);
        if (end === 'top') this.setState('perch');
        else if (end === 'off') { this.faceOpp(opp); this.takeOff(7.5, 0.35); }
        break;
      }
      case 'perch':
        this.aloft.perch(dt);
        this.faceOpp(opp);
        if (this.stateT > 0.25 && (inp.jumpP || inp.light || inp.heavy || inp.dash || inp.mx !== 0 || this.stateT > 5)) this.takeOff(8, 0.3);
        break;
      case 'spool':
        this.vel.set(0, 0, 0);
        if (this.stateT >= SPOOL) this.liftOff(4.6);
        break;
      case 'jet':
        this.hang(dt, inp, right);
        if (inp.climbP || this.fuel <= 0) this.landing = true;
        else if (inp.dash) { this.takeOff(Math.max(7, Math.hypot(this.vel.x, this.vel.z)), 0.1); if (inp.mx !== 0) this.aloft.yaw = Math.atan2(right.x * inp.mx, right.z * inp.mx); }
        else if (inp.light) { this.takeOff(9, -0.2); this.startMove('g_rake'); }
        else if (inp.heavy) { this.takeOff(9, -0.2); this.startMove('g_talon'); }
        else if (inp.special && this.def.special.kind === 'projectile' && this.energy >= this.specialCost) { this.energy -= this.specialCost; this.startMove('shot'); }
        else if (inp.shoot) {
          const id = this.ready('shoot');
          if (id === 'wrist') { this.charge[id] = RECHARGE[id]; this.startMove(id); }
          else if (this.canFire) { this.reload = RELOAD; this.startMove('fire'); }
        }
        break;
      case 'glide':
        // jets: forward flight for as long as dash is held, then back to standing on the thrust
        if (this.jetting && ((!inp.dashH && this.stateT > 0.45) || this.fuel <= 0)) { this.setState('jet'); break; }
        this.aloft.glide(dt, inp, opp, right, false, false);
        if (inp.light) this.startMove('g_rake');
        else if (inp.heavy) this.startMove(inp.my < 0 ? 'g_flip' : 'g_talon');
        else if (inp.dash) { this.startMove('g_roll'); this.aloft.speed += 2.5; this.invuln = 0.28; }
        else if (inp.block && this.pos.y > 1.6) this.startMove('g_bomb');
        break;
      case 'taunt':
        // shows off until it is over or he changes his mind
        this.vel.x = this.vel.z = 0;
        if (this.stateT > 0.2 && this.groundActions({ ...inp, taunt: false }, right, depth)) break;
        if (this.stateT >= this.tauntTime || (this.stateT > 0.4 && inp.mx !== 0)) this.setState('idle');
        break;
      case 'slam':
        this.vel.set(0, 0, 0);
        if (this.stateT >= 0.55) this.setState('idle');
        break;
      case 'block':
        if (this.useGadget(inp)) break;
        if (!inp.block) this.setState('idle');
        break;
      case 'air': {
        const k = 1 - Math.exp(-dt * 6);
        this.vel.x += (right.x * inp.mx * spd * 0.9 - this.vel.x) * k * Math.abs(inp.mx);
        this.vel.z += (right.z * inp.mx * spd * 0.9 - this.vel.z) * k * Math.abs(inp.mx);
        if ((inp.light || inp.heavy) && !this.airAttacked) { this.airAttacked = true; this.startMove(inp.heavy ? 'spike' : 'air'); break; }
        if (inp.dash && this.dashCd <= 0) { this.startDash(inp, right); break; }
        if (inp.climbP && this.def.jets && this.fuel > LIFT_FUEL / 2) { this.liftOff(Math.max(2, this.vel.y)); break; }
        if (inp.climbP && this.wild && this.nearTower()) { this.setState('climb'); break; }
        if (this.wild && inp.jump && this.vel.y < 0 && this.pos.y > 2.4) { this.takeOff(Math.max(7, Math.hypot(this.vel.x, this.vel.z)), -0.1); break; }
        if (inp.jump && this.vel.y < 0 && this.hoverLeft > 0) {
          this.vel.y = Math.max(this.vel.y, -0.9);
          this.hoverLeft -= dt;
          this.hovering = true;
        }
        break;
      }
      case 'dash':
        this.vel.x = this.dir.x * 12.5;
        this.vel.z = this.dir.z * 12.5;
        this.vel.y = 0;
        if (this.stateT >= 0.18) { this.vel.x *= 0.3; this.vel.z *= 0.3; this.setState(this.onGround ? 'idle' : 'air'); }
        break;
      case 'step': {
        // the same way as before, but it swells and dies away
        const v = 1.6 * (0.2 + 1.35 * Math.sin(Math.PI * Math.min(1, t0(this.stateT) + 0.06))) / 0.21;
        this.vel.x = this.dir.x * v; this.vel.z = this.dir.z * v;
        if (this.stateT >= 0.2) { this.vel.multiplyScalar(0.25); this.setState('idle'); }
        break;
      }
      case 'chase': {
        // up after him, slowing as he closes in, and the blow is on its way before he arrives
        AIM.set(opp.pos.x - this.face.x * 1.05 * this.def.scale, Math.max(0.2, opp.pos.y - 0.1), opp.pos.z - this.face.y * 1.05 * this.def.scale).sub(this.pos);
        const d = AIM.length();
        this.faceOpp(opp);
        this.vel.lerp(AIM.multiplyScalar(Math.min(19, 5 + d * 9) / Math.max(d, 0.01)), 1 - Math.exp(-dt * 22));
        if (d < 1.5 || this.stateT > 0.45) { this.startMove(this.chaseWith); this.airAttacked = true; }
        break;
      }
      case 'attack':
        if (this.gliding && this.move) {
          const id = this.move.id;
          this.aloft.glide(dt, inp, opp, right, !this.hasHit, id === 'g_bomb' && this.stateT > this.move.startup);
        } else if (this.jetting) { if (inp.climbP) this.landing = true; this.hang(dt, STILL, right); }
        if (this.stateT <= dt * 1.5 && !this.stepIn) { this.faceOpp(opp); this.measure(opp); }
        if (!this.gliding && !this.jetting && (this.move?.id === 'juggle' || (this.move?.id === 'spike' && this.follow > -0.5))) this.vel.set(opp.vel.x * 0.6, this.stateT < this.move.startup ? opp.vel.y * 0.8 : 1.2, opp.vel.z * 0.6);
        this.updateAttack(inp, now, opp, dt, right);
        break;
      case 'hit':
        if (this.stateT >= this.stunT) this.setState(this.onGround ? 'idle' : 'air');
        break;
      case 'down':
        if (this.stateT >= 0.6) { this.invuln = 0.45; this.setState('idle'); }
        break;
      default:
        break;
    }

    // physics
    if (!this.onGround && this.state !== 'dash' && this.state !== 'chase' && !this.offGround && !(this.state === 'attack' && this.move?.id === 'juggle')) this.vel.y -= GRAVITY * dt;
    this.pos.addScaledVector(this.vel, dt);
    if (this.gliding && this.pos.y <= 0) {
      // touch down: fists first shakes the roof, otherwise he runs it out
      const fists = this.move?.id === 'g_bomb';
      this.pos.y = 0; this.vel.multiplyScalar(0.5).setY(0); this.onGround = true; this.airAttacked = false; this.move = null;
      if (fists) this.wantsSlam = true;
      this.setState(fists ? 'slam' : 'idle', true);
    } else if (this.jetting && this.pos.y <= 0) {
      this.pos.y = 0;
      if (this.state === 'jet' && this.vel.y <= 0) { this.vel.set(0, 0, 0); this.onGround = true; this.airAttacked = false; this.setState('idle'); }
    } else if (!this.onGround && this.pos.y <= 0 && this.vel.y <= 0 && !this.offGround) {
      this.pos.y = 0; this.vel.y = 0; this.onGround = true; this.airAttacked = false;
      if (this.state === 'launched') { if (this.smashed) this.wantsCrash = true; this.smashed = false; this.setState('down'); }
      else if (this.state === 'air' || (this.state === 'attack' && (this.move?.id === 'air' || this.move?.id === 'juggle' || this.move?.id === 'spike'))) { this.move = null; this.setState('idle'); }
    }
    const st = this.state;
    if (this.onGround && (st === 'block' || st === 'hit' || st === 'down' || st === 'ko' || (st === 'attack' && this.move?.id !== 'rush' && this.move?.id !== 'grab' && this.stateT > (this.move?.startup ?? 0) + (this.move?.active ?? 0)))) {
      const f = Math.exp(-9 * dt);
      this.vel.x *= f; this.vel.z *= f;
    }

    if (this.def.altModel && !this.revealed && this.hpRatio < 0.35) { this.revealed = true; this.model.setVariant(true); }
  }

  /** Off the ground, straight up, standing on the thrust. */
  private liftOff(rise: number): void {
    this.setState('jet', true);
    this.jetting = true; this.landing = false; this.onGround = false; this.move = null;
    this.vel.y = rise;
  }
  /** One frame of hovering: he moves in any direction and stops where he is, or settles onto his feet. */
  private hang(dt: number, inp: InputFrame, right: THREE.Vector3): void {
    const v = inp.mx * 5.6 * this.def.stats.speed, up = inp.my < 0 || inp.jump, k = 1 - Math.exp(-dt * 3.4);
    if (up && this.fuel > 0) this.landing = false;
    let rise = this.landing ? -Math.min(5.5, 0.8 + this.pos.y * 1.5) : up ? 4.8 : inp.my > 0 ? -4.8 : 0.22 * Math.sin(this.stateT * 2.3);
    if (this.pos.y > JET_CEILING) rise = Math.min(rise, 0);
    if (!this.landing && inp.my <= 0 && this.pos.y < 1.1) rise = Math.max(rise, 1.2);
    this.vel.x += (right.x * v - this.vel.x) * k; this.vel.z += (right.z * v - this.vel.z) * k; this.vel.y += (rise - this.vel.y) * k;
  }
  /** What the engines are asked for right now. */
  private get throttle(): number {
    if (!this.def.jets || this.act) return 0;
    if (this.state === 'spool') return 0.15 + 0.75 * Math.min(1, this.stateT / SPOOL);
    if (this.gliding) return 1;
    if (this.jetting) return THREE.MathUtils.clamp((this.landing ? 0.5 : 0.62) + 0.09 * this.vel.y, 0.35, 1);
    return this.hovering ? 0.7 : this.state === 'dash' ? 0.8 : 0;
  }

  private startDash(inp: InputFrame, right: THREE.Vector3): void {
    if (inp.mx !== 0) this.dir.copy(right).multiplyScalar(Math.sign(inp.mx));
    else this.dir.set(this.face.x, 0, this.face.y);
    this.dashCd = 0.55;
    this.setState('dash', true);
  }

  private groundActions(inp: InputFrame, right: THREE.Vector3, depth: THREE.Vector3): boolean {
    if ((inp.special || (inp.shoot && !this.def.ranged)) && this.energy >= this.specialCost) {           // the energy button always means something
      this.energy -= this.specialCost;
      this.startMove(({ rush: 'rush', projectile: 'shot', barrage: 'grab', toss: 'opener' } as const)[this.def.special.kind]);
      return true;
    }
    if (this.useGadget(inp)) return true;
    if (inp.climbP && this.def.jets && this.fuel >= LIFT_FUEL) { this.vel.x = this.vel.z = 0; this.setState('spool', true); return true; }
    if (inp.climbP && this.def.companion) this.wantsHelp = true;
    if (inp.climb && this.wild && this.aloft.seek()) { this.setState('seek', true); return true; }
    if (inp.shoot && this.canFire) { this.reload = RELOAD; this.vel.x = this.vel.z = 0; this.startMove('fire'); return true; }
    if (inp.taunt) { this.setState('taunt', true); return true; }
    // the big one takes a step toward him or a run-up; otherwise the kick button starts a string
    if (inp.heavy) { this.startMove(this.state === 'run' || inp.mx * (this.face.x * right.x + this.face.y * right.z) > 0.5 ? 'heavy' : 'k1'); return true; }
    if (inp.light) { this.startMove('l1'); return true; }
    if (inp.block) { this.vel.x = this.vel.z = 0; this.setState('block'); return true; }
    if (inp.dash && this.dashCd <= 0) { this.startDash(inp, right); return true; }
    if (inp.sideP !== 0) { this.dir.copy(depth).multiplyScalar(inp.sideP); this.setState('step', true); return true; }
    if (inp.jumpP) {
      this.vel.y = 9; this.onGround = false; this.hoverLeft = this.def.stats.hover;
      this.setState('air', true);
      return true;
    }
    return false;
  }

  /** The unique `emote` clip if there is one, else the style's victory pose, but never the whole of a long one. */
  private get tauntTime(): number { const c = this.model.clips; return Math.min(5, c?.duration('emote') || c?.duration('victory') || 1.4); }
  private nearTower(): boolean { return this.aloft.seek() && Math.hypot(this.aloft.tower!.apex.x - this.pos.x, this.aloft.tower!.apex.z - this.pos.z) < 3.4; }

  private updateAttack(inp: InputFrame, now: InputFrame, opp: Fighter, dt: number, right: THREE.Vector3): void {
    const m = this.move;
    if (!m) { this.setState('idle'); return; }
    const t = this.stateT;
    const swingEnd = m.startup + m.active;
    if (this.gliding) {
      if (t >= swingEnd + m.recover) { this.move = null; this.setState('glide', true); }
      return;
    }
    if (m.id === 'rush' || m.id === 'grab') {
      const v = t < m.startup ? 0 : t < swingEnd && !this.hasHit ? m.lunge : 0;
      if (t < swingEnd) { this.vel.x = this.face.x * v; this.vel.z = this.face.y * v; }
    } else if (this.onGround && m.far && t < swingEnd) {
      // all of the step is done when the blow lands
      const done = this.stepIn * swift(Math.min(1, t / m.startup)), v = t < m.startup + dt ? (done - this.stepped) / Math.max(dt, 1e-4) : 0;
      this.stepped = done;
      this.vel.x = this.face.x * v; this.vel.z = this.face.y * v;
    } else if (this.onGround && t < swingEnd) {
      this.vel.x = this.face.x * m.lunge; this.vel.z = this.face.y * m.lunge;
    }
    // he has thrown him into the air: go after him
    if (this.hasHit && this.follow > 0 && opp.state === 'launched' && t > m.startup + 0.1 && (inp.dash || inp.light || inp.heavy)) {
      this.chaseWith = inp.heavy || this.juggles >= 2 ? 'spike' : 'juggle';
      this.juggles++;
      this.move = null; this.onGround = false;
      if (m.id !== 'juggle') this.vel.y = 4;
      this.setState('chase', true);
      return;
    }
    if (m.id === 'shot' || m.id === 'fire' || m.id === 'wrist' || m.id === 'opener' || m.id === 'gas' || m.id === 'sonic') {
      const n = m.id === 'fire' ? this.def.ranged!.shots : 1;
      if (this.shotsFired < n && t >= m.startup + this.shotsFired * SHOT_GAP) { this.shotsFired++; this.wantsShot = true; }
    }
    if ((m.chain || m.kick) && t > m.startup * 0.5) {
      if (now.light && m.chain) this.buffered = m.chain;
      else if (now.heavy && m.kick) this.buffered = m.kick;
    }
    if (this.buffered && t >= swingEnd + (this.hasHit ? 0.01 : m.recover * 0.35)) { this.faceOpp(opp); this.startMove(this.buffered); this.measure(opp); return; }
    // the last part of a blow can be broken off to guard, dash away or step aside
    if (this.onGround && !this.jetting && t > swingEnd + m.recover * 0.45) {
      if (inp.block) { this.move = null; this.setState('block'); return; }
      if (inp.dash && this.dashCd <= 0) { this.move = null; this.startDash(inp, right); return; }
    }
    if (t >= swingEnd + m.recover) { this.move = null; this.setState(this.jetting ? 'jet' : this.onGround ? 'idle' : 'air'); }
  }

  /** Applies a connected hit. Returns the damage actually dealt. */
  /** His blow was turned aside. */
  stagger(dirX: number, dirZ: number): void {
    this.move = null; this.buffered = null;
    this.vel.x = dirX * 3; this.vel.z = dirZ * 3;
    this.stunT = 0.42; this.hurt = 'hit';
    this.model.clips?.jolt(-8, 7, 0);
    if (this.onGround) this.setState('hit', true);
  }
  takeHit(m: MoveDef, power: number, dirX: number, dirZ: number): { dmg: number; blocked: boolean; ko: boolean; parried?: boolean } {
    const blocked = this.state === 'block' && this.onGround;
    // guard raised at the last moment: the blow is turned aside, and the one who threw it is open
    if (blocked && this.stateT < PARRY && m.range > 0) { this.energy = Math.min(100, this.energy + 10); this.model.clips?.jolt(0, 5, 0); return { dmg: 0, blocked, ko: false, parried: true }; }
    const side = m.at?.[0] ?? 0, high = m.at?.[1] ?? 0.5, hard = (blocked ? 0.35 : 1) * (m.kind === 'light' ? 1 : 1.5);
    // his left is the other one's right
    this.model.clips?.jolt(high > 0 ? -9 * hard : high < 0 ? 3 * hard : 7 * hard, -8 * side * hard, 4 * side * hard);
    this.hurt = high === 0 ? 'hit_body' : side > 0 ? 'hit_r' : side < 0 ? 'hit_l' : 'hit';
    this.smashed = !!m.down && !blocked;
    const dmg = Math.round(m.dmg * power * (blocked ? (m.kind === 'light' ? 0.1 : 0.25) : 1));
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 1;
    this.energy = Math.min(100, this.energy + (blocked ? 3 : 6));
    this.move = null;
    this.shocked = 0;
    if (this.hp <= 0) {
      this.dazed = 0;
      this.vel.set(dirX * m.kb * 0.8, 7.5, dirZ * m.kb * 0.8);
      this.onGround = false;
      this.setState('ko', true);
      return { dmg, blocked, ko: true };
    }
    if (blocked) {
      this.vel.x = dirX * m.kb * 0.45; this.vel.z = dirZ * m.kb * 0.45;
      return { dmg, blocked, ko: false };
    }
    if (m.id === 'sonic') this.dazed = DAZE;
    if (m.launch > 0 || !this.onGround) {
      // every further blow in the air lifts him a little less
      this.vel.set(dirX * m.kb * 0.65, m.down ? -13 : Math.max(m.launch * (this.onGround ? 1 : 0.85), 4.5), dirZ * m.kb * 0.65);
      this.onGround = false;
      this.setState('launched', true);
    } else {
      this.vel.x = dirX * m.kb; this.vel.z = dirZ * m.kb;
      this.stunT = m.stun;
      if (m.id === 'taser') this.shocked = m.stun;
      this.setState('hit', true);
    }
    return { dmg, blocked, ko: false };
  }

  registerHit(m: MoveDef): void {
    this.hasHit = true;
    this.energy = Math.min(100, this.energy + m.gain);
    this.combo += 1;
    this.comboT = 1.1;
    if (m.id === 'l3' || m.id === 'heavy') this.juggles = 0;
    this.follow = m.id === 'l3' || m.id === 'heavy' || m.id === 'juggle' ? FOLLOW : 0;
    // his victim is a springboard: feet first pushes off again, the others carry on past
    if (m.id === 'g_talon') this.aloft.rise = 0.85;
    else if (m.id === 'g_flip' || m.id === 'g_bomb') this.aloft.rise = 0.5;
    if (m.id === 'g_bomb') { this.move = null; this.setState('glide', true); this.gliding = true; }
  }

  /** Procedural pose. Works on the wrapper, so it drives capsules and unrigged .glb models alike. */
  animate(dt: number, time: number): void {
    const p = this.model.pose;
    this.thrust += (this.throttle - this.thrust) * (1 - Math.exp(-dt * (this.throttle > this.thrust ? 7 : 5)));
    let lean = 0, yOff = 0, zOff = 0, roll = 0, sy = 1, armL = 0.1, armR = 0.1, wing = 0.25, spin = 0;
    const t = this.stateT;
    switch (this.state) {
      case 'idle': yOff = Math.sin(time * 3 + this.index) * 0.025; armL = armR = -0.5; break;
      case 'walk': yOff = Math.abs(Math.sin(time * 11)) * 0.06; lean = 0.14; armL = -0.5 + Math.sin(time * 11) * 0.5; armR = -0.5 - Math.sin(time * 11) * 0.5; break;
      case 'air': sy = 1.06; lean = 0.1; wing = this.hovering ? 0.9 : 0.7; armL = armR = -0.3; break;
      case 'dash': case 'chase': lean = 0.6; wing = 0.9; armL = armR = 0.9; break;
      case 'step': roll = Math.sin((t / 0.2) * Math.PI) * 0.45; sy = 0.92; break;
      case 'block': lean = -0.12; armL = armR = -2.3; sy = 0.96; wing = 0; break;
      case 'taunt': yOff = Math.abs(Math.sin(t * 7)) * 0.12; lean = -0.15; armL = armR = -2.6; wing = 0.9; break;
      case 'hit': lean = -0.4; yOff = Math.sin(time * 70) * 0.02; armL = armR = 0.5; break;
      case 'launched': lean = -1.25; wing = 0.8; armL = armR = -1; break;
      case 'down': lean = -Math.PI / 2; yOff = 0.3 * this.def.scale; break;
      case 'ko': lean = this.onGround ? -Math.PI / 2 : -1.2; yOff = this.onGround ? 0.3 * this.def.scale : 0; break;
      case 'attack': {
        const m = this.move;
        if (!m) break;
        const end = m.startup + m.active;
        const wind = t < m.startup;
        const swing = !wind && t < end;
        const punch = wind ? 0.4 : swing ? -1.6 : -0.6;
        if (m.id === 'heavy') {
          spin = THREE.MathUtils.smoothstep(t, 0.06, end + 0.05) * Math.PI * 2;
          lean = wind ? -0.2 : 0.35; zOff = swing ? 0.35 : 0; armL = armR = -1.4; wing = 0.8;
        } else if (m.id === 'rush') {
          lean = wind ? -0.3 : 0.95; armL = armR = wind ? 0.6 : -1.9; wing = 1.1; yOff = wind ? 0 : 0.2;
        } else if (m.id === 'shot') {
          lean = wind ? -0.1 : -0.25; armR = -1.57; armL = -0.4;
        } else if (m.id === 'fire' || m.id === 'wrist' || m.id === 'gas' || m.id === 'sonic') {
          lean = wind ? 0.05 : -0.08; armR = armL = -1.5;
        } else if (m.id === 'air') {
          lean = 0.7; armL = armR = -1.7; wing = 0.9;
        } else {
          lean = wind ? -0.05 : 0.3; zOff = swing ? 0.28 : 0;
          if (m.id === 'l3') { armL = armR = punch; lean += 0.15; }
          else if (this.punchSide > 0) { armR = punch; armL = -0.9; } else { armL = punch; armR = -0.9; }
        }
        break;
      }
    }
    const k = 1 - Math.exp(-dt * 26);
    this.lean += (lean - this.lean) * k;
    this.yOff += (yOff - this.yOff) * k;
    this.zOff += (zOff - this.zOff) * k;
    this.roll += (roll - this.roll) * k;
    this.sy += (sy - this.sy) * k;
    this.armL += (armL - this.armL) * k;
    this.armR += (armR - this.armR) * k;
    this.wing += (wing - this.wing) * k;
    p.rotation.set(this.lean, spin, this.roll);
    p.position.set(0, this.yOff, this.zOff);
    p.scale.set(2 - this.sy, this.sy, 2 - this.sy);
    this.tilt(dt);
    let cue = this.fromEase(this.clipCue());
    if (this.model.clips && !this.model.clips.has(cue.name)) {
      const other = INSTEAD[cue.name] ?? (cue.name === 'flurry' ? (Math.floor((cue.time ?? 0) / 0.17) % 2 ? 'l2' : 'l1') : '');
      if (other) cue = { ...cue, name: other, ...(cue.name === 'flurry' ? { time: 0.1 } : {}) };
    }
    // a move without a clip of its own keeps the whole-figure motion, over the idle stance
    if (this.model.clips && !this.model.clips.has(cue.name)) { this.model.clips.update(dt, { name: 'idle' }); this.lay(p); }
    else if (this.model.clips) {
      // the skeleton does the acting; only a shiver is left on the wrapper while being hit
      const show = TO_CAMERA.has(cue.name);
      const off = this.camYaw - Math.atan2(this.face.x, this.face.y);
      const want = show ? Math.atan2(Math.sin(off), Math.cos(off)) * 0.8 : 0;
      this.showYaw += (want - this.showYaw) * (1 - Math.exp(-dt * (show ? 7 : 18)));
      p.rotation.set(this.act?.pitch ?? 0, this.showYaw, this.act?.bank ?? 0, 'ZXY');
      p.scale.setScalar(1);
      p.position.set(0, 0, this.state === 'hit' && t < 0.12 ? Math.sin(time * 90) * 0.03 : 0);
      // knees going: he reels from side to side
      if (this.dazed > 0 && this.onGround) { const w = Math.min(1, this.dazed); p.rotation.z += 0.16 * w * Math.sin(time * 5.2); p.rotation.x += 0.09 * w * Math.sin(time * 3.7); }
      if (this.shocked > 0) p.position.set(Math.sin(time * 97) * 0.022, 0, Math.sin(time * 83) * 0.022);
      if (this.hips > 0.01 || Math.abs(this.pitch) > 0.01) this.lay(p);
      this.model.clips.update(dt, cue);
    } else { if (this.act) this.mime(p, cue, time); this.lay(p); }
    const parts = this.model.parts;
    if (parts.armL) parts.armL.rotation.x = this.armL;
    if (parts.armR) parts.armR.rotation.x = this.armR;
    if (parts.wingL) parts.wingL.rotation.y = this.wing;
    if (parts.wingR) parts.wingR.rotation.y = -this.wing;

    const e = this.flash;
    for (const m of this.model.materials) m.emissive.setScalar(e * (this.model.clips ? 0.4 : 0.85));
    this.model.root.visible = this.invuln > 0 ? Math.floor(time * 30) % 2 === 0 : true;
    this.model.root.position.copy(this.pos);
    const aim = Math.atan2(this.face.x, this.face.y);
    if (this.yaw === null || this.act || this.gliding || this.offGround) this.yaw = aim;
    const off = Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw));
    this.yaw += off * (1 - Math.exp(-dt * (this.state === 'attack' ? 34 : 17)));
    this.model.root.rotation.y = this.yaw;
    this.model.eyes?.update(dt, this.glowing, this.act?.glow === false);
    if (this.model.appendages.length) {
      const mood = this.appendageMood();
      for (const a of this.model.appendages) a.update(dt, mood);
    }
  }

  /** Works out how the body lies on the wind, or against the stone. */
  private tilt(dt: number): void {
    const id = this.gliding ? this.move?.id : undefined, t = heldTime(id, this.stateT), ease = THREE.MathUtils.smoothstep;
    let pitch = 0, bank = 0;
    if (this.gliding) {
      pitch = this.aloft.pitch; bank = this.aloft.bank;
      if (id === 'g_talon') pitch = THREE.MathUtils.lerp(pitch, -0.5, ease(t, 0, 0.16) * (1 - ease(t, 0.4, 0.6)));       // swings his feet forward, like an eagle
      else if (id === 'g_roll') bank += 2 * TURN * ease(t, 0.02, 0.56);
      else if (id === 'g_flip') pitch += (TURN - pitch) * ease(t, 0, 0.27) + pitch * ease(t, 0.42, 0.64);              // over forward, heel first
      else if (id === 'g_bomb') pitch = 2.65;
    } else if (this.jetting) {
      // he tips the way he wants to go, like anything that stands on its thrust
      const fwd = this.vel.x * this.face.x + this.vel.z * this.face.y, side = this.vel.x * this.face.y - this.vel.z * this.face.x;
      pitch = THREE.MathUtils.clamp(fwd * 0.07, -0.35, 0.45); bank = THREE.MathUtils.clamp(-side * 0.07, -0.35, 0.35);
    } else if (this.state === 'climb') pitch = this.aloft.slope;
    if (id !== 'g_flip' && this.pitch > 4) this.pitch -= TURN;
    if (id !== 'g_roll' && this.bank > 5) this.bank -= 2 * TURN;
    const k = 1 - Math.exp(-dt * 20);
    this.pitch += (pitch - this.pitch) * k;
    this.bank += (bank - this.bank) * k;
    this.hips += ((this.gliding || this.jetting ? 1 : 0) - this.hips) * k;
  }
  private lay(p: THREE.Object3D): void {
    if (Math.abs(this.pitch) < 0.005 && Math.abs(this.bank) < 0.005) return;
    TILT.set(this.pitch, 0, this.bank, 'ZXY');
    p.rotation.copy(TILT);
    // round the hips rather than the feet
    const h = 1.3 * this.def.scale * this.hips;
    UPRIGHT.set(0, h, 0).applyEuler(TILT);
    p.position.set(-UPRIGHT.x, h - UPRIGHT.y, -UPRIGHT.z);
  }
  /** A model without a skeleton still takes part in a scripted attack, as a whole figure. */
  private mime(p: THREE.Object3D, cue: ClipCue, time: number): void {
    const beat = Math.sin((cue.time ?? time) * 37);
    if (cue.name === 'flurry') { p.rotation.x = 0.22 + 0.16 * beat; p.position.z = 0.16 + 0.16 * beat; p.rotation.y = 0.35 * Math.sin((cue.time ?? time) * 18.5); }
    else if (cue.name === 'hit') { p.rotation.x = -0.22 + 0.12 * Math.sin(time * 60); }
    else if (cue.name === 'launched') p.rotation.x = -1.1;
    else if (cue.name === 'shoot') p.rotation.x = -0.08 + 0.05 * beat;
    else if (cue.name === 'signal') p.rotation.x = -0.15;
    else if (cue.name === 'dash') p.rotation.x = 0.2;
    else if (cue.name === 'toss') p.rotation.x = (cue.time ?? 0) < 0.85 ? -0.12 : 0.14;
  }

  /** Where the opponent's feet are. */
  private readonly mark = new THREE.Vector3();
  private get glowing(): boolean { return this.act ? this.act.glow : this.state === 'attack' && this.move?.kind === 'special'; }

  /** A fighter who stands at ease does not take up a stance to shoot: only the arm comes up. */
  private fromEase(cue: ClipCue): ClipCue {
    const clips = this.model.clips, n = cue.name;
    if (!clips?.atEase) return cue;
    if (n === 'stance') return { ...cue, name: 'idle' };
    const wrist = (n === 'fire_arm' || n === 'shoot') && (this.def.ranged?.style === 'arm' || this.def.gadgets?.shoot === 'wrist'), gun = (n === 'fire_rifle' || n === 'fire_pistol') && !clips.has(n);
    if (!wrist && !gun) return cue;
    const t = cue.time ?? 0, since = n === 'shoot' ? t : t - 0.2;
    AIM.copy(this.mark).sub(this.pos);
    const flat = Math.max(0.6, Math.hypot(AIM.x, AIM.z));
    AIM.set(this.face.x, THREE.MathUtils.clamp(AIM.y / flat, -1, 1), this.face.y).normalize();
    return { name: 'idle', fade: 0.1, aim: { dir: AIM, kick: since >= 0 ? Math.max(0, 1 - since / 0.12) : 0 } };
  }

  /** Which body clip fits what the fighter is doing right now. */
  private clipCue(): ClipCue {
    if (this.act) return this.act.cue;
    const t = this.stateT;
    switch (this.state) {
      case 'walk': {
        const ahead = this.vel.x * this.face.x + this.vel.z * this.face.y >= 0;
        const name = ahead ? 'walk_fwd' : 'walk_back';
        return { name, rate: this.model.clips?.rateFor(name, Math.hypot(this.vel.x, this.vel.z)) ?? 1.9 * this.def.stats.speed, fade: 0.24 };
      }
      case 'air': return { name: 'air', fade: 0.24 };
      case 'spool': return { name: 'stance', fade: 0.12 };
      case 'jet': return { name: 'air', fade: 0.25 };
      case 'run': return { name: 'run', rate: this.model.clips?.rateFor('run', Math.hypot(this.vel.x, this.vel.z)) ?? 1.05 * this.def.stats.speed, fade: 0.22 };
      case 'prowl': {
        const v = Math.hypot(this.vel.x, this.vel.z);
        return this.gallop && v > 1 ? { name: 'run4', rate: 1.1 * this.def.stats.speed, fade: 0.12 } : { name: 'crawl', rate: v > 0.2 ? 1.5 : 0, fade: 0.14 };
      }
      case 'seek': return { name: 'run4', rate: 1.2 * this.def.stats.speed, fade: 0.1 };
      case 'climb': return { name: 'climb', time: this.aloft.climbTime * 0.8, fade: 0.1 };
      case 'perch': return { name: 'perch', fade: 0.16 };
      case 'glide': return { name: 'glide', fade: 0.16 };
      case 'slam': return { name: 'slam', time: t, fade: 0.05 };
      case 'taunt': return { name: 'emote', time: t, fade: 0.15 };
      case 'chase': return { name: this.model.clips?.has('chase') ? 'chase' : 'air', fade: 0.12 };
      case 'dash': return { name: 'dash', time: t, fade: 0.09 };
      case 'step': return { name: this.dir.x * this.face.y - this.dir.z * this.face.x > 0 ? 'step_l' : 'step_r', time: t, fade: 0.09 };
      case 'block': return { name: 'block', time: t, fade: 0.1 };
      // a long stagger hangs in the middle of the clip: rattled by current, or swaying
      case 'hit': return { name: this.hurt, time: this.shocked > 0 ? 0.11 + 0.035 * Math.sin(t * 60) : this.stunT > 0.7 && t < this.stunT - 0.2 ? 0.14 + 0.05 * Math.sin(t * 5) : this.stunT > 0.7 ? Math.max(0.15, t - this.stunT + 0.4) : t, fade: 0.08 };
      case 'launched': return { name: 'launched', time: t, fade: 0.14 };
      case 'down': return t < 0.3 ? { name: 'down', time: t, fade: 0.1 } : { name: 'getup', time: (t - 0.3) * 1.5, fade: 0.12 };
      case 'ko': return this.onGround ? { name: 'down', time: 1, fade: 0.2 } : { name: 'launched', time: t, fade: 0.14 };
      case 'attack': {
        const id = this.move?.id;
        if (id === 'fire') { const how = this.def.ranged!.style; return { name: how === 'cast' ? 'cast' : `fire_${how}`, time: t, fade: 0.06 }; }
        if (id === 'wrist' || id === 'gas' || id === 'opener') return { name: 'fire_arm', time: t, fade: 0.06 };
        if (id === 'sonic') return { name: 'cast', time: t, fade: 0.06 };
        if (id === 'taser') return { name: 'palm', time: t, fade: 0.05 };
        // what is left of the pose before is gone when the blow lands
        return { name: id === 'air' ? 'air_attack' : id === 'shot' ? 'l2' : id === 'grab' ? 'rush' : id ?? 'idle', time: id === 'shot' ? t - 0.2 : heldTime(id, t), fade: Math.max(0.08, (this.move?.startup ?? 0.1) * 0.95) };
      }
      default: return this.won ? { name: 'victory', fade: 0.45 } : idleShow(this.model.clips, t - this.index * 5).cue;
    }
  }

  private appendageMood(): AppendageMood {
    if (this.act) return this.act.mood;
    if (this.def.jets && this.gliding) return 'cruise';
    if (this.jetting || this.state === 'spool' || (this.def.jets && this.hovering)) return 'locked';
    switch (this.state) {
      case 'air': return this.hovering && this.def.wings !== 'bat' ? 'flap' : 'glide';      // gargoyles hang on the wind, they never beat their wings
      case 'dash': case 'run': case 'chase': return 'swept';
      case 'prowl': case 'seek': return 'heave';
      case 'climb': return 'heave';
      case 'perch': return 'rest';
      case 'glide': return this.aloft.rise < -0.55 ? 'swept' : 'soar';
      case 'slam': return 'flare';
      case 'taunt': return 'hype';
      case 'block': return 'guard';
      case 'hit': case 'launched': return 'flare';
      case 'down': case 'ko': return 'limp';
      case 'attack': if (this.gliding) return this.move?.id === 'g_bomb' ? 'swept' : this.move?.id === 'g_rake' ? 'soar' : 'flare';
        return this.move?.kind === 'light' ? 'alert' : 'flare';
      case 'walk': case 'step': return 'alert';
      default: return this.won ? (this.model.clips?.has('emote') ? 'hype' : 'flare') : idleShow(this.model.clips, this.stateT - this.index * 5).mood;
    }
  }
}
