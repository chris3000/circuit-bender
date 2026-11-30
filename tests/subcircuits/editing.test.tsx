/**
 * Working on a component's inside: opening it on the canvas, every change
 * going straight into the component, and back out to a circuit whose
 * instances have followed.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { Circuit } from '@/models/Circuit';
import { place } from '@/examples/circuits';
import { portedOscillator } from '@/examples/parts/basics';
import { clearLibrary, getSubcircuit, saveSubcircuit, subcircuitType } from '@/subcircuits/library';
import { makeComponent } from '@/subcircuits/make';
import { createComponentFromDefinition } from '@/utils/componentFactory';
import type { ComponentId } from '@/types/circuit';
import { ALL_PARTS } from '../views/allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(() => clearLibrary());

/** A circuit with one instance of a Tone component in it, saved, on the canvas. */
function setUp() {
  const example = portedOscillator();
  let circuit = new Circuit('Project');
  for (const c of example.components) circuit = circuit.addComponent(c);
  for (const w of example.connections) circuit = circuit.addConnection(w);
  const made = makeComponent(circuit, example.inside.map((p) => p.id), { id: 'sc_tone', name: 'Tone' })!;
  saveSubcircuit(made.subcircuit);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <CircuitProvider initial={{ circuit: made.circuit, dirty: false }}>{children}</CircuitProvider>
  );
  const { result } = renderHook(() => useCircuit(), { wrapper });
  return { result, example, instance: made.instance, project: made.circuit };
}

describe('a component opened on the canvas', () => {
  it('shows its inside, and Done brings the circuit back as it was, history and all', () => {
    const { result, instance, project } = setUp();
    act(() => result.current.addComponent(place('resistor', 0, 0)));
    act(() => result.current.undo());
    expect(result.current.canRedo).toBe(true);
    act(() => result.current.setSelection([instance.id], []));
    act(() => result.current.enterComponent('sc_tone'));
    expect(result.current.editing).toEqual(['sc_tone']);
    expect(result.current.circuit.getComponents().some((c) => c.type === 'cd40106')).toBe(true);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.project.circuit).toBe(project);
    act(() => result.current.leaveComponent());
    expect(result.current.editing).toEqual([]);
    expect(result.current.circuit).toBe(project);
    expect(result.current.canRedo).toBe(true);
    expect(result.current.selectedComponents).toEqual([instance.id]);
  });

  it('writes every change into the component, and the instances follow once back out', () => {
    const { result, instance, example } = setUp();
    act(() => result.current.enterComponent('sc_tone'));
    const port = createComponentFromDefinition(ComponentRegistry.getInstance().get('port')!, { x: 100, y: 500 });
    act(() => result.current.addComponent({ ...port, label: 'SYNC' }));
    expect(getSubcircuit('sc_tone')!.components.some((c) => c.label === 'SYNC')).toBe(true);
    // Taking out POWER inside takes its leg, and the wire to the supply, off every instance
    act(() => result.current.removeComponent(example.power.id));
    act(() => result.current.leaveComponent());
    const after = result.current.circuit.getComponent(instance.id)!;
    expect(after.pins.map((p) => p.label)).toEqual(['SYNC', 'OUT']);
    expect(result.current.circuit.getConnections().filter((w) => w.from.componentId === instance.id || w.to.componentId === instance.id)).toHaveLength(1);
    // The circuit changed, so it wants saving
    expect(result.current.isDirty).toBe(true);
  });

  it('counts the circuit as saved or not while the inside is open, and undo works on the inside', () => {
    const { result } = setUp();
    act(() => result.current.enterComponent('sc_tone'));
    expect(result.current.isDirty).toBe(false);
    const before = getSubcircuit('sc_tone')!.components.length;
    act(() => result.current.addComponent(place('resistor', 900, 900)));
    expect(getSubcircuit('sc_tone')!.components).toHaveLength(before + 1);
    act(() => result.current.undo());
    expect(getSubcircuit('sc_tone')!.components).toHaveLength(before);
  });

  it('will not take a component inside itself', () => {
    const { result } = setUp();
    act(() => result.current.enterComponent('sc_tone'));
    const inside = result.current.circuit;
    const self = createComponentFromDefinition(ComponentRegistry.getInstance().get(subcircuitType('sc_tone'))!, { x: 0, y: 0 });
    act(() => result.current.addComponent(self));
    expect(result.current.circuit).toBe(inside);
    // Nor a component that has it inside
    const outer = makeComponent(result.current.project.circuit, [result.current.project.circuit.getComponents().find((c) => c.type === subcircuitType('sc_tone'))!.id], { id: 'sc_outer', name: 'Outer' })!;
    act(() => saveSubcircuit(outer.subcircuit));
    act(() => result.current.addComponent(createComponentFromDefinition(ComponentRegistry.getInstance().get(subcircuitType('sc_outer'))!, { x: 0, y: 0 })));
    expect(result.current.circuit).toBe(inside);
  });

  it('is left when another circuit is opened', () => {
    const { result } = setUp();
    act(() => result.current.enterComponent('sc_tone'));
    act(() => result.current.loadCircuit(new Circuit('Other')));
    expect(result.current.editing).toEqual([]);
    expect(result.current.circuit.name).toBe('Other');
  });

  it('an instance already on the canvas follows a change to its component at once', () => {
    const { result, instance } = setUp();
    const sub = getSubcircuit('sc_tone')!;
    act(() => saveSubcircuit({ ...sub, components: sub.components.map((c) => (c.type === 'port' && c.label === 'OUT' ? { ...c, label: 'SQUARE' } : c)) }));
    expect(result.current.circuit.getComponent(instance.id as ComponentId)!.pins.map((p) => p.label)).toContain('SQUARE');
  });
});
