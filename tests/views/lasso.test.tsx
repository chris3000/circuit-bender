/**
 * Lasso selection, as in Blender: Ctrl + drag on the empty canvas draws a
 * loop, and what it closes round is added to the selection (with Shift too,
 * taken away). A part counts when its middle is in the loop, a wire when all
 * of it is.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { ReactFlowProvider } from 'reactflow';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { Circuit } from '@/models/Circuit';
import { connect, place } from '@/examples/circuits';
import { Lasso } from '@/views/CircuitCanvas/Lasso';
import { afterLasso, insideLoop, lassoed, loopArea } from '@/views/CircuitCanvas/lassoLoop';
import type { WireRoutes } from '@/views/CircuitCanvas/routing/useWireRoutes';
import type { RoutedWire } from '@/views/CircuitCanvas/routing/router';
import type { Component, ComponentId, Connection, Position2D } from '@/types/circuit';
import { ALL_PARTS } from './allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(cleanup);

const square = (x0: number, y0: number, x1: number, y1: number): Position2D[] =>
  [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const route = (...points: Position2D[]) => ({ points, dots: [] }) as unknown as RoutedWire;

describe('a loop', () => {
  // An L: the corner at (50, 50) to (100, 100) is outside it
  const ell = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 50 }, { x: 100, y: 100 }, { x: 0, y: 100 }];

  it('closes itself, whatever shape it is drawn', () => {
    expect(insideLoop({ x: 25, y: 75 }, ell)).toBe(true);
    expect(insideLoop({ x: 75, y: 75 }, ell)).toBe(true);
    expect(insideLoop({ x: 75, y: 25 }, ell)).toBe(false);
    expect(insideLoop({ x: 150, y: 75 }, ell)).toBe(false);
    expect(loopArea(ell)).toBe(7500);
    expect(loopArea([...ell].reverse())).toBe(7500);
  });

  it('takes in parts by their middle, and wires only whole', () => {
    const parts = [{ id: 'a', position: { x: 25, y: 75 } }, { id: 'b', position: { x: 75, y: 25 } }, { id: 'c', position: { x: 90, y: 90 } }];
    const routes: WireRoutes = new Map([
      ['in', route({ x: 20, y: 70 }, { x: 90, y: 70 }, { x: 90, y: 90 })],
      ['out', route({ x: 25, y: 75 }, { x: 75, y: 25 })],
    ]);
    expect(lassoed(ell, parts, routes)).toEqual({ components: ['a', 'c'], connections: ['in'] });
    expect(lassoed(ell.slice(0, 2), parts, routes)).toEqual({ components: [], connections: [] });
  });

  it('adds to the selection, or takes from it', () => {
    expect(afterLasso(['a', 'b'], ['b', 'c'], 'add')).toEqual(['a', 'b', 'c']);
    expect(afterLasso(['a', 'b'], ['b', 'c'], 'remove')).toEqual(['a']);
  });
});

describe('drawing a loop on the canvas', () => {
  let state: ReturnType<typeof useCircuit>;
  // Parts at (0, 0), (200, 0) and (400, 0), the first two wired; the canvas is unmoved, so it is drawn where it is
  let wire: Connection;
  let routes: WireRoutes;

  function Canvas() {
    state = useCircuit();
    const surface = useRef<HTMLDivElement>(null);
    return (
      <div ref={surface} data-testid="surface">
        <div className="react-flow__pane" data-testid="pane" />
        <div data-testid="part" />
        <Lasso surface={surface} routes={routes} enabled viewMode="schematic" />
      </div>
    );
  }

  function show(selected: string[] = []) {
    const a = { ...place('resistor', 0, 0), id: 'a' as ComponentId };
    const b = { ...place('capacitor', 200, 0), id: 'b' as ComponentId };
    const c = { ...place('led', 400, 0), id: 'c' as ComponentId };
    wire = connect(a, 1, b, 0);
    routes = new Map([[wire.id, route({ x: 40, y: 0 }, { x: 160, y: 0 })]]);
    let circuit = new Circuit('Test');
    for (const part of [a, b, c] as Component[]) circuit = circuit.addComponent(part);
    render(
      <CircuitProvider initial={{ circuit: circuit.addConnection(wire), dirty: false }}>
        <ReactFlowProvider><Canvas /></ReactFlowProvider>
      </CircuitProvider>,
    );
    act(() => state.setSelection(selected as ComponentId[], []));
  }

  /** Press on `on` with the keys given, go round the points, and let go. */
  function draw(points: Position2D[], keys: { ctrlKey?: boolean; shiftKey?: boolean; button?: number } = { ctrlKey: true }, on = 'pane') {
    const [first, ...rest] = points;
    fireEvent.pointerDown(screen.getByTestId(on), { button: 0, ...keys, clientX: first.x, clientY: first.y });
    for (const p of rest) fireEvent.pointerMove(window, { clientX: p.x, clientY: p.y });
    return () => fireEvent.pointerUp(window, { button: keys.button ?? 0 });
  }
  const round = (x0: number, x1: number) => square(x0, -50, x1, 50);

  it('Ctrl + drag adds what it closes round to the selection, wires that lie in it too', () => {
    show(['c']);
    const letGo = draw(round(-50, 250));
    expect(screen.getByTestId('lasso')).toHaveAttribute('data-mode', 'add');
    letGo();
    expect(screen.queryByTestId('lasso')).toBeNull();
    expect(state.selectedComponents).toEqual(['c', 'a', 'b']);
    expect(state.selectedConnections).toEqual([wire.id]);
  });

  it('with Shift as well takes it away', () => {
    show(['a', 'b', 'c']);
    draw(round(150, 450), { ctrlKey: true, shiftKey: true })();
    expect(state.selectedComponents).toEqual(['a']);
  });

  it('works with the right button too, and keeps the browser\'s menu away', () => {
    show();
    draw(round(-50, 50), { ctrlKey: true, button: 2 })();
    expect(state.selectedComponents).toEqual(['a']);
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, ctrlKey: true });
    screen.getByTestId('pane').dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it('keeps what it selected when the click that ends the drag reaches the canvas', async () => {
    show();
    draw(round(-50, 50))();
    const canvasClicks = vi.fn();
    document.addEventListener('click', canvasClicks);
    fireEvent.click(screen.getByTestId('pane'));
    document.removeEventListener('click', canvasClicks);
    expect(canvasClicks).not.toHaveBeenCalled();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  });

  it('changes nothing on Escape, on a click, without Ctrl, or from a part', async () => {
    show(['c']);
    const letGo = draw(round(-50, 250));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('lasso')).toBeNull();
    letGo();
    draw([{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 4, y: 0 }])();
    draw(round(-50, 250), {})();
    expect(screen.queryByTestId('lasso')).toBeNull();
    draw(round(-50, 250), { ctrlKey: true }, 'part')();
    expect(state.selectedComponents).toEqual(['c']);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  });
});
