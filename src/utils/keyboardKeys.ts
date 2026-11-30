/**
 * The keyboard's keys: where each one is drawn, which one is under a point,
 * what it is called, and which one a computer key or a MIDI note plays.
 * Shared by the part on the canvas, the cover and the players.
 */
import { HIGHEST_OCTAVE, KEYBOARD_KEYS, LOWEST_OCTAVE, octaveOf } from '@/simulation/models/KeyboardModel';

export { HIGHEST_OCTAVE, KEYBOARD_KEYS, LOWEST_OCTAVE, octaveOf };

const BLACK_STEPS = [1, 3, 6, 8, 10];
/** White keys in each octave, before each step of it. */
const WHITES_BEFORE = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
/** White keys on the whole keyboard: C to C over two octaves. */
export const WHITE_KEYS = 15;
/** How wide and how long a black key is, as a part of a white key's width and length. */
const BLACK_WIDTH = 0.6;
const BLACK_LENGTH = 0.62;

export const isBlack = (key: number) => BLACK_STEPS.includes(((key % 12) + 12) % 12);

export interface KeyRect { key: number; black: boolean; x: number; y: number; width: number; height: number }

/** The keys of a keyboard `width` × `height`, from its top left: the white ones first, so the black ones are drawn over them. */
export function keyRects(width: number, height: number): KeyRect[] {
  const white = width / WHITE_KEYS;
  const rects: KeyRect[] = [];
  for (let key = 0; key < KEYBOARD_KEYS; key++) {
    const index = Math.floor(key / 12) * 7 + WHITES_BEFORE[key % 12];
    if (isBlack(key)) {
      const w = white * BLACK_WIDTH;
      rects.push({ key, black: true, x: index * white - w / 2, y: 0, width: w, height: height * BLACK_LENGTH });
    } else {
      rects.push({ key, black: false, x: index * white, y: 0, width: white, height });
    }
  }
  return [...rects.filter((r) => !r.black), ...rects.filter((r) => r.black)];
}

/** The key under (x, y), measured from the keyboard's top left; null off the keys. */
export function keyAt(x: number, y: number, width: number, height: number): number | null {
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const rects = keyRects(width, height);
  // Black keys are on top
  for (let i = rects.length - 1; i >= 0; i--) {
    const r = rects[i];
    if (x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height) return r.key;
  }
  return null;
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** The bottom key is C3. */
const BOTTOM_OCTAVE = 3;

/** "C3" for the bottom key, "C5" for the top one; with the octave switch moved `octave` octaves, as many octaves higher or lower. */
export function noteName(key: number, octave = 0): string {
  return `${NAMES[key % 12]}${BOTTOM_OCTAVE + octave + Math.floor(key / 12)}`;
}

/** What the keys reach with the octave switch at `octave`: "C3 to C5" where it starts. */
export const keysReach = (octave: number) => `${noteName(0, octave)} to ${noteName(KEYBOARD_KEYS - 1, octave)}`;

/**
 * The computer's keys, played like a piano's: the middle row is the white
 * keys and the row above it the black ones, from C. By where the key is, not
 * what is printed on it, so it is the same on any layout.
 */
export const COMPUTER_KEYS: Readonly<Record<string, number>> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11,
  KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17,
};
/** Z plays from the bottom octave, X from the top one. */
export const OCTAVE_DOWN = 'KeyZ';
export const OCTAVE_UP = 'KeyX';

/** The key a computer key plays with the keyboard shifted up `octave` octaves (0 or 1); null for one that plays nothing. */
export function computerKey(code: string, octave: number): number | null {
  const step = COMPUTER_KEYS[code];
  if (step === undefined) return null;
  const key = step + 12 * octave;
  return key < KEYBOARD_KEYS ? key : null;
}

/** MIDI's number for the bottom key, C3. */
export const MIDI_BOTTOM = 48;

/** The key a MIDI note plays: the same note, or the nearest of the same name, octaves up or down, on a keyboard this short. */
export function midiKey(note: number): number {
  let key = note - MIDI_BOTTOM;
  while (key < 0) key += 12;
  while (key >= KEYBOARD_KEYS) key -= 12;
  return key;
}

export type KeySource = 'pointer' | 'computer' | 'midi';

/**
 * The keys held down on one keyboard, from wherever they are played. The
 * newest key down is the one that sounds, and letting it go goes back to the
 * one held before it, as on a monophonic synthesizer.
 */
export class HeldKeys {
  private held: Array<{ source: KeySource; key: number }> = [];

  press(source: KeySource, key: number): void {
    this.held = this.held.filter((h) => !(h.source === source && h.key === key));
    this.held.push({ source, key });
  }

  release(source: KeySource, key?: number): void {
    this.held = this.held.filter((h) => !(h.source === source && (key === undefined || h.key === key)));
  }

  /** The key that sounds (null when none is down). */
  get sounding(): number | null {
    return this.held.length > 0 ? this.held[this.held.length - 1].key : null;
  }
}
