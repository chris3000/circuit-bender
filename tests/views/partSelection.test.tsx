/**
 * A selected part on the canvas: its outline goes round everything it shows
 * (value and name included), its turn buttons, and naming it.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { useEffect } from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { ReactFlowProvider, type NodeProps } from 'reactflow';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { Circuit } from '@/models/Circuit';
import { createComponentFromDefinition } from '@/utils/componentFactory';
import { CircuitNode } from '@/views/CircuitCanvas/nodes/CircuitNode';
import { NAME_PLACEHOLDER } from '@/views/CircuitCanvas/nodes/NodeLabel';
import { labelPlacement, outlineBox, OUTLINE_PAD, symbolBounds } from '@/views/CircuitCanvas/routing/layout';
import type { CircuitNodeData } from '@/views/CircuitCanvas/useCircuitSync';
import type { Component, ComponentId } from '@/types/circuit';
import { ALL_PARTS } from './allParts';

afterEach(() => act(() => new Promise((resolve) => setTimeout(resolve, 0))));

beforeEach(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});

const make = (type: string, x = 0): Component => createComponentFromDefinition(ComponentRegistry.getInstance().get(type)!, { x, y: 0 });

const inside = (outer: { left: number; top: number; right: number; bottom: number }, inner: typeof outer) =>
  inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom;

describe('the outline of a selected part', () => {
  it.each([0, 90, 180, 270])('goes round the value and the name, turned %i°', (rotation) => {
    const part = { ...make('resistor'), rotation, label: 'BRAKE' };
    const box = outlineBox(part, 'schematic', 'BRAKE')!;
    // The value is drawn beyond the symbol's box (its overhang): the outline takes it in
    expect(inside(box, symbolBounds(part, 'schematic')!)).toBe(true);
    expect(inside(box, labelPlacement(part, 'schematic', 'BRAKE')!.box)).toBe(true);
  });

  it('stands clear of everything by the same margin', () => {
    const part = make('capacitor');
    const bounds = symbolBounds(part, 'board')!;
    expect(outlineBox(part, 'board', null)).toEqual({
      left: bounds.left - OUTLINE_PAD, top: bounds.top - OUTLINE_PAD, right: bounds.right + OUTLINE_PAD, bottom: bounds.bottom + OUTLINE_PAD,
    });
  });
});

let circuit: Circuit;
let canUndo = false;

/** Parts on a canvas of their own, drawn as the canvas draws them; `selected` are shown selected. */
function onCanvas(parts: Component[], selected: Component[]) {
  function Nodes() {
    const state = useCircuit();
    circuit = state.circuit;
    canUndo = state.canUndo;
    const { setSelection } = state;
    // The selection the canvas would have taken up from React Flow
    useEffect(() => { setSelection(selected.map((p) => p.id), []); }, [setSelection]);
    return (
      <>
        {parts.map((part) => {
          const component = state.circuit.getComponent(part.id)!;
          const props = { id: part.id, data: { component, viewMode: 'schematic', light: 0 }, selected: selected.includes(part) } as unknown as NodeProps<CircuitNodeData>;
          return <div key={part.id} data-testid={`node-${part.type}`}><CircuitNode {...props} /></div>;
        })}
      </>
    );
  }
  let start = new Circuit('Test');
  for (const part of parts) start = start.addComponent(part);
  render(
    <CircuitProvider initial={{ circuit: start, dirty: false }}>
      <ReactFlowProvider><Nodes /></ReactFlowProvider>
    </CircuitProvider>,
  );
}

const rotation = (id: ComponentId) => circuit.getComponent(id)!.rotation || 0;

describe('turning a selected part by its handle', () => {
  // The part's centre is at (0, 0) on the screen here: angles are measured from it
  const handle = () => screen.getByTestId('rotate-handle');
  const frame = (type = 'resistor') => screen.getByTestId(`node-${type}`).querySelector('[data-part-frame]') as HTMLElement;
  const at = (degrees: number) => ({ clientX: 40 * Math.cos((degrees * Math.PI) / 180), clientY: 40 * Math.sin((degrees * Math.PI) / 180) });
  /** Grab the handle at one angle, drag it round through the others, and let go at the last. */
  const drag = (from: number, ...through: number[]) => {
    fireEvent.pointerDown(handle(), { button: 0, ...at(from) });
    for (const angle of through) fireEvent.pointerMove(window, at(angle));
  };
  const letGo = () => fireEvent.pointerUp(window);

  it('turns the part smoothly with the pointer, and only changes it when let go', () => {
    const part = make('resistor');
    onCanvas([part], [part]);
    drag(-45, -20, 10);
    expect(frame().style.transform).toBe('rotate(55deg)');
    expect(rotation(part.id)).toBe(0);
    expect(canUndo).toBe(false);
    letGo();
    expect(rotation(part.id)).toBe(90);
    expect(canUndo).toBe(true);
  });

  it.each([
    ['snaps to the nearest quarter', [0, 30, 60], 90],
    ['goes back when let go less than an eighth round', [0, 30], 0],
    ['turns anticlockwise', [0, -50, -100], 270],
    ['keeps counting past half a turn', [0, 90, 170, -170, -100], 270],
    ['turns all the way round', [0, 90, 180, -90, -10], 0],
  ] as const)('%s', (_name, path, expected) => {
    const part = make('resistor');
    onCanvas([part], [part]);
    drag(path[0], ...path.slice(1));
    letGo();
    expect(rotation(part.id)).toBe(expected);
    expect(canUndo).toBe(expected !== 0);
  });

  it('keeps the part selected: the click a drag ends in, off the part, never reaches the canvas', async () => {
    const part = make('resistor');
    onCanvas([part], [part]);
    const canvasClicks = vi.fn();
    document.addEventListener('click', canvasClicks);
    drag(0, 50, 100);
    letGo();
    fireEvent.click(document.body);
    expect(canvasClicks).not.toHaveBeenCalled();
    // Only that one: a later click is the player's own
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    fireEvent.click(document.body);
    expect(canvasClicks).toHaveBeenCalledTimes(1);
    document.removeEventListener('click', canvasClicks);
    expect(screen.getByTestId('selection-outline')).toBeTruthy();
  });

  it('takes a click for a quarter turn clockwise', () => {
    const part = make('resistor');
    onCanvas([part], [part]);
    fireEvent.pointerDown(handle(), { button: 0, clientX: 10, clientY: -10 });
    fireEvent.pointerMove(window, { clientX: 11, clientY: -10 });
    letGo();
    expect(rotation(part.id)).toBe(90);
    expect(frame().style.transform).toBe('');
  });

  it('puts the part back on Escape', () => {
    const part = make('resistor');
    onCanvas([part], [part]);
    drag(0, 40, 80);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(frame().style.transform).toBe('');
    // Moving on does nothing more, and letting go keeps the part selected
    fireEvent.pointerMove(window, at(120));
    expect(frame().style.transform).toBe('');
    const canvasClicks = vi.fn();
    document.addEventListener('click', canvasClicks);
    letGo();
    fireEvent.click(document.body);
    document.removeEventListener('click', canvasClicks);
    expect(canvasClicks).not.toHaveBeenCalled();
    expect(rotation(part.id)).toBe(0);
    expect(canUndo).toBe(false);
  });

  it('is offered only while one part is selected', () => {
    const a = make('resistor'), b = make('capacitor', 100);
    onCanvas([a, b], [a, b]);
    expect(screen.getAllByTestId('selection-outline')).toHaveLength(2);
    expect(screen.queryByTestId('rotate-handle')).toBeNull();
  });
});

describe('naming a part', () => {
  it('starts with one click on the offer of a name', () => {
    const part = make('resistor');
    onCanvas([part], [part]);
    fireEvent.click(screen.getByText(NAME_PLACEHOLDER));
    const box = screen.getByPlaceholderText('name');
    fireEvent.change(box, { target: { value: 'BRAKE' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(circuit.getComponent(part.id)!.label).toBe('BRAKE');
  });

  it('renames with a double-click on the name, and a single click does not', () => {
    const part = { ...make('resistor'), label: 'BRAKE' };
    onCanvas([part], []);
    fireEvent.click(screen.getByText('BRAKE'));
    expect(screen.queryByPlaceholderText('name')).toBeNull();
    fireEvent.doubleClick(screen.getByText('BRAKE'));
    const box = screen.getByPlaceholderText('name');
    fireEvent.change(box, { target: { value: 'STOP' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(circuit.getComponent(part.id)!.label).toBe('STOP');
  });
});
