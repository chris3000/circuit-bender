import type { ComponentModel } from './ComponentModel';
import { stampConductance } from './stampUtils';

/** How many keys it has: two octaves, C to C. */
export const KEYBOARD_KEYS = 25;
/** Volts a key's CV rises for each key up: one volt an octave. */
export const VOLTS_PER_KEY = 1 / 12;
/** How far the octave switch goes, down and up: the keys then reach from C1 to C7. */
export const LOWEST_OCTAVE = -2;
export const HIGHEST_OCTAVE = 2;
/** The octave switch's setting from a part's parameters: a whole number in range, 0 if it has none. */
export const octaveOf = (value: unknown): number => {
  const n = Math.round(Number(value ?? 0));
  return Number.isFinite(n) ? Math.max(LOWEST_OCTAVE, Math.min(HIGHEST_OCTAVE, n)) : 0;
};
/** The gate while a key is down: the 9 V the examples run on, high enough for any chip on that supply. */
export const GATE_VOLTS = 9;
/** What stands behind each output, as behind a real keyboard's sockets. */
const CV_OHMS = 100;
const GATE_OHMS = 1000;

/**
 * A synthesizer keyboard, as a voltage: CV is the note of the key last
 * pressed, at one volt an octave (0 V for the bottom C, 2 V for the top one),
 * and holds it after the key is let go; GATE is high while a key is down.
 * The octave switch (`octave`, -2 to 2) moves every key a volt for each
 * octave, so the bottom C is 0 V only at 0.
 *
 * Each output is a voltage to ground behind a small resistance. `note` (0 to
 * 24, the key), `gate` (0 or 1) and `octave` are live parameters, set by whatever plays
 * it: the keys on the canvas or the cover, the computer's keys, a MIDI
 * keyboard.
 *
 * Pins: CV (0), GATE (1).
 */
export class KeyboardModel implements ComponentModel {
  readonly type = 'keyboard';
  readonly nonlinear = false;

  private cv = -1;
  private gateNode = -1;
  private note = 0;
  private gate = 0;
  private octave = 0;

  getInternalNodeCount(): number { return 0; }
  getBranchCount(): number { return 0; }

  init(pinNodes: number[], _internalNodeStart: number, _branchStart: number, params: Record<string, number>): void {
    [this.cv, this.gateNode] = pinNodes;
    this.note = 0;
    this.gate = 0;
    this.octave = 0;
    this.updateParam('note', params.note);
    this.updateParam('gate', params.gate);
    this.updateParam('octave', params.octave ?? 0);
  }

  updateParam(key: string, value: number): void {
    if (!Number.isFinite(value)) return;
    if (key === 'note') this.note = Math.max(0, Math.min(KEYBOARD_KEYS - 1, Math.round(value)));
    else if (key === 'gate') this.gate = value >= 0.5 ? 1 : 0;
    else if (key === 'octave') this.octave = octaveOf(value);
  }

  stampMatrix(G: Float64Array[]): void {
    stampConductance(G, this.cv, -1, 1 / CV_OHMS);
    stampConductance(G, this.gateNode, -1, 1 / GATE_OHMS);
  }

  convergenceError(): number { return 0; }

  /** Nothing of its own to put back: the key and the gate are where the player left them. */
  reset(): void {}

  stampRhs(b: Float64Array): void {
    if (this.cv >= 0) b[this.cv] += (this.note * VOLTS_PER_KEY + this.octave) / CV_OHMS;
    if (this.gateNode >= 0) b[this.gateNode] += (this.gate * GATE_VOLTS) / GATE_OHMS;
  }
}
