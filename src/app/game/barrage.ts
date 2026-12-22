import * as THREE from 'three';
import { MOVES, type Fighter, type MoveDef } from './fighter';
import { loadAirship, loadWeapon } from './prop';
import { sound } from './sound';

/** The three parts of the attack: how many blows, one every BEAT (the `flurry` clip has ten to a round), then arrows, then bombs. */
const HITS = 50, BEAT = 0.085, ARROWS = 9, NOCK = 0.17, BOMBS = 8;
const FLURRY_END = 0.12 + HITS * BEAT;
const KICK_AT = FLURRY_END + 0.12, SHOOT_AT = KICK_AT + 0.75, SIGNAL_AT = SHOOT_AT + 0.25 + ARROWS * NOCK + 0.2, STRIKE_AT = SIGNAL_AT + 1.0, LAST_AT = STRIKE_AT + 1.35;
/** How far the kick sends them. */
const THROWN = 5.4;
const lerp = THREE.MathUtils.lerp, step = THREE.MathUtils.smoothstep;
const W = new THREE.Vector3();

export interface BarrageHost {
  scene: THREE.Scene;
  /** Damage without knocking anyone about; never the last of their health. */
  hurt(target: Fighter, m: MoveDef, at: THREE.Vector3, show: boolean): void;
  /** The end: a real hit, back to normal play. */
  finish(m: MoveDef): void;
  blast(at: THREE.Vector3, size: number): void;
  shake(k: number): void;
  /** The front of the wrist launcher, if he wears one. */
  muzzle(out: THREE.Vector3): THREE.Vector3 | null;
}
interface Arrow { mesh: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; done: boolean }
interface Shell { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; last: boolean }

/** The Hunter's special: fifty blows, a kick, nine arrows off the wrist, and an air strike from the ship. Holds both fighters until it is over. */
export class Barrage {
  t = 0;
  /** Both fighters are free again; the ship may still be flying off. */
  over = false;
  gone = false;
  readonly shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), rate: 6 };
  private hits = 0; private shots = 0; private bombs = 0;
  private readonly dir = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly thrown = new THREE.Vector3();
  private readonly ship = new THREE.Group();
  private readonly arrows: Arrow[] = [];
  private readonly shells: Shell[] = [];
  private readonly shellMat = new THREE.MeshBasicMaterial({ color: 0xffb35a });
  private struckAt = -1;
  private arrowModel: THREE.Object3D | null = null;
  private kicked = false; private called = false;

  constructor(private readonly a: Fighter, private readonly v: Fighter, private readonly host: BarrageHost, camera: THREE.Vector3) {
    this.dir.set(a.face.x, 0, a.face.y);
    this.side.set(-this.dir.z, 0, this.dir.x);
    if (this.side.dot(W.copy(camera).sub(a.pos)) < 0) this.side.negate();
    // toe to toe, with room behind the victim to be thrown across
    const gap = a.radius + v.radius + 0.35, room = 9 - THROWN;
    this.start.copy(v.pos).setY(0);
    const along = this.start.dot(this.dir), back = Math.max(0, along - room);
    this.start.addScaledVector(this.dir, -back);
    this.v.pos.copy(this.start); this.a.pos.copy(this.start).addScaledVector(this.dir, -gap);
    for (const f of [a, v]) { f.vel.set(0, 0, 0); f.move = null; f.onGround = true; }
    v.face.set(-this.dir.x, -this.dir.z);
    a.act = { cue: { name: 'flurry', time: 0, fade: 0.06 }, mood: 'alert', pitch: 0, bank: 0, glow: false };
    v.act = { cue: { name: 'hit', time: 0.1, fade: 0.05 }, mood: 'flare', pitch: 0, bank: 0, glow: false };
    this.shot.pos.copy(camera);
    this.ship.visible = false;
    host.scene.add(this.ship);
    void loadAirship(15).then((m) => this.ship.add(m));
    void loadWeapon('arrow').then((m) => { this.arrowModel = m; });
  }

  update(dt: number): void {
    this.t += dt;
    if (!this.over) this.fight();
    this.fly(dt);
    this.drop(dt);
    if (this.over && this.t > LAST_AT + 3.5) { this.host.scene.remove(this.ship); this.gone = true; }
  }

  private jolt(m: MoveDef, power: number, height: number, show: boolean): void {
    this.struckAt = this.t;
    W.copy(this.v.pos).addScaledVector(this.dir, -this.v.radius).setY(this.v.pos.y + height * this.v.def.scale);
    this.host.hurt(this.v, { ...m, dmg: power }, W, show);
  }

  private fight(): void {
    const { a, v, t } = this, act = a.act!, vic = v.act!;
    const cam = this.shot;
    if (t < KICK_AT) {
      while (this.hits < HITS && t >= 0.12 + this.hits * BEAT) {
        this.hits++;
        this.jolt(MOVES.bolt, 3, 1 + 0.6 * Math.random(), this.hits % 5 === 1);
        a.combo = this.hits; a.comboT = 2.2;
        this.host.shake(0.05 + 0.05 * (this.hits / HITS));
      }
      act.cue = { name: 'flurry', time: Math.max(0, t - 0.12) % (BEAT * 10), fade: 0.06 };
      // driven back a little with every blow
      const back = 0.9 * step(t, 0, FLURRY_END);
      v.pos.copy(this.start).addScaledVector(this.dir, back);
      a.pos.copy(v.pos).addScaledVector(this.dir, -(a.radius + v.radius + 0.35));
      const u = t / KICK_AT, turn = lerp(-0.25, 1.05, u), far = lerp(5.4, 3.9, u);
      cam.look.copy(a.pos).add(v.pos).multiplyScalar(0.5).setY(1.5);
      cam.pos.copy(cam.look).addScaledVector(this.side, Math.cos(turn) * far).addScaledVector(this.dir, -Math.sin(turn) * far).setY(lerp(2.1, 1.25, u));
      cam.rate = 7;
    } else if (t < SIGNAL_AT) {
      if (!this.kicked) { this.kicked = true; this.thrown.copy(v.pos); }
      const k = t - KICK_AT;
      if (k > 0.12 && this.struckAt < KICK_AT) { this.jolt(MOVES.heavy, 18, 1.2, true); this.host.shake(0.35); }
      act.cue = k < 0.45 ? { name: 'l3', time: k, fade: 0.05 } : { name: 'shoot', time: this.shots && t - SHOOT_AT - 0.25 < ARROWS * NOCK + 0.1 ? (t - SHOOT_AT - 0.25) % NOCK : 0.17, fade: 0.12 };
      const u = THREE.MathUtils.clamp((k - 0.12) / 0.6, 0, 1);
      v.pos.copy(this.thrown).addScaledVector(this.dir, (THROWN - 0.9) * (1 - (1 - u) ** 1.6)).setY(1.7 * 4 * u * (1 - u));
      const upAgain = SHOOT_AT + 0.12;
      if (t < upAgain) vic.cue = { name: 'launched', time: k, fade: 0.05 };
      while (this.shots < ARROWS && t >= SHOOT_AT + 0.25 + this.shots * NOCK) this.shoot(this.shots++);
      if (t >= upAgain) vic.cue = { name: 'hit', time: t - this.struckAt < 0.3 ? 0.05 + (t - this.struckAt) * 0.6 : 0.24, fade: 0.05 };
      cam.look.copy(v.pos).setY(1.4).lerp(W.copy(a.pos).setY(1.5), 0.42);
      cam.pos.copy(a.pos).addScaledVector(this.dir, -3.1).addScaledVector(this.side, 2.5).setY(2.3);
      cam.rate = 5;
    } else {
      const k = t - SIGNAL_AT;
      if (!this.called) { this.called = true; sound.rush(0); }
      act.cue = { name: 'signal', time: Math.min(k, 1), fade: 0.12 };
      vic.cue = { name: 'hit', time: t - this.struckAt < 0.3 ? 0.05 + (t - this.struckAt) * 0.6 : 0.22, fade: 0.08 };
      while (this.bombs < BOMBS && t >= STRIKE_AT + this.bombs * ((LAST_AT - STRIKE_AT - 0.32) / (BOMBS - 1))) this.bomb(this.bombs++);
      cam.look.copy(v.pos).setY(lerp(5.2, 1.8, step(k, 0.9, 1.7))).addScaledVector(this.dir, -1.5);
      cam.pos.copy(v.pos).addScaledVector(this.side, 9.5).addScaledVector(this.dir, 1.5).setY(1.5);
      cam.rate = 4;
    }
  }

  private shoot(i: number): void {
    const arrow = new THREE.Group();
    if (this.arrowModel) arrow.add(this.arrowModel.clone());
    else arrow.add(...this.plainArrow());
    const from = this.muzzle(new THREE.Vector3());
    const to = this.v.pos.clone().addScaledVector(this.side, (Math.random() - 0.5) * 0.4).addScaledVector(this.dir, -this.v.radius * 0.6).setY((0.75 + 0.95 * ((i * 4) % 9) / 9) * this.v.def.scale);
    arrow.position.copy(from); arrow.lookAt(to);
    this.host.scene.add(arrow);
    this.arrows.push({ mesh: arrow, from, to, t: 0, dur: from.distanceTo(to) / 34, done: false });
    sound.shot(0);
  }
  /** Until assets/props/arrow.glb is there. */
  private plainArrow(): THREE.Object3D[] {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.7, 6), new THREE.MeshBasicMaterial({ color: 0xd9dee8 })), tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 6), new THREE.MeshBasicMaterial({ color: this.a.def.special.color }));
    shaft.rotation.x = tip.rotation.x = Math.PI / 2; tip.position.z = 0.4;
    return [shaft, tip];
  }
  /** His left wrist, or where it would be. */
  private muzzle(v: THREE.Vector3): THREE.Vector3 {
    const worn = this.host.muzzle(v);
    if (worn) return worn;
    let hand: THREE.Object3D | undefined;
    this.a.model.root.traverse((o) => { if (/LeftHand$/.test(o.name)) hand = o; });
    return hand ? hand.getWorldPosition(v) : v.copy(this.a.pos).addScaledVector(this.dir, 0.8).setY(1.8 * this.a.def.scale);
  }

  private bomb(i: number): void {
    const last = i === BOMBS - 1, mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.5, 4, 8), this.shellMat);
    // they walk up to the target from both sides, and the last one is on it
    const off = last ? 0 : (i % 2 ? 1 : -1) * (3.6 - i * 0.42);
    const to = this.v.pos.clone().addScaledVector(this.dir, last ? 0 : -2.2 + i * 0.5).addScaledVector(this.side, off * 0.6).setY(0.05);
    const from = this.ship.position.clone().add(W.set(i % 2 ? 1.4 : -1.4, -1.2, 0));
    mesh.position.copy(from);
    this.host.scene.add(mesh);
    this.shells.push({ mesh, from, to, t: 0, last });
    sound.dash(0);
  }

  private fly(dt: number): void {
    for (const a of this.arrows) {
      if (a.done) continue;
      a.t += dt;
      a.mesh.position.lerpVectors(a.from, a.to, Math.min(1, a.t / a.dur));
      if (a.t >= a.dur) {
        a.done = true;
        if (!this.over) this.jolt(MOVES.bolt, 9, 1.2, false);
      }
    }
    const t = this.t - SIGNAL_AT;
    if (t < 0) return;
    this.ship.visible = true;
    // in from behind him, slowing over the roof, then away over the far wall
    const u = t < 2.4 ? lerp(-46, -2.5, 1 - (1 - Math.min(1, t / 1.5)) ** 2.4) + Math.max(0, t - 1.5) * 1.5 : -1.2 + (t - 2.4) * 1.5 + Math.max(0, t - 2.4) ** 2 * 9;
    this.ship.position.copy(this.start).addScaledVector(this.dir, u).addScaledVector(this.side, -4.5).setY(7.8 + 0.12 * Math.sin(this.t * 2) + Math.max(0, t - 2.4) ** 2 * 1.2);
    this.ship.rotation.y = Math.atan2(this.dir.x, this.dir.z);
    this.ship.rotation.x = t < 1.5 ? -0.12 * (1 - t / 1.5) : 0;
  }

  private drop(dt: number): void {
    for (const a of this.arrows) if (a.done && a.t >= 0) { a.t += dt; if (a.t > 0.9 + a.dur || this.over) { this.host.scene.remove(a.mesh); a.t = -1; } }
    for (const s of this.shells) {
      if (s.t < 0) continue;
      s.t += dt / 0.32;
      s.mesh.position.lerpVectors(s.from, s.to, Math.min(1, s.t * s.t));
      s.mesh.lookAt(s.to); s.mesh.rotateX(Math.PI / 2);
      if (s.t < 1) continue;
      s.t = -1;
      this.host.scene.remove(s.mesh); s.mesh.geometry.dispose();
      this.host.blast(s.to, s.last ? 1.8 : 0.9);
      if (s.last) { this.a.act = this.v.act = null; this.over = true; this.a.stateT = 0; this.host.finish(MOVES.bomb); }
      else this.jolt(MOVES.bolt, 7, 1.1, false);
    }
  }
}
