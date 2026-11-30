/**
 * Debug parts: parts inside a component that are there only to try it out
 * while its inside is open (a supply, an Audio Out, a signal to feed it).
 * They are kept with the component, but they are never part of it: every
 * instance leaves them out, as if they had been deleted (so one that sat in a
 * wire leaves the wire whole). One switched off is left out while the inside
 * is open too.
 *
 * A component in debug mode (`Subcircuit.debugMode`) makes every part added
 * to its inside a debug part.
 */
import { Circuit } from '@/models/Circuit';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { removeFromCircuit, throughPins } from '@/utils/circuitEdits';
import type { Component, Connection, DebugState } from '@/types/circuit';
import type { StoredPart, Subcircuit } from './library';

export const isDebugPart = (part: { debug?: DebugState }): boolean => part.debug !== undefined;

/**
 * Whether a part can be a debug part. A junction cannot: it joins wires that
 * may belong to the component, and taking it out would part them.
 */
export const canBeDebug = (part: { type: string }): boolean => part.type !== 'junction';

/**
 * The circuit with the parts `which` picks taken out, as deleting them would.
 * Those with no way through go first (a supply, an Audio Out): then one in a
 * wire is not taken for a branch because of them, and leaves the wire whole.
 */
function leaveOut(circuit: Circuit, which: (part: Component) => boolean): Circuit {
  const parts = circuit.getComponents().filter(which);
  if (parts.length === 0) return circuit;
  const through = (part: Component) => (throughPins(ComponentRegistry.getInstance().get(part.type)) ? 1 : 0);
  return removeFromCircuit(circuit, [...parts].sort((a, b) => through(a) - through(b)).map((part) => part.id));
}

/** The circuit as it runs: debug parts that are switched off are left out. */
export const withoutDisabledParts = (circuit: Circuit): Circuit => leaveOut(circuit, (part) => part.debug === 'off');

const kept = new WeakMap<Subcircuit, { components: StoredPart[]; connections: Connection[] }>();

/** What is inside a component as its instances have it: no debug parts. */
export function insideWithoutDebug(sub: Subcircuit): { components: readonly StoredPart[]; connections: readonly Connection[] } {
  if (!sub.components.some(isDebugPart)) return sub;
  const known = kept.get(sub);
  if (known) return known;
  const fresh = () => ({ voltages: new Map(), currents: new Map() });
  const circuit = Circuit.fromJSON({
    id: sub.id, name: sub.name,
    components: sub.components.map((part) => [part.id, { ...part, state: fresh() } as Component]),
    connections: sub.connections,
    metadata: { created: sub.created, modified: sub.modified, componentLibraryVersion: '1.0' },
  });
  const left = leaveOut(circuit, isDebugPart);
  const result = {
    components: left.getComponents().map(({ state: _state, ...part }) => { void _state; return part; }),
    connections: left.getConnections(),
  };
  kept.set(sub, result);
  return result;
}

/**
 * The circuit after an edit made while its component is in debug mode: the
 * parts it added are debug parts. Only an edit that takes no part away adds
 * one: one that takes parts away and puts others in (a part swapped for
 * another, parts made into a component) is reshaping what is there.
 */
export function markAdded(before: Circuit, after: Circuit): Circuit {
  const had = before.getComponents();
  if (had.some((part) => !after.getComponent(part.id))) return after;
  let next = after;
  for (const part of after.getComponents()) {
    if (before.getComponent(part.id) || isDebugPart(part) || !canBeDebug(part)) continue;
    next = next.updateComponent(part.id, { debug: 'on' });
  }
  return next;
}
