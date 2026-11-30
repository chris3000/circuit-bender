/**
 * Debug parts: parts inside a component that are there only to try it out
 * with its inside open. No instance has them; one switched off is left out
 * with the inside open too; a component in debug mode makes every part added
 * a debug part; and the canvas, the inspector and the bar above the canvas
 * show them and switch them.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ReactFlowProvider, type NodeProps } from 'reactflow';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { portDefinition } from '@/components/definitions/Port';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { Circuit } from '@/models/Circuit';
import { connect, place } from '@/examples/circuits';
import { clearLibrary, getSubcircuit, saveSubcircuit, subcircuitType, updateSubcircuit, type StoredPart, type Subcircuit } from '@/subcircuits/library';
import { outline, portPinId } from '@/subcircuits/definition';
import { insideWithoutDebug } from '@/subcircuits/debug';
import { serializeCircuit } from '@/utils/serializeCircuit';
import { playbackWarnings } from '@/utils/circuitChecks';
import { createComponentFromDefinition } from '@/utils/componentFactory';
import { joinAtWire, replacePart } from '@/utils/circuitEdits';
import { Inspector } from '@/views/Inspector/Inspector';
import { EditingBar } from '@/views/Subcircuits/EditingBar';
import { CircuitNode } from '@/views/CircuitCanvas/nodes/CircuitNode';
import type { CircuitNodeData } from '@/views/CircuitCanvas/useCircuitSync';
import type { Component, ComponentId, DebugState } from '@/types/circuit';
import { ALL_PARTS } from '../views/allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(() => { cleanup(); clearLibrary(); });

const registry = () => ComponentRegistry.getInstance();
const named = (id: string, part: Component, debug?: DebugState): Component =>
  ({ ...part, id: id as ComponentId, ...(debug ? { debug } : {}) });
const port = (side: number, id: string, x: number, y: number, debug?: DebugState) =>
  named(id, { ...createComponentFromDefinition(portDefinition, { x, y }, { side }), label: id.toUpperCase() }, debug);
const stored = (parts: Component[]): StoredPart[] => parts.map(({ state: _state, ...kept }) => { void _state; return kept; });

/**
 * A component: IN, through a 1 kΩ, to OUT. With it, to try it out: a debug
 * supply and Audio Out on OUT. `resistor` says whether the resistor itself
 * is a debug part.
 */
function buffer(options: { resistor?: DebugState; supply?: DebugState } = {}) {
  const input = port(0, 'in', 0, 100);
  const output = port(1, 'out', 300, 100);
  const r = named('r', place('resistor', 150, 100), options.resistor);
  const supply = named('supply', place('power', 0, 300), options.supply ?? 'on');
  const speaker = named('speaker', place('audio-output', 300, 300), 'on');
  const parts = [input, r, output, supply, speaker];
  const sub: Subcircuit = {
    id: 'sc_buffer', name: 'Buffer', description: '', components: stored(parts),
    connections: [connect(input, 0, r, 0), connect(r, 1, output, 0), connect(supply, 0, input, 0), connect(output, 0, speaker, 0)],
    created: '', modified: '',
  };
  return { sub, input, output, r, supply, speaker };
}

/** The inside of a component as a circuit, as it is on the canvas while it is open. */
function insideCircuit(sub: Subcircuit): Circuit {
  let circuit = new Circuit(sub.name);
  for (const part of sub.components) circuit = circuit.addComponent({ ...part, state: { voltages: new Map(), currents: new Map() } });
  for (const wire of sub.connections) circuit = circuit.addConnection(wire);
  return circuit;
}

describe('a debug part', () => {
  it('is left out of every instance of its component', () => {
    const { sub } = buffer();
    saveSubcircuit(sub);
    const instance = place(subcircuitType('sc_buffer'), 0, 0);
    const { components } = serializeCircuit(new Circuit('test').addComponent(instance));
    expect(components.map((c) => c.id).sort()).toEqual([instance.id, `${instance.id}/in`, `${instance.id}/out`, `${instance.id}/r`]);
    // Nor does the instance find a supply in it
    expect(playbackWarnings(new Circuit('test').addComponent(instance)).join()).toMatch(/No power supply/);
  });

  it('that sat in a wire leaves the wire whole, as deleting it would', () => {
    const { sub, input, output } = buffer({ resistor: 'on' });
    const { components, connections } = insideWithoutDebug(sub);
    expect(components.map((c) => c.id)).toEqual(['in', 'out']);
    expect(connections.map((w) => [w.from.componentId, w.to.componentId])).toEqual([[input.id, output.id]]);
    // Worked out once for each version of the component
    expect(insideWithoutDebug(sub)).toBe(insideWithoutDebug(sub));
  });

  it('that is a port is not one of the legs', () => {
    const { sub } = buffer();
    const extra = port(0, 'test', 0, 200, 'on');
    const box = outline({ ...sub, components: [...sub.components, ...stored([extra])] });
    expect(box.pins.map((p) => p.id)).toEqual([portPinId('in'), portPinId('out')]);
  });

  it('is in the circuit while the inside is open, unless it is switched off', () => {
    const on = insideCircuit(buffer().sub);
    expect(serializeCircuit(on).components.map((c) => c.id)).toContain('supply');
    expect(playbackWarnings(on)).toEqual([]);
    const off = insideCircuit(buffer({ supply: 'off' }).sub);
    const { components, connections } = serializeCircuit(off);
    expect(components.map((c) => c.id)).not.toContain('supply');
    expect(connections.some((w) => w.from.componentId === 'supply' || w.to.componentId === 'supply')).toBe(false);
    expect(playbackWarnings(off).join()).toMatch(/No power supply/);
  });

  it('stays one when it is swapped for another part', () => {
    const { sub, supply } = buffer();
    const swapped = replacePart(insideCircuit(sub), supply.id, registry().get('resistor')!);
    expect(swapped.circuit.getComponent(swapped.id)!.debug).toBe('on');
  });
});

/** The component open on the canvas, in a provider. */
function opened(options: { debugMode?: boolean } = {}) {
  const { sub } = buffer();
  saveSubcircuit({ ...sub, debugMode: options.debugMode });
  const instance = place(subcircuitType('sc_buffer'), 0, 0);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <CircuitProvider initial={{ circuit: new Circuit('Project').addComponent(instance), dirty: false }}>{children}</CircuitProvider>
  );
  const { result } = renderHook(() => useCircuit(), { wrapper });
  act(() => result.current.enterComponent('sc_buffer'));
  return result;
}

describe('a component in debug mode', () => {
  const debugOf = (result: ReturnType<typeof opened>, id: string) => result.current.circuit.getComponent(id as ComponentId)!.debug;

  it('makes every part added to it a debug part, however it is added', () => {
    const result = opened({ debugMode: true });
    act(() => result.current.addComponent(named('pot', place('potentiometer', 500, 500))));
    expect(debugOf(result, 'pot')).toBe('on');
    const a = named('a', place('led', 600, 0)), b = named('b', place('resistor', 700, 0));
    act(() => result.current.addParts([a, b], [connect(a, 0, b, 0)]));
    expect([debugOf(result, 'a'), debugOf(result, 'b')]).toEqual(['on', 'on']);
    // Kept in the component, which every instance leaves them out of
    expect(getSubcircuit('sc_buffer')!.components.find((c) => c.id === 'pot')!.debug).toBe('on');
  });

  it('but never a junction, which may join the component\'s own wires', () => {
    const result = opened({ debugMode: true });
    const wire = result.current.circuit.getConnections()[0];
    const junction = named('dot', createComponentFromDefinition(registry().get('junction')!, { x: 60, y: 100 }));
    act(() => result.current.editCircuit((c) => joinAtWire(c, wire.id, junction)));
    expect(debugOf(result, 'dot')).toBeUndefined();
  });

  it('does not make a part one when an undo brings it back', () => {
    const result = opened({ debugMode: true });
    act(() => result.current.removeComponent('r' as ComponentId));
    act(() => result.current.undo());
    expect(debugOf(result, 'r')).toBeUndefined();
  });

  it('is off to begin with, and parts added then are part of the component', () => {
    const result = opened();
    act(() => result.current.addComponent(named('pot', place('potentiometer', 500, 500))));
    expect(debugOf(result, 'pot')).toBeUndefined();
    act(() => updateSubcircuit('sc_buffer', { debugMode: true }));
    act(() => result.current.addComponent(named('pot2', place('potentiometer', 600, 500))));
    expect(debugOf(result, 'pot2')).toBe('on');
  });
});

describe('debug parts on the screen', () => {
  let state: ReturnType<typeof useCircuit>;

  /** The open component's bar and inspector, and `shown` drawn as the canvas draws it. */
  function Screen({ shown }: { shown?: string }) {
    state = useCircuit();
    const { circuit } = state;
    const part = shown ? circuit.getComponent(shown as ComponentId) : undefined;
    const props = part && { id: part.id, data: { component: part, viewMode: 'schematic', light: 0 }, selected: false } as unknown as NodeProps<CircuitNodeData>;
    return (
      <>
        <EditingBar />
        <Inspector viewMode="schematic" onDeleteComponents={vi.fn()} />
        {props && <div data-testid="node"><CircuitNode {...props} /></div>}
      </>
    );
  }

  function show(select: string[], shown?: string, options: { open?: boolean } = {}) {
    const { sub } = buffer();
    saveSubcircuit(sub);
    render(
      <CircuitProvider initial={{ circuit: insideCircuit(sub), dirty: false }}>
        <ReactFlowProvider><Screen shown={shown} /></ReactFlowProvider>
      </CircuitProvider>,
    );
    if (options.open !== false) act(() => state.enterComponent('sc_buffer'));
    act(() => state.setSelection(select as ComponentId[], []));
  }
  const debugOf = (id: string) => state.circuit.getComponent(id as ComponentId)!.debug;
  const group = (name: string) => within(screen.getByRole('group', { name }));

  it('the inspector makes parts debug parts and switches them, one undo step each', () => {
    show(['r', 'out']);
    fireEvent.click(group('Debug part').getByText('Yes'));
    expect([debugOf('r'), debugOf('out')]).toEqual(['on', 'on']);
    fireEvent.click(group('Debug part switched on or off').getByText('Off'));
    expect([debugOf('r'), debugOf('out')]).toEqual(['off', 'off']);
    act(() => state.undo());
    expect([debugOf('r'), debugOf('out')]).toEqual(['on', 'on']);
    fireEvent.click(group('Debug part').getByText('No'));
    expect([debugOf('r'), debugOf('out')]).toEqual([undefined, undefined]);
  });

  it('the inspector offers it only inside a component', () => {
    show(['r'], undefined, { open: false });
    expect(screen.queryByRole('group', { name: 'Debug part' })).toBeNull();
  });

  it('the bar switches debug mode, and every debug part at once', () => {
    show([]);
    const mode = screen.getByTestId('debug-mode');
    expect(mode).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(mode);
    expect(getSubcircuit('sc_buffer')!.debugMode).toBe(true);
    expect(screen.getByTestId('editing-bar')).toHaveTextContent('Debug mode: parts you add are debug parts');
    fireEvent.click(screen.getByTestId('debug-all'));
    expect([debugOf('supply'), debugOf('speaker')]).toEqual(['off', 'off']);
    expect(screen.getByTestId('debug-all')).toHaveTextContent('Debug parts on');
    fireEvent.click(screen.getByTestId('debug-all'));
    expect([debugOf('supply'), debugOf('speaker')]).toEqual(['on', 'on']);
    fireEvent.click(mode);
    expect(getSubcircuit('sc_buffer')!.debugMode).toBeUndefined();
  });

  it('a debug part is drawn on stripes with a tag that switches it', () => {
    show([], 'supply');
    const node = screen.getByTestId('node');
    expect(within(node).getByTestId('debug-outline')).toBeTruthy();
    const badge = within(node).getByTestId('debug-badge');
    expect(badge).toHaveTextContent('DEBUG ON');
    fireEvent.click(badge);
    expect(debugOf('supply')).toBe('off');
    expect(node.querySelector('[data-part-frame]')!.classList.contains('part-debug-off')).toBe(true);
    expect(within(node).getByTestId('debug-badge')).toHaveTextContent('DEBUG OFF');
  });

  it('a part of the component has neither', () => {
    show([], 'r');
    expect(screen.queryByTestId('debug-outline')).toBeNull();
    expect(screen.queryByTestId('debug-badge')).toBeNull();
  });
});
