/**
 * A circuit as the simulation sees it: every component opened up into the
 * parts inside it, so that it runs through the same solver as everything
 * else. Each instance leaves its outline behind (a part of type
 * `SUBCIRCUIT_OUTLINE` with the instance's own id and legs, which stamps
 * nothing), and each leg is joined to its port inside. The instance's legs
 * are therefore real points of the circuit: the meter, a probe or a bend can
 * be put on them.
 *
 * Debug parts are never part of a component (`debug.ts`): an instance leaves
 * them out.
 *
 * The parts inside an instance are given ids under the instance's own,
 * `<instance>/<part>` (deeper ones `<instance>/<inner>/<part>`), so whatever
 * the simulation reports about one (an overloaded part) can be traced to the
 * instance on the canvas.
 */
import { Circuit } from '@/models/Circuit';
import type { Component, ComponentId, Connection, ConnectionId, NetId } from '@/types/circuit';
import { SUBCIRCUIT_OUTLINE } from '@/simulation/models/JoinModel';
import { getSubcircuit, isSubcircuitType, subcircuitIdOf, type StoredPart } from './library';
import { portOfPin } from './definition';
import { insideWithoutDebug } from './debug';

/** Separates an instance's id from the ids of the parts inside it. */
export const INSIDE = '/';

/** The part on the canvas that a part of the expanded circuit belongs to: itself, or the instance it is inside. */
export const outermost = (id: string): string => id.split(INSIDE)[0];

const freshState = () => ({ voltages: new Map(), currents: new Map() });

function expandInto(
  parts: ReadonlyArray<StoredPart | Component>, wires: readonly Connection[], prefix: string,
  within: readonly string[], outParts: Component[], outWires: Connection[],
): void {
  const named = (raw: string) => `${prefix}${raw}` as ComponentId;
  for (const part of parts) {
    const id = named(part.id);
    const sub = subcircuitIdOf(part.type);
    if (!sub) {
      outParts.push({ ...part, id, state: freshState() } as Component);
      continue;
    }
    outParts.push({ ...part, id, type: SUBCIRCUIT_OUTLINE, state: freshState() } as Component);
    const stored = getSubcircuit(sub);
    // A component inside itself is left empty rather than opened for ever
    if (!stored || within.includes(sub)) continue;
    // Its debug parts are only for trying it out with its inside open
    const inside = insideWithoutDebug(stored);
    const innerPrefix = `${id}${INSIDE}`;
    expandInto(inside.components, inside.connections, innerPrefix, [...within, sub], outParts, outWires);
    for (const pin of part.pins) {
      const port = inside.components.find((c) => c.id === portOfPin(pin.id));
      if (!port || port.type !== 'port' || !port.pins[0]) continue;
      outWires.push({
        id: `${innerPrefix}leg:${port.id}` as ConnectionId,
        from: { componentId: id, pinId: pin.id },
        to: { componentId: `${innerPrefix}${port.id}` as ComponentId, pinId: port.pins[0].id },
        net: `${innerPrefix}leg:${port.id}` as NetId,
      });
    }
  }
  for (const wire of wires) {
    outWires.push({
      ...wire,
      id: `${prefix}${wire.id}` as ConnectionId,
      from: { ...wire.from, componentId: named(wire.from.componentId) },
      to: { ...wire.to, componentId: named(wire.to.componentId) },
    });
  }
}

/** The circuit with every component opened up. One with none is returned as it is. */
export function expandCircuit(circuit: Circuit): Circuit {
  const components = circuit.getComponents();
  if (!components.some((c) => isSubcircuitType(c.type))) return circuit;
  const parts: Component[] = [];
  const wires: Connection[] = [];
  expandInto(components, circuit.getConnections(), '', [], parts, wires);
  return Circuit.fromJSON({ ...circuit.toJSON(), components: parts.map((p) => [p.id, p]), connections: wires });
}
