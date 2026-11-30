/**
 * Components the player makes: made from a selection, kept in the library,
 * opened up for the simulation, and followed by every instance when they
 * change.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { Circuit } from '@/models/Circuit';
import { Work } from '@/classes/Work';
import { CD40106, POWER, reading } from '@/classes/kit';
import { connect, ground, place, resistor } from '@/examples/circuits';
import { portedOscillator } from '@/examples/parts/basics';
import { exportCircuitFile, importCircuitFile } from '@/storage/serializer';
import { serializeCircuit } from '@/utils/serializeCircuit';
import type { Component, ComponentId } from '@/types/circuit';
import {
  clearLibrary, duplicateSubcircuit, fitsInside, getSubcircuit, listSubcircuits, saveSubcircuit, setSubcircuitRemoved,
  subcircuitType, subscribeLibrary, updateSubcircuit, usedSubcircuits, type Subcircuit,
} from '@/subcircuits/library';
import { outline, portPinId } from '@/subcircuits/definition';
import { expandCircuit, outermost } from '@/subcircuits/expand';
import { refreshInstances, switchInstance } from '@/subcircuits/instances';
import { makeComponent } from '@/subcircuits/make';
import { SUBCIRCUIT_OUTLINE } from '@/simulation/models/JoinModel';
import { ALL_PARTS } from '../views/allParts';

beforeAll(() => {
  const registry = ComponentRegistry.getInstance();
  registry.clear();
  for (const definition of ALL_PARTS) registry.register(definition);
});
afterEach(() => clearLibrary());

function circuitOf(components: Component[], connections: ReturnType<typeof connect>[]): Circuit {
  let circuit = new Circuit('test');
  for (const c of components) circuit = circuit.addComponent(c);
  for (const w of connections) circuit = circuit.addConnection(w);
  return circuit;
}

let made = 0;
/** Make a component of `ids` and keep it in the library, as the inspector does. */
function make(circuit: Circuit, ids: string[], name?: string) {
  made += 1;
  const result = makeComponent(circuit, ids, { id: `sc_test${made}`, name: name ?? `Made ${made}` })!;
  saveSubcircuit(result.subcircuit);
  return result;
}

const legsOf = (part: Component) => part.pins.map((p) => `${p.label}:${p.type}`);
const wiredTo = (circuit: Circuit, id: string) => circuit.getConnections().filter((w) => w.from.componentId === id || w.to.componentId === id);

/** The pitch at the Audio Out. */
function pitch(circuit: Circuit): number {
  const out = circuit.getComponents().find((c) => c.type === 'audio-output')!;
  return reading(new Work(circuit).bench({ seconds: 0.05, watch: [[out, 0]] }), out, 0).hertz as number;
}

describe('a component made from the port example', () => {
  const build = () => {
    const example = portedOscillator();
    return { example, circuit: circuitOf(example.components, example.connections) };
  };

  it('has the two ports for legs, power along the top and the output on the right', () => {
    const { example, circuit } = build();
    const { instance, subcircuit, circuit: after } = make(circuit, example.inside.map((p) => p.id), 'Tone');
    expect(legsOf(instance)).toEqual(['OUT:output', 'POWER:power']);
    const out = instance.pins.find((p) => p.label === 'OUT')!, power = instance.pins.find((p) => p.label === 'POWER')!;
    expect(out.position.x).toBeGreaterThan(0);
    expect(power.position.y).toBeLessThan(out.position.y);
    expect(subcircuit.components).toHaveLength(example.inside.length);
    // What was outside stays, wired to the legs
    expect(after.getComponents().map((c) => c.type).sort()).toEqual(['audio-output', 'ground', 'power', subcircuitType(subcircuit.id), 'switch'].sort());
    expect(wiredTo(after, instance.id)).toHaveLength(2);
  });

  it('plays the same note as the parts did', () => {
    const { example, circuit } = build();
    const before = pitch(circuit);
    expect(before).toBeGreaterThan(100);
    const { circuit: after } = make(circuit, example.inside.map((p) => p.id));
    expect(pitch(after)).toBeCloseTo(before, -1);
  });

  it('opens up for the simulation: its parts under its own id, its outline, and each leg joined to its port', () => {
    const { example, circuit } = build();
    const { circuit: after, instance } = make(circuit, example.inside.map((p) => p.id));
    const open = expandCircuit(after);
    const outlineOf = open.getComponent(instance.id)!;
    expect(outlineOf.type).toBe(SUBCIRCUIT_OUTLINE);
    expect(open.getComponent(`${instance.id}/${example.power.id}` as ComponentId)?.type).toBe('port');
    expect(open.getComponents().filter((c) => outermost(c.id) === instance.id)).toHaveLength(example.inside.length + 1);
    const legs = open.getConnections().filter((w) => w.from.componentId === instance.id && w.id.includes('leg:'));
    expect(legs.map((w) => w.to.componentId).sort()).toEqual([`${instance.id}/${example.out.id}`, `${instance.id}/${example.power.id}`].sort());
    // A circuit without components is not copied
    const plain = circuitOf([resistor(1000, 0, 0)], []);
    expect(expandCircuit(plain)).toBe(plain);
    expect(serializeCircuit(after).components.some((c) => c.type === 'cd40106' && c.id.startsWith(`${instance.id}/`))).toBe(true);
  });
});

describe('making a component', () => {
  /** The oscillator of the examples, with no ports: the chip, its resistor and its capacitor. */
  function tone() {
    const chip = place('cd40106', 500, 260);
    const supply = place('power', 380, 100);
    const supplyGround = ground(380, 200);
    const chipGround = ground(580, 140);
    const timing = resistor(100e3, 500, 400);
    const tank = place('capacitor', 320, 300, { rotation: 90, parameters: { capacitance: 22e-9, value: '22nF' } });
    const tankGround = ground(320, 400);
    const out = place('audio-output', 740, 270);
    const circuit = circuitOf([supply, supplyGround, chipGround, chip, timing, tank, tankGround, out], [
      connect(supply, POWER.MINUS, supplyGround, 0),
      connect(supply, POWER.PLUS, chip, CD40106.VDD),
      connect(chip, CD40106.VSS, chipGround, 0),
      connect(timing, 0, chip, CD40106.A[0]),
      connect(timing, 1, chip, CD40106.Y[0]),
      connect(tank, 0, chip, CD40106.A[0]),
      connect(tank, 1, tankGround, 0),
      connect(chip, CD40106.Y[0], out, 0),
    ]);
    return { circuit, chip, supply, timing, tank, tankGround, chipGround, out };
  }

  it('makes a port of each point a wire leaves from, guessing its side', () => {
    const t = tone();
    const { instance, subcircuit, circuit } = make(t.circuit, [t.chip.id, t.timing.id, t.tank.id, t.tankGround.id, t.chipGround.id]);
    // The supply comes in as power, the chip's output leaves as an output
    expect(legsOf(instance)).toEqual(['OUT:output', 'POWER:power']);
    const ports = subcircuit.components.filter((c) => c.type === 'port');
    expect(ports.map((p) => p.label).sort()).toEqual(['OUT', 'POWER']);
    expect(pitch(circuit)).toBeCloseTo(pitch(t.circuit), -1);
  });

  it('gives a point many wires leave from one port, and an input one too', () => {
    const t = tone();
    // The chip alone: its input, its output (to the resistor and the Audio Out), and its supply
    const { instance, circuit, subcircuit } = make(t.circuit, [t.chip.id]);
    expect(legsOf(instance).sort()).toEqual(['IN:input', 'OUT:output', 'POWER:power']);
    const out = instance.pins.find((p) => p.label === 'OUT')!;
    expect(circuit.getConnections().filter((w) => w.from.pinId === out.id || w.to.pinId === out.id)).toHaveLength(2);
    // Its ground went inside as a ground symbol of its own, not a port
    expect(subcircuit.components.filter((c) => c.type === 'ground')).toHaveLength(1);
    expect(pitch(circuit)).toBeCloseTo(pitch(t.circuit), -1);
  });

  it('keeps grounded what was grounded only through the selection', () => {
    // An LED loop with one ground symbol for both the LED and the supply
    const supply = place('power', 100, 100);
    const r = resistor(1000, 200, 60);
    const led = place('led', 300, 100);
    const g = ground(200, 200);
    const circuit = circuitOf([supply, r, led, g], [
      connect(supply, POWER.PLUS, r, 0), connect(r, 1, led, 0), connect(led, 1, g, 0), connect(supply, POWER.MINUS, g, 0),
    ]);
    const amps = (c: Circuit) => new Work(c).run().amps(c.getComponents().find((p) => p.type === 'led')?.id ?? '');
    const lit = amps(circuit);
    expect(lit).toBeGreaterThan(5e-3);
    const { circuit: after } = make(circuit, [led.id, g.id]);
    // The supply's − lost its ground symbol to the component: it gets one of its own
    expect(after.getComponents().filter((c) => c.type === 'ground')).toHaveLength(1);
    const open = expandCircuit(after);
    const inner = open.getComponents().find((c) => c.type === 'led')!;
    expect(new Work(open).run().amps(inner.id)).toBeCloseTo(lit, 5);
  });

  it('uses a port the player put there, and keeps a port with nothing outside', () => {
    const example = portedOscillator();
    const c = circuitOf(example.components, example.connections);
    // Take the wire off OUT outside: OUT is still a leg, with nothing on it
    const sound = example.components.find((p) => p.type === 'switch')!;
    const outside = c.getConnections().find((w) => w.from.componentId === example.out.id && w.to.componentId === sound.id)!;
    const { instance, circuit: after } = make(c.removeConnection(outside.id), example.inside.map((p) => p.id));
    expect(legsOf(instance)).toEqual(['OUT:output', 'POWER:power']);
    expect(wiredTo(after, instance.id)).toHaveLength(1);
  });

  it('makes nothing of nothing', () => {
    expect(makeComponent(tone().circuit, ['nope'], { id: 'x', name: 'x' })).toBeNull();
  });
});

describe('the box', () => {
  const port = (id: string, side: number, x: number, y: number, label?: string) =>
    ({ ...place('port', x, y, { label, parameters: { side } }), id: id as ComponentId });

  it('puts inputs down the left and outputs down the right, in the order they are drawn, and power along the top', () => {
    const { pins, width, height } = outline({
      name: 'Sine', components: [port('b', 0, 0, 200, 'AMP'), port('a', 0, 0, 100, 'FREQ'), port('o', 1, 400, 150), port('p', 2, 200, 0, 'POWER')],
    });
    expect(pins.map((p) => p.label)).toEqual(['FREQ', 'AMP', 'OUT', 'POWER']);
    expect(pins.map((p) => p.id)).toEqual([portPinId('a'), portPinId('b'), portPinId('o'), portPinId('p')]);
    const [freq, amp, out, power] = pins;
    expect(freq.position.x).toBe(-width / 2 + 10);
    expect(amp.position.y - freq.position.y).toBe(20);
    expect(out.position.x).toBe(width / 2 - 10);
    expect(power.position.y).toBe(-height / 2 + 10);
    // On the grid, like every part's pins
    for (const pin of pins) expect([Math.abs(pin.position.x % 10), Math.abs(pin.position.y % 10)]).toEqual([0, 0]);
  });

  it('is wide enough for long names', () => {
    const narrow = outline({ name: 'x', components: [port('a', 0, 0, 0, 'IN'), port('b', 1, 100, 0, 'OUT')] });
    const wide = outline({ name: 'x', components: [port('a', 0, 0, 0, 'FREQUENCY IN'), port('b', 1, 100, 0, 'SINE OUTPUT')] });
    expect(narrow.width).toBe(80);
    expect(wide.width).toBeGreaterThan(130);
  });
});

describe('the library', () => {
  function oneMade() {
    const example = portedOscillator();
    const circuit = circuitOf(example.components, example.connections);
    return { example, ...make(circuit, example.inside.map((p) => p.id), 'Tone') };
  }

  it('registers each component as a part, under its own type, and says when it changes', () => {
    let heard = 0;
    const stop = subscribeLibrary(() => { heard += 1; });
    const { subcircuit } = oneMade();
    expect(ComponentRegistry.getInstance().get(subcircuitType(subcircuit.id))?.metadata.name).toBe('Tone');
    updateSubcircuit(subcircuit.id, { name: 'Beep', description: 'A square wave' });
    expect(ComponentRegistry.getInstance().get(subcircuitType(subcircuit.id))?.metadata).toMatchObject({ name: 'Beep', description: 'A square wave' });
    // Saving what is there already is not a change
    const before = heard;
    saveSubcircuit(getSubcircuit(subcircuit.id)!);
    expect(heard).toBe(before);
    stop();
    expect(heard).toBe(2);
  });

  it('is kept in this browser', () => {
    const { subcircuit } = oneMade();
    const kept = JSON.parse(localStorage.getItem('circuit_bender_subcircuits')!) as Subcircuit[];
    expect(kept.map((s) => s.id)).toEqual([subcircuit.id]);
  });

  it('a change reaches the instances: a new port is a new leg, a port taken out takes its wires', () => {
    const { subcircuit, circuit, instance, example } = oneMade();
    // Unchanged: the same circuit
    expect(refreshInstances(circuit)).toBe(circuit);
    // OUT renamed and a new input added
    const extra = { ...place('port', 300, 300, { label: 'SYNC', parameters: { side: 0 } }) };
    const { state: _s, ...stored } = extra;
    void _s;
    updateSubcircuit(subcircuit.id, {
      components: [...subcircuit.components.map((p) => (p.id === example.out.id ? { ...p, label: 'SQUARE' } : p)), stored],
    });
    let next = refreshInstances(circuit);
    expect(legsOf(next.getComponent(instance.id)!)).toEqual(['SYNC:input', 'SQUARE:output', 'POWER:power']);
    expect(wiredTo(next, instance.id)).toHaveLength(2);
    // POWER taken out: its wire to the supply goes too
    updateSubcircuit(subcircuit.id, { components: getSubcircuit(subcircuit.id)!.components.filter((p) => p.id !== example.power.id) });
    next = refreshInstances(next);
    expect(legsOf(next.getComponent(instance.id)!)).toEqual(['SYNC:input', 'SQUARE:output']);
    expect(wiredTo(next, instance.id)).toHaveLength(1);
  });

  it('a clone is a component of its own with the same legs: switched to it, an instance keeps its wires', () => {
    const { subcircuit, circuit, instance } = oneMade();
    const copy = duplicateSubcircuit(subcircuit.id)!;
    expect(copy.id).not.toBe(subcircuit.id);
    expect(copy.name).toBe('Tone copy');
    const switched = switchInstance(circuit, instance.id, subcircuitType(copy.id));
    expect(switched.getComponent(instance.id)!.type).toBe(subcircuitType(copy.id));
    expect(wiredTo(switched, instance.id)).toHaveLength(2);
    // Changing the copy leaves the original as it was
    updateSubcircuit(copy.id, { name: 'Other' });
    expect(getSubcircuit(subcircuit.id)!.name).toBe('Tone');
    expect(pitch(switched)).toBeCloseTo(pitch(circuit), -1);
  });

  it('taken off the shelf, a component still works where it is used, and can be put back', () => {
    const { subcircuit, circuit } = oneMade();
    setSubcircuitRemoved(subcircuit.id, true);
    expect(listSubcircuits()).toHaveLength(0);
    expect(listSubcircuits({ removed: true })).toHaveLength(1);
    expect(pitch(circuit)).toBeGreaterThan(100);
    setSubcircuitRemoved(subcircuit.id, false);
    expect(listSubcircuits()).toHaveLength(1);
  });

  it('knows a component inside another, and will not let one go inside itself', () => {
    const { subcircuit, circuit, instance } = oneMade();
    // A component with the first one inside it
    const outer = make(circuit, [instance.id], 'Outer');
    expect(usedSubcircuits(outer.circuit.getComponents()).map((s) => s.id).sort()).toEqual([subcircuit.id, outer.subcircuit.id].sort());
    expect(fitsInside(subcircuitType(outer.subcircuit.id), [subcircuit.id])).toBe(false);
    expect(fitsInside(subcircuitType(subcircuit.id), [subcircuit.id])).toBe(false);
    expect(fitsInside(subcircuitType(subcircuit.id), [outer.subcircuit.id])).toBe(true);
    expect(fitsInside('resistor', [subcircuit.id])).toBe(true);
    // Nested, it still plays the same note
    expect(pitch(outer.circuit)).toBeCloseTo(pitch(circuit), -1);
  });

  it('a component that ends up inside itself is opened once, not for ever', () => {
    const { subcircuit, circuit, instance } = oneMade();
    const self = { ...instance, id: 'self' as ComponentId };
    const { state: _s, ...stored } = self;
    void _s;
    updateSubcircuit(subcircuit.id, { components: [...subcircuit.components, stored] });
    expect(() => expandCircuit(circuit)).not.toThrow();
  });
});

describe('a component this browser does not have', () => {
  it('is drawn as a box with the legs its instance remembers, and simulates as nothing', () => {
    const example = portedOscillator();
    const { circuit, instance, subcircuit } = make(circuitOf(example.components, example.connections), example.inside.map((p) => p.id));
    clearLibrary();
    expect(refreshInstances(circuit)).toBe(circuit);
    const stand = ComponentRegistry.getInstance().get(subcircuitType(subcircuit.id))!;
    expect(stand.metadata.name).toBe('Missing component');
    expect(stand.pins.map((p) => p.id)).toEqual(instance.pins.map((p) => p.id));
    expect(() => serializeCircuit(circuit)).not.toThrow();
    expect(pitch(circuit)).toBeNull();
  });
});

describe('circuit files', () => {
  it('carry the components they use, which are added to the library on opening', () => {
    const example = portedOscillator();
    const { circuit, subcircuit } = make(circuitOf(example.components, example.connections), example.inside.map((p) => p.id), 'Tone');
    const file = exportCircuitFile(circuit);
    expect(JSON.parse(file).subcircuits.map((s: Subcircuit) => s.id)).toEqual([subcircuit.id]);
    clearLibrary();
    const known = new Set(ALL_PARTS.map((d) => d.type));
    const opened = importCircuitFile(file, known);
    expect(getSubcircuit(subcircuit.id)?.name).toBe('Tone');
    expect(pitch(opened)).toBeGreaterThan(100);
  });

  it('refuse a component that is damaged, and leave the library alone', () => {
    const example = portedOscillator();
    const { circuit } = make(circuitOf(example.components, example.connections), example.inside.map((p) => p.id));
    const data = JSON.parse(exportCircuitFile(circuit));
    data.subcircuits[0].components = 'nothing';
    clearLibrary();
    expect(() => importCircuitFile(JSON.stringify(data), new Set(ALL_PARTS.map((d) => d.type)))).toThrow(/damaged/);
    expect(listSubcircuits({ removed: true })).toHaveLength(0);
  });

  it('without a component they use, are refused', () => {
    const example = portedOscillator();
    const { circuit } = make(circuitOf(example.components, example.connections), example.inside.map((p) => p.id));
    const data = JSON.parse(exportCircuitFile(circuit));
    delete data.subcircuits;
    expect(() => importCircuitFile(JSON.stringify(data), new Set(ALL_PARTS.map((d) => d.type)))).toThrow(/part this version does not have/);
  });
});
