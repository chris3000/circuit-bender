/**
 * The components that come with the examples, held to what their words say,
 * and what opening an example that uses one does to the player's own.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { Work } from '@/classes/Work';
import { exampleCircuits } from '@/examples/circuits';
import { exampleToCircuit } from '@/examples/load';
import { WHITE_NOISE_ID, whiteNoiseComponent } from '@/examples/components';
import { clearLibrary, getSubcircuit, saveSubcircuit, subcircuitType } from '@/subcircuits/library';
import { outline } from '@/subcircuits/definition';
import type { Component } from '@/types/circuit';
import { ALL_PARTS } from '../views/allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(() => clearLibrary());

const example = () => exampleToCircuit(exampleCircuits.find((e) => e.name === 'White Noise')!);

/** The example on a battery of `volts`: the hiss at the Audio Out, after it has settled. */
function hiss(volts = 9) {
  let circuit = example();
  const supply = circuit.getComponents().find((c) => c.type === 'power')!;
  circuit = circuit.updateComponent(supply.id, { parameters: { ...supply.parameters, voltage: volts } });
  const out = circuit.getComponents().find((c) => c.type === 'audio-output')!;
  const run = new Work(circuit).bench({ seconds: 0.6, watch: [[out, 0]] });
  const trace = run.trace(out.id, out.pins[0].id)!;
  const settled = trace.slice(trace.length / 2);
  const crossings = settled.reduce((n, v, i) => n + (i > 0 && (settled[i - 1] < 0) !== (v < 0) ? 1 : 0), 0);
  return {
    swing: Math.max(...settled) - Math.min(...settled),
    mean: settled.reduce((a, b) => a + b, 0) / settled.length,
    crossingsPerSecond: crossings / (settled.length / run.sampleRate),
    circuit,
  };
}

describe('White Noise', () => {
  it('is the component of the example, with a POWER leg on top and an OUT leg on the right', () => {
    const circuit = example();
    const noise = circuit.getComponents().find((c) => c.type === subcircuitType(WHITE_NOISE_ID))!;
    expect(noise.pins.map((p) => `${p.label}:${p.type}`)).toEqual(['OUT:output', 'POWER:power']);
    expect(circuit.getComponents().find((c) => c.type === 'switch')!.label).toBe('SOUND');
    // Wilson's parts are inside: three 2N3904s, the 1 MΩ that breaks the first down, 470 kΩ round each stage
    const inside = getSubcircuit(WHITE_NOISE_ID)!.components;
    expect(inside.filter((c) => c.type === '2n3904')).toHaveLength(3);
    const ohms = inside.filter((c) => c.type === 'resistor').map((c) => c.parameters.resistance).sort((a, b) => Number(a) - Number(b));
    expect(ohms).toEqual([10e3, 10e3, 100e3, 100e3, 470e3, 470e3, 1e6]);
  });

  it('hisses about 1.5 V from peak to peak on 9 V, as Wilson says, about 0 V', () => {
    const { swing, mean, crossingsPerSecond } = hiss(9);
    expect(swing).toBeGreaterThan(1.2);
    expect(swing).toBeLessThan(1.8);
    expect(Math.abs(mean)).toBeLessThan(0.05);
    // No pitch: it crosses 0 V thousands of times a second
    expect(crossingsPerSecond).toBeGreaterThan(5000);
  });

  it('is silent on a run-down 6 V battery, as its description says', () => {
    expect(hiss(6).swing).toBeLessThan(1e-3);
    const { description } = getSubcircuit(WHITE_NOISE_ID)!;
    expect(description).toContain('9 V');
    expect(description).toContain('6 V');
  });

  it('opening the example adds it to the player\'s components, once', () => {
    expect(getSubcircuit(WHITE_NOISE_ID)).toBeUndefined();
    example();
    example();
    expect(getSubcircuit(WHITE_NOISE_ID)?.name).toBe('White Noise');
  });

  it('a White Noise the player has changed is kept, and the example uses theirs', () => {
    const mine = { ...whiteNoiseComponent(), name: 'My Hiss' };
    saveSubcircuit(mine);
    const circuit = example();
    expect(getSubcircuit(WHITE_NOISE_ID)!.name).toBe('My Hiss');
    expect(circuit.getComponents().some((c: Component) => c.type === subcircuitType(WHITE_NOISE_ID))).toBe(true);
  });

  it('its box is laid out from its two ports', () => {
    const { pins } = outline(whiteNoiseComponent());
    expect(pins.map((p) => p.label)).toEqual(['OUT', 'POWER']);
  });

  it('builds the same inside each time, ids and all, so its legs never change', () => {
    const ids = (c: ReturnType<typeof whiteNoiseComponent>) => c.components.map((p) => p.id);
    expect(ids(whiteNoiseComponent())).toEqual(ids(whiteNoiseComponent()));
  });
});
