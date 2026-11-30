/**
 * The ports a component is made with (input, output and power: one part in
 * three kinds, each its own tile on the shelf and offered for the others),
 * and the shelf's sections for components: built in, the player's own, and
 * the ports.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { portDefinition } from '@/components/definitions/Port';
import { Circuit } from '@/models/Circuit';
import { connect, ground, resistor } from '@/examples/circuits';
import { builtInComponents, VCO_ID, WHITE_NOISE_ID } from '@/examples/components';
import { createComponentFromDefinition } from '@/utils/componentFactory';
import { replacePart } from '@/utils/circuitEdits';
import { adoptSubcircuits, clearLibrary, saveSubcircuit, subcircuitType, type StoredPart, type Subcircuit } from '@/subcircuits/library';
import { buildCatalog, groupItems, replacementsFor, resolveItem, searchCatalog } from '@/views/ComponentDrawer/catalog';
import { partTitle } from '@/views/ReplacePart/partTitle';
import type { Component, ComponentId } from '@/types/circuit';
import { ALL_PARTS } from '../views/allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(() => clearLibrary());

const registry = () => ComponentRegistry.getInstance();
const SIDE = { input: 0, output: 1, power: 2 };
const named = (id: string, part: Component): Component => ({ ...part, id: id as ComponentId });
const port = (side: keyof typeof SIDE, id: string, x = 0, y = 0): Component =>
  ({ ...createComponentFromDefinition(portDefinition, { x, y }, { side: SIDE[side] }), id: id as ComponentId });

describe('the ports on the shelf', () => {
  it('are three tiles, one of each kind, in a section of their own', () => {
    const sections = groupItems(buildCatalog(registry().listAll()));
    const ports = sections.find((s) => s.category === 'port')!;
    expect(ports.label).toBe('Component ports');
    const items = ports.blocks.flatMap((b) => b.items);
    expect(items.map((i) => i.key)).toEqual(['port#input', 'port#output', 'port#power']);
    expect(items.map((i) => i.title)).toEqual(['Input port', 'Output port', 'Power port']);
    expect(items.map((i) => i.parameters.side)).toEqual([0, 1, 2]);
  });

  it('are remembered among the recent parts, and found by what they carry', () => {
    const definitions = registry().listAll();
    expect(resolveItem('port#output', definitions)?.title).toBe('Output port');
    expect(resolveItem('port#sideways', definitions)).toBeNull();
    const catalog = buildCatalog(definitions);
    expect(searchCatalog(catalog, 'port').map((i) => i.key)).toEqual(['port#input', 'port#output', 'port#power']);
    // Ground is never a port: the ground symbol is what is found
    expect(searchCatalog(catalog, 'ground').map((i) => i.key)).toEqual(['ground']);
    expect(searchCatalog(catalog, 'output port').map((i) => i.key)).toEqual(['port#output']);
  });

  it('each face the inside of the component as they are put down', () => {
    expect(['input', 'output', 'power'].map((side) => port(side as keyof typeof SIDE, side).rotation)).toEqual([0, 180, 90]);
  });
});

describe('swapping one kind of port for another', () => {
  const circuitWith = (part: Component) => new Circuit('test').addComponent(part);

  it('offers the other two kinds', () => {
    const { values, similar } = replacementsFor(port('input', 'p'), registry().listAll());
    expect(values).toEqual([]);
    expect(similar.map((i) => i.key)).toEqual(['port#output', 'port#power']);
  });

  it('names a port by its kind in the picker', () => {
    expect(partTitle(port('power', 'p'))).toBe('Power port');
    expect(partTitle({ ...port('output', 'p'), label: 'OUT' })).toBe('OUT (Output port)');
  });

  it('turns it to face the inside, keeping any turn the player gave it, its name and its wire', () => {
    const input = { ...port('input', 'p'), label: 'CV' };
    const r = named('r', resistor(1000, 100, 0));
    let circuit = circuitWith(input).addComponent(r).addConnection(connect(input, 0, r, 0));
    circuit = replacePart(circuit, input.id, portDefinition, { side: SIDE.output }).circuit;
    const output = circuit.getComponent(input.id)!;
    expect([output.parameters.side, output.rotation, output.label]).toEqual([1, 180, 'CV']);
    expect(circuit.getConnections()).toHaveLength(1);
    // Turned a quarter more than a power port usually is: the input it becomes is turned a quarter more than usual too
    const turned = { ...port('power', 'q'), rotation: 180 };
    const swapped = replacePart(circuitWith(turned), turned.id, portDefinition, { side: SIDE.input }).circuit.getComponent(turned.id)!;
    expect(swapped.rotation).toBe(90);
  });
});

/** A component of the player's own: a resistor from its POWER port to ground. */
function load(): Subcircuit {
  const r = named('r', resistor(1000, 100, 100, 90));
  const parts: Component[] = [port('power', 'pw', 100, 0), r, named('earth', ground(100, 200))];
  const stored: StoredPart[] = parts.map(({ state: _state, ...kept }) => { void _state; return kept; });
  return {
    id: 'sc_load', name: 'Load', description: '', components: stored,
    connections: [connect(parts[0], 0, r, 0), connect(r, 1, parts[2], 0)],
    created: '', modified: '',
  };
}

describe('the shelf sections for components', () => {
  const sections = () => groupItems(buildCatalog(registry().listAll()), { empty: true });
  const section = (category: string) => sections().find((s) => s.category === category);

  it('come after the parts: built in, the player\'s own, then the ports', () => {
    adoptSubcircuits(builtInComponents());
    expect(sections().map((s) => s.category).slice(-3)).toEqual(['builtin', 'made', 'port']);
    expect(section('builtin')!.label).toBe('Built-in components');
    expect(section('made')!.label).toBe('Your components');
  });

  it('keep White Noise and the VCO apart from the player\'s components', () => {
    adoptSubcircuits(builtInComponents());
    saveSubcircuit(load());
    expect(section('builtin')!.blocks.flatMap((b) => b.items).map((i) => i.key))
      .toEqual([subcircuitType(WHITE_NOISE_ID), subcircuitType(VCO_ID)]);
    expect(section('made')!.blocks.flatMap((b) => b.items).map((i) => i.key)).toEqual([subcircuitType('sc_load')]);
  });

  it('say how to make a component while the player has none', () => {
    expect(section('made')!.count).toBe(0);
    expect(section('made')!.hint).toMatch(/Make a component/);
    // Not in a search: only what matches is shown there
    expect(groupItems(searchCatalog(buildCatalog(registry().listAll()), 'port')).map((s) => s.category)).toEqual(['port']);
  });
});
