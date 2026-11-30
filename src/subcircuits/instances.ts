/**
 * Keeping the instances in a circuit in step with their components. An
 * instance carries a copy of its legs (as every part does); when a component
 * gains, loses, renames or moves a port, the copy is brought up to date, and
 * a wire to a leg that is no longer there goes with it.
 */
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import type { Circuit } from '@/models/Circuit';
import type { Component, Pin, PinDefinition } from '@/types/circuit';
import { isSubcircuitType } from './library';
import { missingDefinition } from './definition';

const samePins = (a: readonly Pin[], b: readonly PinDefinition[]) => a.length === b.length && a.every((pin, i) =>
  pin.id === b[i].id && pin.label === b[i].label && pin.type === b[i].type
  && pin.position.x === b[i].position.x && pin.position.y === b[i].position.y);

/** The circuit with every instance's legs as its component has them now. The same circuit if they already are. */
export function refreshInstances(circuit: Circuit): Circuit {
  const registry = ComponentRegistry.getInstance();
  const stale: Array<{ part: Component; pins: PinDefinition[] }> = [];
  for (const part of circuit.getComponents()) {
    if (!isSubcircuitType(part.type)) continue;
    const definition = registry.get(part.type);
    // A component this browser does not have: drawn as a box with the legs the instance remembers
    if (!definition) registry.set(missingDefinition(part.type, part.pins));
    else if (!samePins(part.pins, definition.pins)) stale.push({ part, pins: definition.pins });
  }
  if (stale.length === 0) return circuit;

  let next = circuit;
  for (const { part, pins } of stale) {
    const kept = new Set(pins.map((p) => p.id as string));
    for (const wire of next.getConnections()) {
      const gone = (end: typeof wire.from) => end.componentId === part.id && !kept.has(end.pinId);
      if (gone(wire.from) || gone(wire.to)) next = next.removeConnection(wire.id);
    }
    next = next.updateComponent(part.id, { pins: pins.map((p) => ({ ...p, position: { ...p.position } })) });
  }
  return next;
}

/** The instances of a component in a circuit. */
export function instancesOf(circuit: Circuit, type: string): Component[] {
  return circuit.getComponents().filter((c) => c.type === type);
}

/** The circuit with one instance switched to another component that has the same legs (a copy of its own). */
export function switchInstance(circuit: Circuit, instanceId: string, type: string): Circuit {
  const part = circuit.getComponents().find((c) => c.id === instanceId);
  if (!part || part.type === type) return circuit;
  return refreshInstances(circuit.updateComponent(part.id, { type }));
}
