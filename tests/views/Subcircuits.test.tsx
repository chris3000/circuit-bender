/**
 * Components the player makes, as the app shows them: made from selected
 * parts in the inspector, named and described there, opened and closed with
 * the bar above the canvas, cloned, and kept on the shelf.
 */
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { ComponentDrawer } from '@/views/ComponentDrawer/ComponentDrawer';
import { ReplaceGuard } from '@/views/ReplaceGuard';
import { PartExamplesProvider } from '@/views/PartExamples/PartExamplesContext';
import { PartCard } from '@/views/PartExamples/PartCard';
import { Inspector } from '@/views/Inspector/Inspector';
import { EditingBar } from '@/views/Subcircuits/EditingBar';
import { Circuit } from '@/models/Circuit';
import { portedOscillator } from '@/examples/parts/basics';
import { clearLibrary, getSubcircuit, isSubcircuitType, listSubcircuits } from '@/subcircuits/library';
import { ALL_PARTS } from './allParts';

/** What is on the canvas, written out for the test to read; and the parts to select. */
function Canvas({ select }: { select: string[] }) {
  const { circuit, setSelection } = useCircuit();
  useEffect(() => setSelection(select as never, []), [setSelection, select]);
  return <output data-testid="canvas">{circuit.getComponents().map((c) => (isSubcircuitType(c.type) ? 'component' : c.type)).join(',')}</output>;
}

function setUp() {
  const example = portedOscillator();
  let circuit = new Circuit('Ports');
  for (const c of example.components) circuit = circuit.addComponent(c);
  for (const w of example.connections) circuit = circuit.addConnection(w);
  const select = example.inside.map((p) => p.id);
  render(
    <CircuitProvider initial={{ circuit, dirty: false }}>
      <ReplaceGuard>
        <PartExamplesProvider>
          <ComponentDrawer />
          <EditingBar />
          <Canvas select={select} />
          <Inspector viewMode="schematic" onDeleteComponents={vi.fn()} />
          <PartCard />
        </PartExamplesProvider>
      </ReplaceGuard>
    </CircuitProvider>,
  );
  return example;
}

const canvas = () => screen.getByTestId('canvas').textContent!.split(',');
const madeShelf = () => screen.getByTestId('shelf-section-made');

describe('components the player makes', () => {
  beforeEach(() => {
    const registry = ComponentRegistry.getInstance();
    registry.clear();
    for (const definition of ALL_PARTS) registry.register(definition);
  });
  // Unmounted first: clearing the library is heard by whatever still shows it
  afterEach(() => { cleanup(); clearLibrary(); });

  it('Make a component puts the selected parts inside one, which goes on the shelf', () => {
    setUp();
    expect(screen.getByTestId('inspector')).toHaveTextContent('7 parts');
    fireEvent.click(screen.getByTestId('make-component'));
    expect(canvas().sort()).toEqual(['audio-output', 'component', 'ground', 'power', 'switch']);
    expect(screen.getByTestId('inspector')).toHaveTextContent('Component name');
    expect(within(madeShelf()).getByText('Component')).toBeInTheDocument();
    expect(within(madeShelf()).getByText('0 in, 1 out, power')).toBeInTheDocument();
  });

  it('is named and described in the inspector, for every one of it', () => {
    setUp();
    fireEvent.click(screen.getByTestId('make-component'));
    const name = screen.getByLabelText('Component name');
    fireEvent.change(name, { target: { value: 'Tone' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    const description = screen.getByTestId('component-description');
    fireEvent.change(description, { target: { value: 'A square wave' } });
    fireEvent.blur(description);
    const [sub] = listSubcircuits();
    expect(sub).toMatchObject({ name: 'Tone', description: 'A square wave' });
    expect(within(madeShelf()).getByText('Tone')).toBeInTheDocument();
    expect(screen.getByTestId('component-shared')).toHaveTextContent('Changing it changes every one, in every circuit.');
  });

  it('Open shows its inside with the bar above, which is not on the shelf meanwhile; Done comes back', () => {
    setUp();
    fireEvent.click(screen.getByTestId('make-component'));
    fireEvent.click(screen.getByTestId('component-open'));
    expect(screen.getByTestId('editing-bar')).toHaveTextContent('Ports › Component');
    expect(canvas()).toContain('cd40106');
    expect(canvas()).not.toContain('component');
    // It cannot go inside itself, so it is not offered
    expect(within(madeShelf()).queryByText('Component')).toBeNull();
    fireEvent.click(screen.getByTestId('editing-done'));
    expect(screen.queryByTestId('editing-bar')).toBeNull();
    expect(canvas()).toContain('component');
    expect(within(madeShelf()).getByText('Component')).toBeInTheDocument();
  });

  it('Clone makes this one a component of its own', () => {
    setUp();
    fireEvent.click(screen.getByTestId('make-component'));
    const original = listSubcircuits()[0];
    fireEvent.click(screen.getByTestId('component-clone'));
    expect(listSubcircuits().map((s) => s.name)).toEqual(['Component', 'Component copy']);
    expect(screen.getByLabelText('Component name')).toHaveValue('Component copy');
    // Renaming the clone leaves the original as it was
    const name = screen.getByLabelText('Component name');
    fireEvent.change(name, { target: { value: 'Mine' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    expect(getSubcircuit(original.id)!.name).toBe('Component');
  });

  it('its card on the shelf shows what is inside, and can take it off the shelf', () => {
    setUp();
    fireEvent.click(screen.getByTestId('make-component'));
    fireEvent.click(within(madeShelf()).getByText('Component'));
    expect(screen.getByTestId('part-card')).toHaveTextContent('Inside');
    fireEvent.click(screen.getByTestId('part-card-remove'));
    expect(within(madeShelf()).queryByText('Component')).toBeNull();
    // Where it is used it carries on, and can be put back
    expect(canvas()).toContain('component');
    fireEvent.click(screen.getByText('Put it back'));
    expect(within(madeShelf()).getByText('Component')).toBeInTheDocument();
  });
});
