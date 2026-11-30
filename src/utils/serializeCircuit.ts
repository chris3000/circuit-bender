import type { Circuit } from '@/models/Circuit';
import type { SerializedComponent, SerializedConnection } from '@/simulation/solver/MNASolver';
import { expandCircuit } from '@/subcircuits/expand';
import { withoutDisabledParts } from '@/subcircuits/debug';

/**
 * A circuit as the simulation takes it: the parts, their pins and
 * parameters, and what is wired to what. Where things are on the canvas,
 * what they are called and what color the wires are stay behind. Components
 * the player made are opened up into their parts (`expandCircuit`), and a
 * debug part that is switched off is left out.
 */
export function serializeCircuit(shown: Circuit): { components: SerializedComponent[]; connections: SerializedConnection[] } {
  const circuit = expandCircuit(withoutDisabledParts(shown));
  const components = circuit.getComponents().map((comp) => ({
    id: comp.id,
    type: comp.type,
    pins: comp.pins.map((p) => ({ id: p.id, label: p.label, type: p.type })),
    parameters: { ...comp.parameters },
  }));
  const connections = circuit.getConnections().map((conn) => ({
    id: conn.id,
    from: { componentId: conn.from.componentId, pinId: conn.from.pinId },
    to: { componentId: conn.to.componentId, pinId: conn.to.pinId },
  }));
  return { components, connections };
}
