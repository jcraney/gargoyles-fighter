/** One frame of intent for a fighter. `mx`/`sideP` are screen-relative. */
export interface InputFrame {
  /** -1 = screen left, +1 = screen right. */
  mx: number;
  /** Sidestep press this frame: -1 = into the screen, +1 = toward the camera. */
  sideP: number;
  /** Held: -1 = into the screen / up, +1 = toward the camera / down. */
  my: number;
  jump: boolean;
  jumpP: boolean;
  light: boolean;
  heavy: boolean;
  block: boolean;
  dash: boolean;
  /** Dash key still down: keep running. */
  dashH: boolean;
  /** Down on all fours. */
  prowl: boolean;
  /** Up the nearest tower (held), or call the companion (pressed). */
  climb: boolean;
  climbP: boolean;
  special: boolean;
  /** Gun or magic. */
  shoot: boolean;
  taunt: boolean;
}

export const neutralInput = (): InputFrame => ({ mx: 0, sideP: 0, my: 0, jump: false, jumpP: false, light: false, heavy: false, block: false, dash: false, dashH: false, prowl: false, climb: false, climbP: false, special: false, shoot: false, taunt: false });

export interface KeyMap {
  left: string[]; right: string[]; in: string[]; out: string[];
  jump: string[]; light: string[]; heavy: string[]; block: string[]; dash: string[]; special: string[]; prowl: string[]; climb: string[]; shoot: string[]; taunt: string[];
}

export const P1_KEYS: KeyMap = {
  left: ['KeyA'], right: ['KeyD'], in: ['KeyW'], out: ['KeyS'],
  jump: ['Space'], light: ['KeyF'], heavy: ['KeyG'], block: ['KeyH'], dash: ['ShiftLeft'], special: ['KeyT'], prowl: ['KeyC'], climb: ['KeyE'], shoot: ['KeyR'], taunt: ['KeyV'],
};

export const P2_KEYS: KeyMap = {
  left: ['ArrowLeft'], right: ['ArrowRight'], in: ['ArrowUp'], out: ['ArrowDown'],
  jump: ['Numpad0', 'ShiftRight'], light: ['Numpad1', 'KeyJ'], heavy: ['Numpad2', 'KeyK'], block: ['Numpad3', 'KeyL'],
  dash: ['Numpad4', 'KeyU'], special: ['Numpad5', 'KeyI'], prowl: ['Numpad7', 'KeyO'], climb: ['Numpad6', 'KeyP'], shoot: ['Numpad8', 'KeyY'], taunt: ['Numpad9', 'KeyM'],
};

export class Keyboard {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private readonly game = new Set<string>([...Object.values(P1_KEYS), ...Object.values(P2_KEYS)].flat());

  private onDown = (e: KeyboardEvent) => {
    if (this.game.has(e.code)) e.preventDefault();
    if (!e.repeat) this.pressed.add(e.code);
    this.down.add(e.code);
  };
  private onUp = (e: KeyboardEvent) => this.down.delete(e.code);
  private onBlur = () => this.down.clear();

  constructor() {
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }

  /** Lets tests and agents drive a fighter without a physical keyboard. */
  inject(code: string, isDown: boolean): void {
    if (isDown) { if (!this.down.has(code)) this.pressed.add(code); this.down.add(code); } else this.down.delete(code);
  }

  read(map: KeyMap): InputFrame {
    const held = (k: string[]) => k.some((c) => this.down.has(c));
    const hit = (k: string[]) => k.some((c) => this.pressed.has(c));
    return {
      mx: (held(map.right) ? 1 : 0) - (held(map.left) ? 1 : 0),
      sideP: (hit(map.out) ? 1 : 0) - (hit(map.in) ? 1 : 0),
      my: (held(map.out) ? 1 : 0) - (held(map.in) ? 1 : 0),
      jump: held(map.jump), jumpP: hit(map.jump),
      light: hit(map.light), heavy: hit(map.heavy), block: held(map.block), dash: hit(map.dash), special: hit(map.special),
      dashH: held(map.dash), prowl: held(map.prowl), climb: held(map.climb), climbP: hit(map.climb), shoot: hit(map.shoot), taunt: hit(map.taunt),
    };
  }

  endFrame(): void { this.pressed.clear(); }
}
