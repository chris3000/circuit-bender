/**
 * The keyboard's octave switch: it moves every key a volt for each octave,
 * from two octaves down to two up, and the example's VCO stays in tune over
 * the whole of it. It is on the part (both views), in the inspector and on
 * the cover, and each press is one undo step.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ReactFlowProvider, type NodeProps } from 'reactflow';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { Circuit } from '@/models/Circuit';
import { Work } from '@/classes/Work';
import { connect, exampleCircuits, ground, keyboardSynth, place, resistor } from '@/examples/circuits';
import { exampleToCircuit } from '@/examples/load';
import { clearLibrary } from '@/subcircuits/library';
import { HIGHEST_OCTAVE, LOWEST_OCTAVE, octaveOf } from '@/simulation/models/KeyboardModel';
import { keysReach, noteName } from '@/utils/keyboardKeys';
import { KeyboardNode } from '@/views/CircuitCanvas/nodes/KeyboardNode';
import type { CircuitNodeData } from '@/views/CircuitCanvas/useCircuitSync';
import { Inspector } from '@/views/Inspector/Inspector';
import { CoverView } from '@/views/Cover/CoverView';
import type { Component, ComponentId } from '@/types/circuit';
import { ALL_PARTS } from '../views/allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(() => { cleanup(); clearLibrary(); });

const circuitOf = (components: Component[], connections: ReturnType<typeof connect>[]) => {
  let circuit = new Circuit('keys');
  for (const c of components) circuit = circuit.addComponent(c);
  for (const w of connections) circuit = circuit.addConnection(w);
  return circuit;
};

describe('the octave switch as a voltage', () => {
  /** CV with `key` held and the switch at `octave` (left out: a keyboard saved before it had one). */
  function cv(key: number, octave?: number) {
    const keys = place('keyboard', 0, 0);
    if (octave === undefined) delete keys.parameters.octave;
    const load = resistor(100e3, 200, 0), g = ground(300, 100);
    const circuit = circuitOf([keys, load, g], [connect(keys, 0, load, 0), connect(load, 1, g, 0)]);
    const set = [{ componentId: keys.id, parameter: 'note', value: key }, { componentId: keys.id, parameter: 'gate', value: 1 }];
    if (octave !== undefined) set.push({ componentId: keys.id, parameter: 'octave', value: octave });
    const run = new Work(circuit).bench({ seconds: 0.001, watch: [[keys, 0]], set });
    const trace = run.trace(keys.id, keys.pins[0].id)!;
    return trace[trace.length - 1] * 100_100 / 100_000;
  }

  it('moves every key a volt an octave, two octaves down to two up; 0 V is the bottom C only where it starts', () => {
    expect(cv(0)).toBeCloseTo(0, 2);
    expect(cv(12, 1)).toBeCloseTo(2, 2);
    expect(cv(24, 2)).toBeCloseTo(4, 2);
    expect(cv(0, -2)).toBeCloseTo(-2, 2);
    expect(cv(7, -1)).toBeCloseTo(7 / 12 - 1, 2);
    // No further than the switch goes
    expect(cv(0, 5)).toBeCloseTo(2, 2);
    expect(cv(0, -5)).toBeCloseTo(-2, 2);
    expect([LOWEST_OCTAVE, HIGHEST_OCTAVE]).toEqual([-2, 2]);
    expect([octaveOf(undefined), octaveOf(1.4), octaveOf(-9), octaveOf('x')]).toEqual([0, 1, -2, 0]);
  });

  it('names the notes the keys play', () => {
    expect([noteName(0, -2), noteName(12, 1), noteName(24, 2)]).toEqual(['C1', 'C5', 'C7']);
    expect([keysReach(0), keysReach(-1), keysReach(2)]).toEqual(['C3 to C5', 'C2 to C4', 'C5 to C7']);
  });
});

/** The rate of a square wave on a pin, from its rising edges after it has settled. */
function pitch(trace: ArrayLike<number>, sampleRate: number): number {
  const ups: number[] = [];
  for (let i = Math.floor(trace.length / 4) + 1; i < trace.length; i++) {
    if (trace[i] > 4.5 && trace[i - 1] <= 4.5) ups.push(i - 1 + (4.5 - trace[i - 1]) / (trace[i] - trace[i - 1]));
  }
  return ups.length > 2 ? (sampleRate * (ups.length - 1)) / (ups[ups.length - 1] - ups[0]) : 0;
}

describe('the VCO, played with the switch moved', () => {
  it('stays in tune: the bottom C and the C above it within 25 cents, from C1 to C6', () => {
    for (let octave = LOWEST_OCTAVE; octave <= HIGHEST_OCTAVE; octave++) {
      for (const key of [0, 12]) {
        const { components, connections, keys, vco } = keyboardSynth();
        const out = vco.pins.findIndex((p) => p.label === 'OUT');
        const run = new Work(circuitOf(components, connections)).bench({
          seconds: octave < 0 ? 1.2 : 0.4, watch: [[vco, out]],
          set: [
            { componentId: keys.id, parameter: 'note', value: key },
            { componentId: keys.id, parameter: 'gate', value: 1 },
            { componentId: keys.id, parameter: 'octave', value: octave },
          ],
        });
        const hertz = pitch(run.trace(vco.id, vco.pins[out].id)!, run.sampleRate);
        const target = 130.81 * 2 ** (key / 12 + octave);
        expect(Math.abs(1200 * Math.log2(hertz / target)), noteName(key, octave)).toBeLessThan(25);
      }
    }
  });
});

describe('the octave switch on the screen', () => {
  let state: ReturnType<typeof useCircuit>;

  function Screen({ id, viewMode }: { id: string; viewMode: 'schematic' | 'board' }) {
    state = useCircuit();
    const part = state.circuit.getComponent(id as ComponentId)!;
    const props = { id, data: { component: part, viewMode, light: 0 }, selected: false } as unknown as NodeProps<CircuitNodeData>;
    return (
      <>
        <Inspector viewMode={viewMode} onDeleteComponents={vi.fn()} />
        <div data-testid="node"><KeyboardNode {...props} /></div>
      </>
    );
  }

  function show(viewMode: 'schematic' | 'board' = 'schematic', parameters: Record<string, number> = {}) {
    const keys = place('keyboard', 0, 0);
    keys.parameters = { ...keys.parameters, ...parameters };
    render(
      <CircuitProvider initial={{ circuit: new Circuit('k').addComponent(keys), dirty: false }}>
        <ReactFlowProvider><Screen id={keys.id} viewMode={viewMode} /></ReactFlowProvider>
      </CircuitProvider>,
    );
    act(() => state.setSelection([keys.id], []));
    return keys;
  }
  const octave = (id: string) => state.circuit.getComponent(id as ComponentId)!.parameters.octave;
  const drawn = () => screen.getByTestId('node').querySelector('[data-octave]')!.getAttribute('data-octave');

  it('on the part, in either view: each press an octave and an undo step, and no further than it goes', () => {
    for (const viewMode of ['schematic', 'board'] as const) {
      const keys = show(viewMode);
      expect(drawn()).toBe('0');
      fireEvent.click(screen.getByTestId('octave-up'));
      expect(octave(keys.id)).toBe(1);
      expect(drawn()).toBe('1');
      expect(screen.getByTestId('octave-up').title).toContain('C5 to C7');
      fireEvent.click(screen.getByTestId('octave-up'));
      expect(screen.getByTestId('octave-up')).toBeDisabled();
      act(() => state.undo());
      expect(octave(keys.id)).toBe(1);
      for (let i = 0; i < 4; i++) fireEvent.click(screen.getByTestId('octave-down'));
      expect(octave(keys.id)).toBe(-2);
      expect(screen.getByTestId('octave-down')).toBeDisabled();
      cleanup();
    }
  });

  it('in the inspector: the setting, what the keys reach, and the note playing', () => {
    const keys = show('schematic', { note: 12, gate: 1 });
    const group = within(screen.getByRole('group', { name: 'Octave switch' }));
    expect(group.getByRole('button', { name: '0' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Octave: keys play C3 to C5')).toBeInTheDocument();
    fireEvent.click(group.getByRole('button', { name: '−1' }));
    expect(octave(keys.id)).toBe(-1);
    expect(screen.getByText('Octave: keys play C2 to C4')).toBeInTheDocument();
    expect(screen.getByTestId('keyboard-playing')).toHaveTextContent('PlayingC3');
    expect(screen.getByTestId('keyboard-playing')).toHaveTextContent('CV 0.00 V');
    expect(group.getAllByRole('button').map((b) => b.textContent)).toEqual(['−2', '−1', '0', '+1', '+2']);
  });

  it('on the cover, beside the keys', () => {
    let circuit!: Circuit;
    function Spy() { circuit = useCircuit().circuit; return null; }
    const example = exampleCircuits.find((e) => e.name === 'Keyboard Synth')!;
    render(
      <CircuitProvider initial={{ circuit: exampleToCircuit(example), dirty: false }}>
        <Spy />
        <CoverView activeView="cover" onSelectView={() => {}} lights={{}} playing={false} />
      </CircuitProvider>,
    );
    const keys = () => circuit.getComponents().find((c) => c.type === 'keyboard')!;
    expect(screen.getByTestId('cover-octave')).toHaveTextContent('0');
    fireEvent.click(screen.getByTestId('cover-octave-down'));
    expect(keys().parameters.octave).toBe(-1);
    expect(screen.getByTestId('cover-octave')).toHaveTextContent('−1');
    expect(screen.getByTestId('cover-keys-play').title).toContain('C2 to C4');
    fireEvent.click(screen.getByTestId('cover-octave-down'));
    expect(screen.getByTestId('cover-octave-down')).toBeDisabled();
    fireEvent.click(screen.getByTestId('cover-octave-up'));
    expect(keys().parameters.octave).toBe(-1);
  });
});
