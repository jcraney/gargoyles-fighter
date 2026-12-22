import * as THREE from 'three';
import { ArmAim, type Aim } from './arm-aim';
import { Inertia, Recoil } from './inertia';
import { stockMoves } from './stock-moves';

/** How a clip should play this frame. Without `time` it loops by itself at `rate`; with `time` gameplay sets the exact moment. */
export interface ClipCue { name: string; time?: number; rate?: number; /** Seconds until nothing is left of the pose before (inertia.ts). */ fade?: number; /** Points the right arm while standing in the stock pose. */ aim?: Aim }

/**
 * Plays a rigged model's body clips. Gameplay picks one cue per frame; inertia.ts carries the body over from the one before.
 * Strikes are driven by the move's own clock, so the fist arrives when the hitbox goes live and hitstop freezes both.
 * Wing and tail tracks are dropped: Appendages moves those bones and must be updated after this.
 */
export class BodyClips {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private current = '';
  private moment = 0;
  private readonly inertia: Inertia;
  private readonly recoil: Recoil;

  private aim: ArmAim | null = null;
  private readonly paces = new Map<string, number>();
  /** A second body that does the same: the one without the helmet. Only kept moving while it shows. */
  twin: BodyClips | null = null;

  /**
   * Returns null for models without anything to stand in. `atEase` builds the idle stance, walk, run and side step from the studio's
   * stock pose (stock-moves.ts) in place of the ones the model came with; so does a model that has a skeleton but no moves yet, which would otherwise stand in the pose it was generated in.
   */
  static find(model: THREE.Object3D, clips: THREE.AnimationClip[], atEase = false): BodyClips | null {
    const stock = clips.find((c) => c.name === 'stock');
    if (stock && (atEase || !clips.some((c) => c.name === 'idle'))) {
      const still = stock.clone(); still.name = 'idle';
      const made = stockMoves(model, stock), mine = made?.clips ?? [still], size = model.getWorldScale(new THREE.Vector3()).y;
      const own = new BodyClips(model, [...clips.filter((c) => !mine.some((m) => m.name === c.name)), ...mine]);
      made?.pace.forEach((v, name) => own.paces.set(name, v * size));
      own.aim = ArmAim.find(model);
      return own;
    }
    return clips.some((c) => c.name === 'idle') ? new BodyClips(model, clips) : null;
  }
  /** Stands in the stock pose, from which `aim` works. */
  get atEase(): boolean { return !!this.aim; }

  private constructor(private readonly model: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(model);
    this.inertia = new Inertia(model); this.recoil = new Recoil(model);
    for (const src of clips) {
      const clip = src.clone();
      clip.tracks = clip.tracks.filter((t) => !/^(Wing|Tail|Membrane)_/.test(t.name));
      const action = this.mixer.clipAction(clip);
      action.setEffectiveWeight(0).play();
      this.actions.set(clip.name, action);
    }
    this.update(0, { name: 'idle', fade: 0 });
  }

  has(name: string): boolean { return this.actions.has(name); }
  /** How fast a clip should play for the feet to keep up with the ground, or null when it is not known. */
  rateFor(name: string, speed: number): number | null { const p = this.paces.get(name); return p ? speed / p : null; }
  /** Where a clip is now, in seconds. */
  time(name: string): number { return this.actions.get(name)?.time ?? 0; }
  /** The clip that plays now. */
  get playing(): string { return this.current; }
  duration(name: string): number { return this.actions.get(name)?.getClip().duration ?? 0; }

  /** Hold one moment of a clip, do something with the body standing like that, then go back to the stance. */
  during(name: string, time: number, work: () => void): void {
    this.update(0, { name, time, fade: 0 });
    work();
    this.update(0, { name: 'idle', fade: 0 });
  }

  /** A blow has landed: see Recoil. */
  jolt(x: number, y: number, z: number): void { this.recoil.push(x, y, z); this.twin?.jolt(x, y, z); }

  update(dt: number, cue: ClipCue): void {
    if (this.twin?.model.visible) this.twin.update(dt, cue);
    this.aim?.undo();
    this.inertia.restore();
    const name = this.actions.has(cue.name) ? cue.name : 'idle', cur = this.actions.get(name)!, length = cur.getClip().duration;
    let change: number | null = null;
    if (name !== this.current) {
      const old = this.actions.get(this.current);
      // from a walk into a run on the same foot
      if (old && this.paces.has(name) && this.paces.has(this.current)) cur.time = old.time;
      else if (cue.time === undefined) cur.time = 0;
      old?.setEffectiveWeight(0);
      cur.setEffectiveWeight(1);
      this.current = name;
      change = cue.fade ?? 0.18;
    } else if (cue.time !== undefined && cue.time < this.moment - 0.04) change = cue.fade ?? 0.1;      // the same move again
    cur.paused = cue.time !== undefined;
    cur.timeScale = cue.rate ?? 1;
    if (cue.time !== undefined) cur.time = THREE.MathUtils.clamp(cue.time, 0, length);
    this.moment = cue.time ?? 0;
    this.mixer.update(dt);
    this.inertia.apply(dt, change);
    this.recoil.apply(dt);
    this.aim?.apply(dt, cue.aim);
  }
}
