/**
 * The keyboard: its two voltages, its keys (where they are drawn, which one
 * is under the pointer, which one a computer key or a MIDI note plays, which
 * one sounds when several are held), its example, and the VCO that comes
 * with the example, held to what their words say.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { Circuit } from '@/models/Circuit';
import { Work } from '@/classes/Work';
import { GATE_VOLTS, KEYBOARD_KEYS } from '@/simulation/models/KeyboardModel';
import { place, resistor, ground, connect, keyboardSynth } from '@/examples/circuits';
import { VCO_ID, VCO_TUNE, vcoComponent } from '@/examples/components';
import { partExampleFor } from '@/examples/parts';
import { clearLibrary, getSubcircuit, saveSubcircuit } from '@/subcircuits/library';
import { HeldKeys, computerKey, keyAt, keyRects, midiKey, noteName, WHITE_KEYS } from '@/utils/keyboardKeys';
import type { Component } from '@/types/circuit';
import { throughPins } from '@/utils/circuitEdits';
import { meterTargetOf } from '@/utils/meterTarget';
import { LIVE_PARAMETERS } from '@/audio/AudioEngine';
import { ALL_PARTS } from '../views/allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(() => clearLibrary());

const circuitOf = (components: Component[], connections: ReturnType<typeof connect>[]) => {
  let circuit = new Circuit('keys');
  for (const c of components) circuit = circuit.addComponent(c);
  for (const w of connections) circuit = circuit.addConnection(w);
  return circuit;
};

describe('the keyboard as a voltage', () => {
  /** A keyboard with a 100 kΩ load on each output, with `key` held or not. */
  function volts(key: number, gate: number) {
    const keys = place('keyboard', 0, 0);
    const a = resistor(100e3, 200, 0), b = resistor(100e3, 200, 100), g = ground(300, 200);
    const circuit = circuitOf([keys, a, b, g], [connect(keys, 0, a, 0), connect(keys, 1, b, 0), connect(a, 1, g, 0), connect(b, 1, g, 0)]);
    const run = new Work(circuit).bench({
      seconds: 0.001, watch: [[keys, 0], [keys, 1]],
      set: [{ componentId: keys.id, parameter: 'note', value: key }, { componentId: keys.id, parameter: 'gate', value: gate }],
    });
    const last = (pin: number) => { const t = run.trace(keys.id, keys.pins[pin].id)!; return t[t.length - 1]; };
    return { cv: last(0), gate: last(1) };
  }

  it('CV is a volt an octave, from 0 V at the bottom C to 2 V at the top; GATE is high only while a key is down', () => {
    for (const [key, cv] of [[0, 0], [7, 7 / 12], [12, 1], [24, 2]]) expect(volts(key, 1).cv).toBeCloseTo(cv, 2);
    // 1 kΩ stands behind GATE, as behind a real keyboard's socket
    expect(volts(12, 1).gate).toBeCloseTo(GATE_VOLTS * 100 / 101, 2);
    expect(volts(12, 0).gate).toBeCloseTo(0, 3);
    // Let go, it keeps its note
    expect(volts(12, 0).cv).toBeCloseTo(1, 2);
  });
});

describe('the keyboard as a part', () => {
  it('has no way through: it is not put into a wire, and the meter does not read across its two outputs', () => {
    const d = ALL_PARTS.find((p) => p.type === 'keyboard')!;
    expect(throughPins(d)).toBeNull();
    const keys = place('keyboard', 0, 0);
    expect(meterTargetOf(new Circuit('k').addComponent(keys), [keys.id], [])).toBeNull();
    expect(LIVE_PARAMETERS.keyboard).toEqual(['note', 'gate', 'octave']);
  });
});

describe('the keys', () => {
  it('are 25, C to C, 15 of them white', () => {
    const rects = keyRects(150, 42);
    expect(rects).toHaveLength(KEYBOARD_KEYS);
    expect(rects.filter((r) => !r.black)).toHaveLength(WHITE_KEYS);
    expect([noteName(0), noteName(1), noteName(12), noteName(24)]).toEqual(['C3', 'C♯3', 'C4', 'C5']);
  });

  it('the key under a point: a black key over the white ones, a white one below them, nothing off the keyboard', () => {
    const w = 150 / 15;
    expect(keyAt(w / 2, 40, 150, 42)).toBe(0);
    expect(keyAt(w, 5, 150, 42)).toBe(1);
    expect(keyAt(w - 1, 40, 150, 42)).toBe(0);
    expect(keyAt(w + 1, 40, 150, 42)).toBe(2);
    expect(keyAt(149, 40, 150, 42)).toBe(24);
    expect(keyAt(-1, 10, 150, 42)).toBeNull();
    expect(keyAt(10, 43, 150, 42)).toBeNull();
  });

  it('the computer plays them from A, W for the first black key, X for the octave above; MIDI from C3, folded into the keyboard', () => {
    expect(computerKey('KeyA', 0)).toBe(0);
    expect(computerKey('KeyW', 0)).toBe(1);
    expect(computerKey('KeyK', 0)).toBe(12);
    expect(computerKey('KeyA', 1)).toBe(12);
    expect(computerKey('KeyK', 1)).toBe(24);
    expect(computerKey('KeyL', 1)).toBeNull();
    expect(computerKey('KeyB', 0)).toBeNull();
    expect([midiKey(48), midiKey(60), midiKey(72), midiKey(36), midiKey(85)]).toEqual([0, 12, 24, 0, 13]);
  });

  it('the newest key down sounds, and letting it go goes back to the one held before', () => {
    const held = new HeldKeys();
    expect(held.sounding).toBeNull();
    held.press('pointer', 4);
    held.press('computer', 7);
    expect(held.sounding).toBe(7);
    held.release('computer', 7);
    expect(held.sounding).toBe(4);
    held.press('midi', 9);
    held.release('pointer');
    expect(held.sounding).toBe(9);
    held.release('midi', 9);
    expect(held.sounding).toBeNull();
  });
});

/** The rate of a square wave on a pin: from its rising edges, after it has settled. */
function pitch(trace: ArrayLike<number>, sampleRate: number): number {
  const ups: number[] = [];
  for (let i = Math.floor(trace.length / 4) + 1; i < trace.length; i++) {
    if (trace[i] > 4.5 && trace[i - 1] <= 4.5) ups.push(i - 1 + (4.5 - trace[i - 1]) / (trace[i] - trace[i - 1]));
  }
  return ups.length > 2 ? (sampleRate * (ups.length - 1)) / (ups[ups.length - 1] - ups[0]) : 0;
}
const cents = (hertz: number, target: number) => 1200 * Math.log2(hertz / target);
const C3 = 130.81;

/** The keyboard's example with a key held (or none): the VCO's pitch, at its OUT leg. */
function played(key: number | null, change?: (circuit: Circuit) => Circuit) {
  const { components, connections, keys, vco } = keyboardSynth();
  let circuit = circuitOf(components, connections);
  if (change) circuit = change(circuit);
  const out = vco.pins.findIndex((p) => p.label === 'OUT');
  const run = new Work(circuit).bench({
    seconds: 0.4, watch: [[vco, out]],
    set: [{ componentId: keys.id, parameter: 'note', value: key ?? 0 }, { componentId: keys.id, parameter: 'gate', value: key === null ? 0 : 1 }],
  });
  const trace = run.trace(vco.id, vco.pins[out].id)!;
  return { hertz: pitch(trace, run.sampleRate), trace };
}

describe('the VCO, played by the keyboard', () => {
  it('0 V on CV is C3, and each volt more an octave higher, every key within 15 cents', () => {
    for (const key of [0, 7, 12, 19, 24]) {
      expect(Math.abs(cents(played(key).hertz, C3 * 2 ** (key / 12))), `key ${noteName(key)}`).toBeLessThan(15);
    }
  });

  it('plays nothing while GATE is low', () => {
    const { trace } = played(null);
    const settled = Array.from(trace.slice(trace.length / 4));
    expect(Math.max(...settled) - Math.min(...settled)).toBeLessThan(0.01);
  });

  it('TUNE, the trimmer inside, sets its pitch', () => {
    const sub = getSubcircuit(VCO_ID) ?? vcoComponent();
    expect(sub.components.find((c) => c.label === 'TUNE')!.parameters.position).toBe(VCO_TUNE);
    const retuned = (position: number) => played(0, (circuit) => {
      const mine = vcoComponent();
      saveSubcircuit({ ...mine, components: mine.components.map((c) => (c.label === 'TUNE' ? { ...c, parameters: { ...c.parameters, position } } : c)) });
      return circuit;
    }).hertz;
    expect(retuned(0.5)).toBeGreaterThan(C3 * 1.4);
    expect(retuned(0.95)).toBeLessThan(C3 * 0.97);
  });

  it('is described as it measures', () => {
    const { description } = vcoComponent();
    for (const words of ['an octave for each volt', '0 V is C3', 'while GATE is high', '9 V', 'TUNE']) expect(description).toContain(words);
  });
});

describe('the keyboard\'s example', () => {
  it('is the keyboard playing the VCO, and says what CV and GATE are', () => {
    const chosen = partExampleFor(ALL_PARTS.find((d) => d.type === 'keyboard')!)!;
    expect(chosen.example.id).toBe('keyboard-vco');
    const build = chosen.example.build();
    expect(build.featured.type).toBe('keyboard');
    expect(build.components.some((c) => c.type === `subcircuit:${VCO_ID}`)).toBe(true);
    for (const words of ['a volt an octave', '0 volts at the bottom C', 'GATE is high while a key is held', 'up an octave for each volt', 'Press play', 'KEYS'])
      expect(chosen.description).toContain(words);
  });
});
