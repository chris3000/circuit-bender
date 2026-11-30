/**
 * The address bar and the canvas kept in step: an address opens what it
 * names (asking first about unsaved work), and what is on the canvas sets
 * the address.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { Circuit } from '@/models/Circuit';
import { place } from '@/examples/circuits';
import { builtInComponents } from '@/examples/components';
import { adoptSubcircuits, clearLibrary } from '@/subcircuits/library';
import { StorageManager } from '@/storage/StorageManager';
import { ReplaceGuard, useReplaceCircuit } from '@/views/ReplaceGuard';
import { RouteSync } from '@/routing/RouteSync';
import { navigate, useLocationPath } from '@/routing/location';
import { exampleBySlug, parseRoute } from '@/routing/routes';
import { openExample } from '@/routing/openExample';
import { ALL_PARTS } from '../views/allParts';
import { installMemoryHistory } from './memoryHistory';

let state: ReturnType<typeof useCircuit>;
let replace: ReturnType<typeof useReplaceCircuit>;
function Harness() {
  state = useCircuit();
  replace = useReplaceCircuit();
  return <RouteSync route={parseRoute(useLocationPath())} />;
}

/** The app at `path`, with `circuit` on the canvas as the last visit left it. */
function visit(path: string, circuit = new Circuit('Untitled').addComponent(place('resistor', 0, 0)), dirty = false) {
  window.history.replaceState(null, '', path);
  render(
    <CircuitProvider initial={{ circuit, dirty }}>
      <ReplaceGuard><Harness /></ReplaceGuard>
    </CircuitProvider>,
  );
}
const at = () => window.location.pathname;
const go = (path: string) => act(() => navigate(path));
const back = () => act(() => window.history.back());

describe('addresses and the canvas', () => {
  beforeEach(() => {
    const registry = ComponentRegistry.getInstance();
    registry.clear();
    for (const definition of ALL_PARTS) registry.register(definition);
    localStorage.clear();
    clearLibrary();
    adoptSubcircuits(builtInComponents());
    installMemoryHistory();
  });
  afterEach(() => { cleanup(); document.title = ''; });

  it('an example\'s address opens it, and the tab is named after it', () => {
    visit('/example/low-drone');
    expect(state.circuit.name).toBe('Low Drone');
    expect(at()).toBe('/example/low-drone');
    expect(document.title).toBe('Low Drone · Circuit Bender');
  });

  it('the work on the bench goes to its own address: the workbench, until it is saved', () => {
    visit('/workbench');
    expect(at()).toBe('/workbench');
    const saved = state.circuit.withName('Kept');
    act(() => { new StorageManager().saveCircuit(saved); state.markSaved(saved); });
    expect(at()).toBe(`/project/${saved.id}`);
    // Saving does not add a step to Back
    expect(window.history.length).toBe(1);
  });

  it('a saved project opens at its address; one this browser lacks is said so', () => {
    const kept = new Circuit('Kept').addComponent(place('capacitor', 0, 0));
    new StorageManager().saveCircuit(kept);
    visit(`/project/${kept.id}`);
    expect(state.circuit.id).toBe(kept.id);
    go('/project/missing');
    expect(screen.getByTestId('route-missing')).toHaveTextContent('no saved project at that address');
    expect(at()).toBe(`/project/${kept.id}`);
  });

  it('a component\'s address opens its inside; leaving it changes the address, and Back opens it again', () => {
    visit('/workbench');
    go('/component/sc_vco');
    expect(state.editing).toEqual(['sc_vco']);
    expect(document.title).toBe('VCO · Circuit Bender');
    act(() => state.leaveComponent());
    expect(at()).toBe('/workbench');
    back();
    expect(at()).toBe('/component/sc_vco');
    expect(state.editing).toEqual(['sc_vco']);
    go('/component/sc_nobody');
    expect(screen.getByTestId('route-missing')).toHaveTextContent('no component at that address');
  });

  it('an example opened from the menu is a new step in the history', () => {
    visit('/workbench');
    act(() => openExample(exampleBySlug('high-chirp')!, replace));
    expect(at()).toBe('/example/high-chirp');
    expect(window.history.length).toBe(2);
    back();
    // The work that was on the bench was not kept anywhere: the bench stays as it is, and the address with it
    expect(state.circuit.name).toBe('High Chirp');
    expect(at()).toBe('/example/high-chirp');
  });

  it('asks before an address replaces unsaved work, and keeping the work keeps its address', () => {
    visit('/workbench', undefined, true);
    go('/example/led-blinker');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Keep editing'));
    expect(state.circuit.name).toBe('Untitled');
    expect(at()).toBe('/workbench');
    go('/example/led-blinker');
    fireEvent.click(screen.getByText('Discard and open'));
    expect(state.circuit.name).toBe('LED Blinker');
    expect(at()).toBe('/example/led-blinker');
  });

  it('keeps the example\'s address over a reload, and a saved copy is a project, not the example', () => {
    visit('/example/low-drone');
    const opened = state.circuit;
    cleanup();
    visit('/example/low-drone', opened);
    expect(state.circuit).toBe(opened);
    act(() => { new StorageManager().saveCircuit(opened); state.markSaved(opened); });
    expect(at()).toBe(`/project/${opened.id}`);
    // The example's own address opens it afresh
    go('/example/low-drone');
    expect(state.circuit.id).not.toBe(opened.id);
    expect(at()).toBe('/example/low-drone');
  });

  it('leaves the address alone on the front page', () => {
    visit('/');
    expect(at()).toBe('/');
    expect(document.title).toBe('Circuit Bender');
  });
});
