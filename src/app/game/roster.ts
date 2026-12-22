/**
 * Roster + relative scale hierarchy. Goliath = 1.00 is the height benchmark.
 * `scale` is applied on each fighter's SCALE_REF wrapper node, never baked into the mesh.
 */
export type Faction = 'Manhattan Clan' | 'The Pack' | 'Rogues' | 'Avalon' | 'Newcomers';

/** A gun or magic that everyone of this kind can fire at any time (key R). Not a special: it costs nothing, does little, and needs a moment between two bursts. */
export interface RangedDef {
  look: 'laser' | 'bullet' | 'spark' | 'orb' | 'storm';
  color: string;
  /** How it is held: picks the clip and the stand-in gun. */
  style: 'rifle' | 'pistol' | 'arm' | 'cast';
  shots: number; dmg: number; speed: number;
  /** Bends after the opponent, radians per second. */
  homing?: number;
  /** Seconds the opponent stays stunned. */
  stun?: number;
}

/** Built into the armour or the hands. Used with the block key held down, plus one more: see `gadgets`. */
export type GadgetId = 'wrist' | 'gas' | 'taser' | 'sonic';
export type GadgetKey = 'light' | 'heavy' | 'shoot';
export const GADGET_NAMES: Record<GadgetId, string> = { wrist: 'wrist laser', gas: 'gas fist', taser: 'taser palm', sonic: 'sound wave' };

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  faction: Faction;
  /** Height relative to Goliath (1.00). */
  scale: number;
  colors: { skin: string; accent: string; wing?: string; hair?: string };
  /** Placeholder silhouette + collision width. */
  build: { width: number; belly?: number };
  wings: 'bat' | 'glide' | 'none';
  /** Breaks up the arena during the victory clip (wreckage.ts has the timing). */
  wrecksStage?: boolean;
  stats: { hp: number; power: number; speed: number; hover: number };
  /** `barrage` and `toss`: long scripted attacks (barrage.ts, tower-toss.ts) that cost `cost` energy instead of half a bar. */
  special: { name: string; kind: 'rush' | 'projectile' | 'barrage' | 'toss'; color: string; cost?: number };
  ranged?: RangedDef;
  /** Block + this key. */
  gadgets?: Partial<Record<GadgetKey, GadgetId>>;
  /** Something that helps in the fight when called. */
  companion?: 'falcon';
  /** Shows a badge and a drawn gun for the taunt. */
  badge?: boolean;
  /** Stands, walks and runs out of the studio's stock pose instead of a guard. Left out: everybody without wings of their own does (see `atEase`). */
  atEase?: boolean;
  /** Metal wings: stiff panels that never bend or billow. */
  hardWings?: boolean;
  /** Real jets on the back: vertical take-off, hovering and powered flight. Where the nozzles are: to the side and up, for a head top at REF_HEIGHT. */
  jets?: readonly [number, number];
  /** Wears assets/props/launcher.glb on the left forearm. */
  launcher?: boolean;
  /**
   * How a Tripo3D .glb is normalised before SCALE_REF is applied.
   * headRatio: fraction of the model's bounding-box height that is the top of the head
   * (raised wings poke above the head, so the bbox is taller than the character).
   * yawDeg: rotation needed so the model faces the project forward axis (+Z).
   */
  fit: { headRatio: number; yawDeg: number };
  /** Gargoyles only: where the eyes are (x, height, forward; fractions of the model's full height), for the glow during specials. */
  eyes?: { at: [number, number, number][]; size: number; color: string };
  /** Optional alternate mesh (assets/models/<altModel>.glb) shown when badly damaged. */
  altModel?: string;
}

/** World height (units) of a scale-1.00 character, feet at y = 0. */
export const REF_HEIGHT = 2.4;
/** Project-wide forward axis for every character model. */
export const MODEL_FORWARD = '+Z';

/** Off the back of the forearm, out of the armour: fewer shots than a rifle, but each one hits harder. */
export const WRIST_LASER: RangedDef = { look: 'laser', color: '#ff2a3c', style: 'arm', shots: 1, dmg: 42, speed: 34 };
const human = '#dca37c';
const rifle = (color: string): RangedDef => ({ look: 'laser', color, style: 'rifle', shots: 3, dmg: 15, speed: 32 });
/** Magic is green for everyone who has it, as in the show. */
const MAGIC = '#5cff8a';

export const ROSTER: CharacterDef[] = [
  { id: 'goliath', name: 'Goliath', title: 'Manhattan Clan Leader', faction: 'Manhattan Clan', scale: 1.0,
    colors: { skin: '#8f8fc0', accent: '#2a2a35', wing: '#6d6fa3', hair: '#17171f' }, build: { width: 1.25 }, wings: 'bat',
    stats: { hp: 1100, power: 1.2, speed: 0.92, hover: 1.1 }, special: { name: 'Stone Breaker', kind: 'rush', color: '#b9a8ff' },
    fit: { headRatio: 0.92, yawDeg: 0 },
    eyes: { at: [[-0.0207, 0.8573, 0.2172], [0.019, 0.8573, 0.2187]], size: 0.0133, color: '#dfe9ff' } },
  { id: 'hudson', name: 'Hudson', title: 'Elder Warrior', faction: 'Manhattan Clan', scale: 0.92,
    colors: { skin: '#b08a5e', accent: '#6b4a2e', wing: '#c9a27a', hair: '#e8e6e0' }, build: { width: 1.2, belly: 0.5 }, wings: 'bat',
    stats: { hp: 1000, power: 1.05, speed: 0.88, hover: 0.9 }, special: { name: 'Blade of the Elder', kind: 'rush', color: '#ffd27a' },
    fit: { headRatio: 0.95, yawDeg: 0 },
    eyes: { at: [[0.019, 0.8577, 0.2127]], size: 0.0150, color: '#dfe9ff' } },
  { id: 'angela', name: 'Angela', title: 'Daughter of Avalon', faction: 'Manhattan Clan', scale: 0.88,
    colors: { skin: '#b9a8dc', accent: '#2f6b57', wing: '#7a4a96', hair: '#1d1d28' }, build: { width: 0.92 }, wings: 'bat',
    stats: { hp: 920, power: 0.95, speed: 1.06, hover: 1.3 }, special: { name: 'Avalon Dive', kind: 'rush', color: '#c9a8ff' },
    fit: { headRatio: 0.93, yawDeg: 0 },
    eyes: { at: [[-0.0207, 0.8367, 0.2025], [0.02, 0.8367, 0.2027]], size: 0.0153, color: '#ff3a2a' } },
  { id: 'brooklyn', name: 'Brooklyn', title: 'Second in Command', faction: 'Manhattan Clan', scale: 0.87,
    colors: { skin: '#c9433a', accent: '#2c3e73', wing: '#a8322c', hair: '#f1f1f1' }, build: { width: 0.98 }, wings: 'bat',
    stats: { hp: 930, power: 0.98, speed: 1.1, hover: 1.2 }, special: { name: 'Glide Strike', kind: 'rush', color: '#ff7a5c' },
    fit: { headRatio: 0.93, yawDeg: 0 },
    eyes: { at: [[-0.025, 0.851, 0.214], [0.021, 0.8507, 0.2185]], size: 0.0127, color: '#dfe9ff' } },
  { id: 'broadway', name: 'Broadway', title: 'Heavyweight', faction: 'Manhattan Clan', scale: 0.86,
    colors: { skin: '#8fc9c9', accent: '#2c3e73', wing: '#3f8a80' }, build: { width: 1.5, belly: 1 }, wings: 'bat',
    stats: { hp: 1080, power: 1.15, speed: 0.85, hover: 0.8 }, special: { name: 'Belly Bash', kind: 'rush', color: '#8ff0e0' },
    fit: { headRatio: 0.92, yawDeg: 0 },
    eyes: { at: [[-0.0227, 0.854, 0.198], [0.022, 0.854, 0.1986]], size: 0.0167, color: '#dfe9ff' } },
  { id: 'lexington', name: 'Lexington', title: 'Tech Scout', faction: 'Manhattan Clan', scale: 0.72,
    colors: { skin: '#a8a04a', accent: '#3d3f8a', wing: '#cdbb7a' }, build: { width: 0.85 }, wings: 'glide',
    stats: { hp: 800, power: 0.8, speed: 1.25, hover: 1.8 }, special: { name: 'Whirlwind Glide', kind: 'rush', color: '#e6dc6a' },
    fit: { headRatio: 1, yawDeg: 0 },
    eyes: { at: [[-0.0333, 0.9133, 0.2384], [0.03, 0.9133, 0.2368]], size: 0.0333, color: '#dfe9ff' } },

  { id: 'thailog', name: 'Thailog', title: 'Clone Leader', faction: 'Rogues', scale: 0.98,
    colors: { skin: '#5d4a8a', accent: '#b02a2a', wing: '#9c86c9', hair: '#f1f1f1' }, build: { width: 1.24 }, wings: 'bat',
    stats: { hp: 1080, power: 1.18, speed: 0.93, hover: 1.1 }, special: { name: "Clone's Wrath", kind: 'rush', color: '#ff5c7a' }, ranged: rifle('#ff3b30'),
    fit: { headRatio: 0.95, yawDeg: 0 },
    eyes: { at: [[-0.0197, 0.8587, 0.2222], [0.0187, 0.8587, 0.2225]], size: 0.0140, color: '#ff2a1c' } },
  { id: 'demona', name: 'Demona', title: 'Immortal Sorceress', faction: 'Rogues', scale: 0.9,
    colors: { skin: '#7fa3d6', accent: '#3a2f4a', wing: '#7a5aa6', hair: '#c22a1c' }, build: { width: 0.92 }, wings: 'bat',
    stats: { hp: 950, power: 1.0, speed: 1.08, hover: 1.3 }, special: { name: 'Laser Volley', kind: 'projectile', color: '#ff4b4b' }, ranged: rifle('#ff4fa0'),
    fit: { headRatio: 0.97, yawDeg: 0 },
    eyes: { at: [[-0.0207, 0.838, 0.2079], [0.0193, 0.838, 0.208]], size: 0.0187, color: '#ff2a1c' } },

  { id: 'wolf', name: 'Wolf', title: 'Pack Bruiser', faction: 'The Pack', scale: 0.96,
    colors: { skin: human, accent: '#d9a530', hair: '#4a3a2c' }, build: { width: 1.3 }, wings: 'none',
    stats: { hp: 1100, power: 1.2, speed: 0.9, hover: 0.35 }, special: { name: 'Feral Charge', kind: 'rush', color: '#ffb347' },
    fit: { headRatio: 1, yawDeg: 0 } },
  { id: 'coyote', name: 'Coyote 1.0', title: 'Xanatos Android', faction: 'The Pack', scale: 0.92,
    colors: { skin: '#d9a52b', accent: '#26262b' }, build: { width: 1.12 }, wings: 'none',
    stats: { hp: 1050, power: 1.1, speed: 0.95, hover: 0.6 }, special: { name: 'Tower Toss', kind: 'toss', color: '#ff3b30', cost: 100 },
    ranged: WRIST_LASER, gadgets: { light: 'gas', heavy: 'taser', shoot: 'sonic' },
    fit: { headRatio: 1, yawDeg: 0 }, altModel: 'coyote_reveal' },
  { id: 'dingo', name: 'Dingo', title: 'Pack Mercenary', faction: 'The Pack', scale: 0.88,
    colors: { skin: human, accent: '#1f5a4a', hair: '#b0854a' }, build: { width: 1.08 }, wings: 'none',
    stats: { hp: 950, power: 1.0, speed: 1.0, hover: 0.35 }, special: { name: 'Outback Blaster', kind: 'projectile', color: '#6cf06c' },
    fit: { headRatio: 1, yawDeg: 0 } },
  { id: 'jackal', name: 'Jackal', title: 'Pack Mercenary', faction: 'The Pack', scale: 0.85,
    colors: { skin: human, accent: '#5b8fc4', hair: '#3a2a22' }, build: { width: 0.95 }, wings: 'none',
    stats: { hp: 880, power: 0.92, speed: 1.12, hover: 0.35 }, special: { name: 'Claw Launcher', kind: 'projectile', color: '#ffd23f' },
    fit: { headRatio: 1, yawDeg: 0 } },
  { id: 'hyena', name: 'Hyena', title: 'Pack Mercenary', faction: 'The Pack', scale: 0.83,
    colors: { skin: human, accent: '#e3b84a', hair: '#3a2a22' }, build: { width: 0.9 }, wings: 'none',
    stats: { hp: 860, power: 0.9, speed: 1.15, hover: 0.35 }, special: { name: 'Razor Gauntlet', kind: 'projectile', color: '#ffe38a' },
    fit: { headRatio: 1, yawDeg: 0 } },

  // Added later: scales below are provisional defaults (not from the original hierarchy), tune freely.
  // Placeholders for these use a neutral grey figure until a .glb is supplied.
  { id: 'elisa', name: 'Elisa Maza', title: 'NYPD Detective', faction: 'Manhattan Clan', scale: 0.84,
    colors: { skin: '#9aa0b4', accent: '#3c4258' }, build: { width: 0.88 }, wings: 'none',
    stats: { hp: 860, power: 0.9, speed: 1.12, hover: 0.35 }, special: { name: 'Takedown', kind: 'rush', color: '#ff8a7a' },
    ranged: { look: 'bullet', color: '#ffc66b', style: 'pistol', shots: 2, dmg: 20, speed: 42 }, badge: true,
    fit: { headRatio: 1, yawDeg: 0 } },
  { id: 'xanatos', name: 'Xanatos', title: 'Exo-Suit', faction: 'Rogues', scale: 0.97,
    colors: { skin: '#9aa0b4', accent: '#3c4258', wing: '#7c8296' }, build: { width: 1.2 }, wings: 'bat',
    stats: { hp: 1060, power: 1.12, speed: 0.98, hover: 1.4 }, special: { name: 'Exo Cannon', kind: 'projectile', color: '#ff4b4b' }, ranged: rifle('#ff6a2a'), gadgets: { shoot: 'wrist' },
    fit: { headRatio: 0.92, yawDeg: 0 }, altModel: 'xanatos_helmet_off', atEase: true, hardWings: true, jets: [0.14, 1.72] },
  { id: 'hunter', name: 'The Hunter', title: 'Canmore Clan', faction: 'Rogues', scale: 0.9,
    colors: { skin: '#9aa0b4', accent: '#3c4258' }, build: { width: 1.05 }, wings: 'none',
    stats: { hp: 940, power: 1.0, speed: 1.05, hover: 0.35 }, special: { name: 'Canmore Airstrike', kind: 'barrage', color: '#ff7a5c', cost: 100 }, companion: 'falcon', launcher: true,
    fit: { headRatio: 1, yawDeg: 0 } },
  { id: 'fox', name: 'Fox', title: 'Tactical Armor', faction: 'The Pack', scale: 0.86,
    colors: { skin: '#9aa0b4', accent: '#3c4258' }, build: { width: 0.9 }, wings: 'none',
    stats: { hp: 900, power: 0.95, speed: 1.14, hover: 0.35 }, special: { name: 'Tactical Strike', kind: 'rush', color: '#ffb347' },
    ranged: { look: 'orb', color: MAGIC, style: 'cast', shots: 1, dmg: 46, speed: 17 },
    fit: { headRatio: 1, yawDeg: 0 } },
  { id: 'oberon', name: 'Oberon', title: 'Lord of Avalon', faction: 'Avalon', scale: 0.95,
    colors: { skin: '#9aa0b4', accent: '#3c4258' }, build: { width: 1.12 }, wings: 'none',
    stats: { hp: 1060, power: 1.15, speed: 0.96, hover: 1.6 }, special: { name: "Avalon's Wrath", kind: 'projectile', color: '#8fb4ff' },
    ranged: { look: 'storm', color: MAGIC, style: 'cast', shots: 1, dmg: 64, speed: 10, homing: 0.35 },
    fit: { headRatio: 1, yawDeg: 0 } },
  { id: 'puck', name: 'Puck', title: 'Avalon Trickster', faction: 'Avalon', scale: 0.8,
    colors: { skin: '#9aa0b4', accent: '#3c4258' }, build: { width: 0.85 }, wings: 'none',
    stats: { hp: 820, power: 0.85, speed: 1.22, hover: 2.0 }, special: { name: 'Trickster Bolt', kind: 'projectile', color: '#c59cff' },
    ranged: { look: 'spark', color: MAGIC, style: 'cast', shots: 3, dmg: 13, speed: 12, homing: 7, stun: 0.6 },
    fit: { headRatio: 1, yawDeg: 0 } },

  // Original character (not from the show). Rigged and animated: scripts/cut_tarn.py, rig_tarn.py, add_extra_bones.py.
  { id: 'tarn', name: 'Tarn', title: 'Rooftop Nak Muay', faction: 'Newcomers', scale: 1.12,
    colors: { skin: '#917d9e', accent: '#4a7aa0', wing: '#8a7696', hair: '#17171f' }, build: { width: 0.96 }, wings: 'bat', wrecksStage: true,
    stats: { hp: 920, power: 0.98, speed: 1.12, hover: 1.3 }, special: { name: 'Flying Knee', kind: 'rush', color: '#ffb03a' },
    fit: { headRatio: 0.923, yawDeg: 0 },
    eyes: { at: [[-0.0259, 0.8598, 0.0579], [0.0244, 0.8594, 0.0595]], size: 0.0153, color: '#ff2a1c' } },
];

export const FACTIONS: Faction[] = ['Manhattan Clan', 'Rogues', 'The Pack', 'Avalon', 'Newcomers'];

export function getCharacter(id: string): CharacterDef {
  return ROSTER.find((c) => c.id === id) ?? ROSTER[0];
}
/** By model name, so that it also fits a second version of the same suit. */
export const atEase = (c: CharacterDef): boolean => c.atEase ?? c.wings === 'none';
export const hasHardWings = (model: string): boolean => ROSTER.some((c) => c.hardWings && model.startsWith(c.id));
