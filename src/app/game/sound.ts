/** Every sound in the game is made here from noise and oscillators, so there are no audio files to load or license. */

const KEY = 'rooftop-clash-sound';
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
interface Noise { type?: BiquadFilterType; from: number; to?: number; q?: number; dur: number; gain: number; attack?: number; at?: number; pan?: number }
interface Tone { wave?: OscillatorType; from: number; to?: number; dur: number; gain: number; attack?: number; at?: number; pan?: number }
export type Blow = 'light' | 'heavy' | 'special';

/** How a creature roars. `notes`: [start as a share of the whole, semitones above `base`]; tuned voices jump from note to note like autotune, others slide. */
export interface Voice { base: number; dur: number; notes: readonly (readonly [number, number])[]; tuned: boolean; rough: number }
/** D minor, held long, with a quick hard-tuned run at the end. */
export const TARN_ROAR: Voice = { base: 73.42, dur: 2.7, tuned: true, rough: 0.55, notes: [[0, 0], [0.05, 7], [0.11, 12], [0.36, 10], [0.42, 12], [0.55, 15], [0.66, 12], [0.7, 10], [0.74, 12], [0.78, 10], [0.82, 7], [0.88, 5], [0.93, 0]] };
export const TARN_SHOUT: Voice = { base: 73.42, dur: 0.75, tuned: true, rough: 0.6, notes: [[0, 7], [0.12, 12], [0.55, 15], [0.75, 12], [0.88, 7]] };
export const growl = (size: number): Voice => ({ base: 66 / size, dur: 0.7, tuned: false, rough: 0.9, notes: [[0, 2], [0.25, 11], [0.6, 8], [1, -2]] });

/** Throttle from 0 to 1. Call it many times a second for as long as it should be heard. */
export interface JetSound { set(throttle: number, pan: number): void }

class Sound {
  private ctx: BaseAudioContext | null = null;
  private out!: GainNode;
  private hall!: GainNode;
  private hiss!: AudioBuffer;
  private offline = false;
  private readonly voices = new Map<Voice, AudioBuffer>();
  private on = localStorage.getItem(KEY) !== 'off';

  get enabled(): boolean { return this.on; }
  set enabled(v: boolean) {
    this.on = v;
    localStorage.setItem(KEY, v ? 'on' : 'off');
    if (this.ctx) this.out.gain.setTargetAtTime(v ? 0.8 : 0, this.ctx.currentTime, 0.02);
    this.wake();
  }

  /** Browsers only allow sound after a click or key press, so pages also call this from those. */
  wake(): boolean {
    if (this.offline) return true;
    if (!this.on) return false;
    if (!this.ctx) {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
      this.ctx = new AudioContext();
      this.wire(this.ctx);
    }
    if (this.ctx.state === 'suspended') void (this.ctx as AudioContext).resume();
    return true;
  }

  private wire(ctx: BaseAudioContext): void {
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.002; squash.release.value = 0.16;
    this.out = ctx.createGain();
    this.out.gain.value = 0.8;
    this.out.connect(squash).connect(ctx.destination);
    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const h = this.hiss.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
    // open air between stone walls: a short tail that gets darker, plus an echo
    const tail = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.8), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = tail.getChannelData(c);
      let low = 0;
      for (let i = 0; i < d.length; i++) { const t = i / d.length; low += (Math.random() * 2 - 1 - low) * (0.6 - 0.5 * t); d[i] = low * (1 - t) ** 3; }
    }
    const room = ctx.createConvolver(), echo = ctx.createDelay(1), back = ctx.createGain(), wet = ctx.createGain();
    room.buffer = tail; echo.delayTime.value = 0.321; back.gain.value = 0.32; wet.gain.value = 0.5;     // a dotted eighth at 140 beats a minute
    this.hall = ctx.createGain();
    this.hall.connect(room).connect(wet).connect(this.out);
    this.hall.connect(echo).connect(back).connect(echo);
    back.connect(wet);
  }

  private send(node: AudioNode, gain: number, attack: number, dur: number, at: number, pan: number, wet: number): number {
    const ctx = this.ctx!, t = ctx.currentTime + at, g = ctx.createGain(), p = ctx.createStereoPanner();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * 0.04), t + Math.max(dur, attack + 0.01));
    g.gain.linearRampToValueAtTime(0, t + Math.max(dur, attack + 0.01) + 0.02);
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    node.connect(g).connect(p).connect(this.out);
    if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; p.connect(w).connect(this.hall); }
    return t;
  }
  private noise(n: Noise, wet = 0): void {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = this.hiss; s.loop = true;
    f.type = n.type ?? 'bandpass'; f.Q.value = n.q ?? 1;
    s.connect(f);
    const t = this.send(f, n.gain, n.attack ?? 0.002, n.dur, n.at ?? 0, n.pan ?? 0, wet);
    f.frequency.setValueAtTime(n.from, t);
    f.frequency.exponentialRampToValueAtTime(n.to ?? n.from, t + n.dur);
    s.start(t, Math.random() * 1.5); s.stop(t + n.dur + 0.03);
  }
  private tone(n: Tone, wet = 0): void {
    const o = this.ctx!.createOscillator();
    o.type = n.wave ?? 'sine';
    const t = this.send(o, n.gain, n.attack ?? 0.002, n.dur, n.at ?? 0, n.pan ?? 0, wet);
    o.frequency.setValueAtTime(n.from, t);
    o.frequency.exponentialRampToValueAtTime(n.to ?? n.from, t + n.dur);
    o.start(t); o.stop(t + n.dur + 0.03);
  }

  // ---------------------------------------------------------------- fighting
  swing(kind: Blow, pan = 0): void {
    if (!this.wake()) return;
    const k = kind === 'light' ? 0 : kind === 'heavy' ? 1 : 1.5, v = rnd(0.9, 1.12);
    this.noise({ from: (900 - 260 * k) * v, to: (2300 - 700 * k) * v, q: 1.3, dur: 0.15 + 0.09 * k, attack: 0.05 + 0.03 * k, gain: 1.7 + 0.8 * k, pan });
  }
  hit(kind: Blow, pan = 0): void {
    if (!this.wake()) return;
    const k = kind === 'light' ? 0 : kind === 'heavy' ? 1 : 1.6, v = rnd(0.92, 1.1);
    this.noise({ type: 'highpass', from: 2400 * v, to: 900, dur: 0.035 + 0.02 * k, gain: 1.3 + 0.2 * k, pan });                  // the slap
    this.noise({ from: 750 * v, to: 220, q: 0.8, dur: 0.12 + 0.07 * k, gain: 2.4 + 0.3 * k, pan }, 0.1 * k);                       // the flesh
    this.tone({ from: (175 - 30 * k) * v, to: 46 - 8 * k, dur: 0.16 + 0.17 * k, gain: 1.1 + 0.3 * k, pan }, 0.12 * k);           // the weight
    if (k >= 1) {                                                                                                                  // something cracks
      this.noise({ from: 1700 * v, to: 500, q: 3, dur: 0.06, gain: 1.6, at: 0.018, pan });
      this.noise({ from: 2300 * v, to: 700, q: 4, dur: 0.05, gain: 1.2, at: 0.04, pan });
    }
    if (kind === 'special') { this.tone({ from: 72, to: 26, dur: 0.9, gain: 1, pan }, 0.3); this.noise({ type: 'lowpass', from: 1500, to: 90, dur: 0.8, gain: 0.7, pan }, 0.4); }
  }
  block(pan = 0): void {
    if (!this.wake()) return;
    this.noise({ from: 520, to: 260, q: 1.6, dur: 0.11, gain: 3.4, pan });
    this.tone({ wave: 'triangle', from: 240, to: 130, dur: 0.12, gain: 0.8, pan });
    this.noise({ from: 3100, to: 2500, q: 9, dur: 0.14, gain: 1.4, pan });
  }
  jump(pan = 0): void { if (this.wake()) this.noise({ from: 380, to: 1100, q: 0.9, dur: 0.2, attack: 0.05, gain: 1.5, pan }); }
  dash(pan = 0): void { if (this.wake()) this.noise({ from: 600, to: 1900, q: 0.8, dur: 0.24, attack: 0.07, gain: 1.7, pan }); }
  foot(weight: number, pan = 0): void {
    if (!this.wake()) return;
    this.noise({ type: 'lowpass', from: rnd(380, 520), to: 130, dur: 0.07, gain: 1.5 * weight, pan });
    this.noise({ from: rnd(2600, 3400), q: 3, dur: 0.02, gain: 0.5 * weight, pan });                                             // claws or soles on stone
  }
  land(weight: number, pan = 0): void {
    if (!this.wake()) return;
    this.tone({ from: 110, to: 38, dur: 0.18 + 0.1 * weight, gain: 0.5 * weight, pan });
    this.noise({ type: 'lowpass', from: 900, to: 140, dur: 0.16 + 0.08 * weight, gain: 1.1 * weight, pan });
  }
  shot(pan = 0): void {
    if (!this.wake()) return;
    this.tone({ wave: 'sawtooth', from: 900, to: 120, dur: 0.32, gain: 0.5, pan }, 0.2);
    this.noise({ from: 3200, to: 500, q: 0.8, dur: 0.3, gain: 1.2, pan }, 0.15);
  }
  /** Laser rifle, handgun, or magic. */
  fire(what: 'laser' | 'bullet' | 'spark' | 'orb' | 'storm', pan = 0): void {
    if (!this.wake()) return;
    const v = rnd(0.94, 1.07);
    if (what === 'laser') {
      this.tone({ wave: 'sawtooth', from: 2300 * v, to: 240, dur: 0.17, gain: 0.4, pan }, 0.2);
      this.tone({ wave: 'square', from: 1150 * v, to: 90, dur: 0.12, gain: 0.22, pan });
    } else if (what === 'bullet') {
      this.noise({ type: 'highpass', from: 1500, to: 700, dur: 0.05, gain: 2.6, pan }, 0.35);
      this.noise({ type: 'lowpass', from: 1900 * v, to: 160, dur: 0.2, gain: 2, pan }, 0.4);
      this.tone({ from: 190, to: 45, dur: 0.12, gain: 1, pan });
    } else {
      const k = what === 'storm' ? 0.5 : what === 'orb' ? 1 : 2;
      for (const [i, n] of [1, 1.5, 2.01].entries()) this.tone({ from: 330 * k * n * v, to: 520 * k * n, dur: 0.4 / Math.sqrt(k), attack: 0.03, gain: 0.26 / (i + 1), at: i * 0.03, pan }, 0.6);
      this.noise({ from: 700 * k, to: 2600 * k, q: 1.4, dur: 0.35, attack: 0.06, gain: 1.1 / k, pan }, 0.4);
    }
  }
  /** Gas out of a nozzle, current, a pulse of sound. */
  gadget(what: 'gas' | 'taser' | 'sonic', pan = 0): void {
    if (!this.wake()) return;
    if (what === 'gas') {
      this.noise({ type: 'highpass', from: 3600, to: 1700, dur: 0.9, attack: 0.04, gain: 0.9, pan }, 0.15);
      this.noise({ type: 'lowpass', from: 700, to: 200, dur: 0.5, attack: 0.03, gain: 1, pan });
    } else if (what === 'taser') {
      for (let i = 0; i < 9; i++) {
        this.noise({ type: 'highpass', from: rnd(2200, 5200), dur: 0.035, gain: 1.7, at: i * rnd(0.05, 0.07), pan });
        this.tone({ wave: 'square', from: rnd(90, 130), to: 70, dur: 0.05, gain: 0.3, at: i * 0.06, pan });
      }
    } else for (let i = 0; i < 5; i++) {
      this.tone({ from: 210 - i * 14, to: 62, dur: 0.24, attack: 0.012, gain: 0.8, at: i * 0.08, pan }, 0.5);
      this.tone({ wave: 'triangle', from: 1500 + i * 90, to: 900, dur: 0.2, attack: 0.02, gain: 0.13, at: i * 0.08, pan }, 0.5);
    }
  }
  bell(): void {
    if (!this.wake()) return;
    for (const [f, g] of [[392, 0.3], [788, 0.2], [1121, 0.14], [1870, 0.07]]) this.tone({ from: f, dur: 1.5, gain: g }, 0.25);
    this.noise({ from: 3000, q: 1, dur: 0.03, gain: 0.3 });
  }
  ko(): void {
    if (!this.wake()) return;
    this.tone({ from: 95, to: 24, dur: 1.7, gain: 1.2 }, 0.4);
    this.noise({ type: 'lowpass', from: 2600, to: 60, dur: 1.3, gain: 0.9 }, 0.5);
  }

  // ---------------------------------------------------------------- stone
  crack(size = 1, pan = 0): void {
    if (!this.wake()) return;
    for (let i = 0, n = Math.round(3 + 4 * size); i < n; i++) this.noise({ from: rnd(900, 3200), to: rnd(300, 700), q: rnd(1, 5), dur: rnd(0.02, 0.07), gain: rnd(0.8, 1.8) * size, at: rnd(0, 0.12 * size), pan }, 0.15);
    this.tone({ from: 100, to: 34, dur: 0.3 * size, gain: 0.6 * size, pan });
  }
  /** Masonry coming down: a boom, a long rumble, and loose stones clattering after it. */
  crash(size = 1, pan = 0): void {
    if (!this.wake()) return;
    this.crack(size, pan);
    this.tone({ from: 68, to: 22, dur: 0.9 + 0.6 * size, gain: 0.9 * size, pan }, 0.3);
    this.noise({ type: 'lowpass', from: 1300, to: 70, dur: 1 + 0.9 * size, gain: 0.9 * size, pan }, 0.35);
    for (let i = 0, n = Math.round(9 * size); i < n; i++) this.noise({ from: rnd(500, 1900), to: rnd(250, 500), q: 2.5, dur: rnd(0.03, 0.08), gain: rnd(0.4, 1.2), at: 0.25 + rnd(0, 1.2 * size), pan: pan + rnd(-0.3, 0.3) }, 0.12);
  }

  /** The lens breaking: a hard smack, cracks racing out, then splinters ringing as they drop. */
  glass(): void {
    if (!this.wake()) return;
    this.tone({ from: 130, to: 30, dur: 0.5, gain: 1.3 }, 0.2);
    this.noise({ type: 'highpass', from: 1800, to: 4200, dur: 0.38, gain: 1.8 }, 0.25);
    this.noise({ from: 2600, to: 5200, q: 2, dur: 0.16, gain: 2.2 });
    for (let i = 0; i < 12; i++) this.noise({ from: rnd(3000, 7000), q: 6, dur: rnd(0.01, 0.04), gain: rnd(0.8, 2), at: rnd(0.02, 0.5), pan: rnd(-0.7, 0.7) });
    for (let i = 0; i < 22; i++) this.tone({ from: rnd(2200, 7800), dur: rnd(0.08, 0.4), gain: rnd(0.03, 0.12), at: 0.04 + 1.1 * Math.random() ** 2, pan: rnd(-0.8, 0.8) }, 0.4);
  }

  // ---------------------------------------------------------------- wings and voices
  /** One wing beat: air driven down, the leather snapping tight, then the lighter upstroke. */
  flap(size = 1, volume = 1, pan = 0): void {
    if (!this.wake()) return;
    const v = rnd(0.94, 1.06);
    this.noise({ type: 'lowpass', from: 210 * v, to: 620 / size, q: 1.1, dur: 0.3 * size, attack: 0.1 * size, gain: 2.4 * volume, pan }, 0.2);
    this.tone({ from: (78 * v) / size, to: 36 / size, dur: 0.28 * size, attack: 0.06, gain: 1.2 * volume, pan }, 0.1);
    this.noise({ from: 1300 * v, to: 420, q: 0.9, dur: 0.07, gain: 1.8 * volume, at: 0.15 * size, pan }, 0.2);
    this.noise({ from: 420, to: 900, q: 0.7, dur: 0.24 * size, attack: 0.1, gain: 0.9 * volume, at: 0.33 * size, pan });
  }
  /** Air rushing over open wings. */
  wind(seconds: number, volume = 1, pan = 0): void {
    if (!this.wake()) return;
    this.noise({ from: 240, to: 520, q: 0.8, dur: seconds, attack: seconds * 0.4, gain: 2.8 * volume, pan }, 0.25);
    this.noise({ from: 900, to: 620, q: 2.5, dur: seconds * 0.8, attack: seconds * 0.45, gain: 1.3 * volume, at: seconds * 0.1, pan }, 0.25);
  }
  /**
   * A pair of small jet engines that run until they are asked for nothing: the rumble of the burn, the tear of the exhaust and the whine of the turbine,
   * which climbs with the throttle. Falls silent by itself when nobody calls `set` (the game is paused).
   */
  jets(): JetSound {
    let run: { set(k: number, pan: number): void; stop(): void } | null = null, quiet = 0;
    return {
      set: (k, pan) => {
        if (k < 0.03) { if (run && ++quiet > 12) { run.stop(); run = null; } else run?.set(0, pan); return; }
        quiet = 0;
        if (!this.wake()) return;
        (run ??= this.turbine()).set(k, pan);
      },
    };
  }
  private turbine(): { set(k: number, pan: number): void; stop(): void } {
    const ctx = this.ctx!, all = ctx.createGain(), side = ctx.createStereoPanner(), far = ctx.createGain(), playing: AudioScheduledSourceNode[] = [];
    all.gain.value = 0; far.gain.value = 0.18;
    all.connect(side).connect(this.out); side.connect(far).connect(this.hall);
    const burn = (type: BiquadFilterType, q: number): { f: BiquadFilterNode; g: GainNode } => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = this.hiss; s.loop = true; f.type = type; f.Q.value = q; g.gain.value = 0;
      s.connect(f).connect(g).connect(all); s.start(0, Math.random() * 1.5); playing.push(s);
      return { f, g };
    };
    const spin = (wave: OscillatorType): { o: OscillatorNode; g: GainNode } => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave; g.gain.value = 0; o.connect(g).connect(all); o.start(); playing.push(o);
      return { o, g };
    };
    const low = burn('lowpass', 0.8), roar = burn('bandpass', 0.5), tear = burn('bandpass', 0.6), whine = spin('sine'), second = spin('triangle'), growl = spin('sawtooth');
    whine.o.frequency.value = 500; second.o.frequency.value = 740; growl.o.frequency.value = 40;
    // the burn is never even: a slow, uneven flutter on the roar
    const wobble = ctx.createOscillator(), depth = ctx.createGain();
    wobble.frequency.value = 17; depth.gain.value = 0.12; wobble.connect(depth).connect(all.gain); wobble.start(); playing.push(wobble);
    return {
      set: (k, pan) => {
        const t = ctx.currentTime, to = (p: AudioParam, v: number, slow = 0.08): void => { p.setTargetAtTime(v, t, slow); };
        side.pan.setTargetAtTime(pan, t, 0.1);
        all.gain.cancelScheduledValues(t);
        to(all.gain, k > 0 ? 0.55 * Math.min(1, 0.35 + k) : 0, k > 0 ? 0.06 : 0.16);
        all.gain.setTargetAtTime(0, t + 0.3, 0.08);
        depth.gain.setTargetAtTime(k > 0 ? 0.06 + 0.05 * k : 0, t, 0.05); depth.gain.setTargetAtTime(0, t + 0.3, 0.05);
        to(low.f.frequency, 130 + 260 * k); to(low.g.gain, 2.4 * k);
        to(roar.f.frequency, 420 + 900 * k); to(roar.g.gain, 1.0 * k * k);
        to(tear.f.frequency, 2900 - 500 * k); to(tear.g.gain, 0.16 * k * k);
        to(whine.o.frequency, 620 + 2100 * k, 0.22); to(whine.g.gain, 0.05 + 0.035 * k);
        to(second.o.frequency, 930 + 3140 * k, 0.24); to(second.g.gain, 0.022);
        to(growl.o.frequency, 38 + 34 * k); to(growl.g.gain, 0.1 * k);
      },
      stop: () => { playing.forEach((s) => s.stop(ctx.currentTime + 0.3)); setTimeout(() => { all.disconnect(); side.disconnect(); far.disconnect(); }, 600); },
    };
  }
  /** The burners catch: a thump and a rush. */
  ignite(pan = 0): void {
    if (!this.wake()) return;
    this.tone({ from: 120, to: 34, dur: 0.38, gain: 1.5, attack: 0.012, pan }, 0.2);
    this.noise({ type: 'lowpass', from: 2400, to: 260, q: 0.6, dur: 0.55, attack: 0.02, gain: 1.8, pan }, 0.25);
  }
  /** Metal wings snapping out against their stops. */
  lock(pan = 0): void {
    if (!this.wake()) return;
    this.noise({ from: 900, to: 2600, q: 2, dur: 0.16, attack: 0.1, gain: 0.8, pan });
    for (const at of [0.16, 0.2]) {
      this.noise({ from: 3200, to: 1500, q: 3, dur: 0.05, gain: 2.2, at, pan }, 0.2);
      this.tone({ wave: 'square', from: 410, to: 180, dur: 0.07, gain: 0.35, at, pan }, 0.2);
      this.tone({ wave: 'triangle', from: 1870, to: 1840, dur: 0.22, gain: 0.14, at, pan }, 0.3);
    }
  }
  /** Something huge coming straight at you. */
  rush(pan = 0): void {
    if (!this.wake()) return;
    this.noise({ from: 260, to: 1500, q: 0.6, dur: 1.3, attack: 0.95, gain: 1.6, pan }, 0.2);
    this.tone({ from: 50, to: 90, dur: 1.2, attack: 0.9, gain: 0.8, pan });
  }
  roar(voice: Voice, volume = 1, pan = 0): void {
    if (!this.wake()) return;
    const ctx = this.ctx!, s = ctx.createBufferSource(), p = ctx.createStereoPanner(), g = ctx.createGain(), w = ctx.createGain();
    let b = this.voices.get(voice);
    if (!b) this.voices.set(voice, (b = sing(voice, ctx)));
    s.buffer = b; p.pan.value = pan; g.gain.value = volume * 0.5; w.gain.value = voice.tuned ? 0.55 : 0.2;
    s.connect(g).connect(p).connect(this.out);
    p.connect(w).connect(this.hall);
    s.start();
  }
  /** Builds a voice ahead of time, so the first roar does not make the picture stutter. */
  prepare(voice: Voice): void { if (this.wake() && !this.voices.has(voice)) this.voices.set(voice, sing(voice, this.ctx!)); }

  /** Plays `script` into a buffer instead of the speakers, for checking levels. */
  static async record(seconds: number, script: (s: Sound) => void): Promise<AudioBuffer> {
    const off = new OfflineAudioContext(2, seconds * 44100, 44100), s = new Sound();
    s.offline = true;
    s.ctx = off;
    s.wire(off);
    script(s);
    return off.startRendering();
  }
  readonly record = Sound.record;
}

/** Builds a roar: a harsh throat pulse on each note, stacked in octaves and a fifth, shaped by an opening and closing mouth, then driven hard. */
function sing(v: Voice, ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(v.dur * sr), buf = ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
  const layers = v.tuned ? [[1, 1], [1.004, 0.7], [2, 0.5], [1.4983, 0.32], [0.5, 0.6]] : [[1, 1], [1.013, 0.8], [0.5, 0.8], [0.987, 0.5]];
  const phase = layers.map(() => Math.random()), mouth = [[0, 0], [0, 0], [0, 0], [0, 0]];
  let semi = v.notes[0][1], rasp = 0, wobble = 0, k = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    while (k + 1 < v.notes.length && v.notes[k + 1][0] <= t) k++;
    const [t0, a] = v.notes[k], [t1, b] = v.notes[Math.min(k + 1, v.notes.length - 1)];
    const goal = v.tuned || t1 <= t0 ? a : a + ((b - a) * (t - t0)) / (t1 - t0);
    semi += (goal - semi) * (1 - Math.exp(-1 / (sr * (v.tuned ? 0.004 : 0.03))));                      // tuned: straight onto the note
    const breath = Math.random() * 2 - 1;
    rasp += (breath - rasp) * 0.006;
    wobble += (28 + 260 * rasp) / sr;
    const f = v.base * 2 ** (semi / 12) * (v.tuned ? 1 : 1 + rasp * 0.35);
    let s = 0;
    for (let l = 0; l < layers.length; l++) {
      const p = (phase[l] = (phase[l] + (f * layers[l][0]) / sr) % 1);
      s += layers[l][1] * (p < 0.35 ? Math.sin((p / 0.35) * Math.PI) * 1.7 - 0.6 : -0.6 + 0.5 * p);
    }
    s *= 1 - v.rough * (0.5 + 0.5 * Math.sin(wobble * 2 * Math.PI)) * (0.55 + 0.45 * Math.sin(t * 9));       // the growl: the throat rattles
    s += breath * (0.35 + 0.35 * v.rough);
    const open = Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.6);
    let y = 0;
    for (let m = 0; m < 4; m++) {
      const freq = m === 0 ? 260 + 430 * open : m === 1 ? 780 + 420 * open : m === 2 ? 2250 + 250 * open : 3300, r = MOUTH[m][0], z = mouth[m];
      const x = s * (1 - r) * MOUTH[m][1] * 2.2 + 2 * r * Math.cos((2 * Math.PI * freq) / sr) * z[0] - r * r * z[1];
      z[1] = z[0]; z[0] = x; y += x;
    }
    out[i] = Math.tanh(y * 1.6 + s * 0.12) * Math.min(1, t / 0.035) * Math.min(1, (1 - t) / 0.16);
  }
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < n; i++) out[i] *= 0.9 / (peak || 1);
  return buf;
}
/** Resonances of the mouth: how sharp, how loud. */
const MOUTH = [[90, 1], [130, 0.75], [230, 0.4], [380, 0.2]].map(([width, gain]) => [Math.exp((-Math.PI * width) / 48000), gain]);

export const sound = new Sound();
