import type { AppendageMood } from './appendages';
import type { BodyClips, ClipCue } from './body-clips';

/** What a fighter does while nothing happens: the stance with restless wings, then an `emote`, then a `bored` wait, for the clips it has. */
const SHOWS = [
  { clip: 'emote', at: 4, windup: 0.62, wings: 'hype', before: 'rest', after: 'rest', close: 0.45 },
  { clip: 'bored', at: 11, windup: 0.45, wings: 'cloak', before: 'flare', after: 'flare', close: 0.9 },
] as const satisfies readonly { clip: string; at: number; windup: number; wings: AppendageMood; before: AppendageMood; after: AppendageMood; close: number }[];
const ROUND = 26;

/** Clips performed for the audience, so the fighter turns to the camera. */
export const TO_CAMERA = new Set(['emote', 'bored', 'victory']);

export function idleShow(clips: BodyClips | null, t: number): { cue: ClipCue; mood: AppendageMood } {
  const known = clips ? SHOWS.filter((s) => clips.has(s.clip)) : [];
  // the upright styles drop their guard almost at once and stand at ease: nothing here worries them
  const calm = !!clips?.has('stance') && !clips.has('bored'), guard = clips?.atEase ? 0 : calm ? 0.7 : 4;
  if (!known.length) return { cue: { name: calm && t >= 0 && t < guard ? 'stance' : 'idle', fade: 0.36 }, mood: 'rest' };
  const now = t < 0 ? 0 : t % ROUND;
  for (const s of known) {
    const at = now - s.at, length = clips!.duration(s.clip);
    if (at < 0 || at >= length) continue;
    return { cue: { name: s.clip, time: at, fade: 0.3 }, mood: at < s.windup ? s.before : at > length - s.close ? s.after : s.wings };
  }
  // hands up in the fighting stance until the first show; after that nobody is attacking and he lurks
  const ready = clips!.has('stance') && now < guard && t < ROUND;
  return { cue: { name: ready ? 'stance' : 'idle', fade: calm ? 0.4 : 0.36 }, mood: 'restless' };
}
