/**
 * Making a component out of parts already on the canvas. The selected parts
 * go inside it, and an instance of it takes their place, wired as they were:
 *
 * - Each point inside that a wire leaves the selection from becomes a port
 *   (one port however many wires leave from it), unless a port the player
 *   put there already marks it. The wires outside go to the port's leg.
 * - A point that is ground is not made a port: every ground is the same
 *   point, so a ground symbol is put inside instead, and one outside where
 *   something there was grounded only through the selection.
 * - Ports guess their side: a wire from a supply outside is power, a point an
 *   output inside drives is an output, anything else an input. They are
 *   placed round the parts, level with where their wire leaves.
 */
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import type { Circuit } from '@/models/Circuit';
import type { Component, ComponentId, Connection, PinId } from '@/types/circuit';
import { createComponentFromDefinition } from '@/utils/componentFactory';
import { generateConnectionId, generateNetId } from '@/utils/ids';
import { PORT_ROTATION, PORT_SIDES, type PortSide } from '@/components/definitions/Port';
import { rotatePin, symbolBounds, type Box } from '@/views/CircuitCanvas/routing/layout';
import { portName, portPinId, subcircuitDefinition } from './definition';
import type { StoredPart, Subcircuit } from './library';

type End = Connection['from'];
const endKey = (end: End) => `${end.componentId}::${end.pinId}`;

/** Points joined by wires: each pin's group, by any pin of it. */
class Nets {
  private parent = new Map<string, string>();
  find(key: string): string {
    let root = key;
    while (this.parent.has(root) && this.parent.get(root) !== root) root = this.parent.get(root)!;
    if (!this.parent.has(key)) this.parent.set(key, key);
    return root;
  }
  join(a: string, b: string): void {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

const GRID = 20;
const snap = (v: number) => Math.round(v / GRID) * GRID;

function pinAt(part: Component | StoredPart, pinId: string): { x: number; y: number } {
  const pin = part.pins.find((p) => p.id === pinId);
  const offset = pin ? rotatePin(pin.position.x, pin.position.y, part.rotation || 0) : { x: 0, y: 0 };
  return { x: part.position.x + offset.x, y: part.position.y + offset.y };
}

function boxOf(part: Component | StoredPart, at = part.position): Box {
  const b = symbolBounds(part as Component, 'schematic') ?? { left: -10, top: -10, right: 10, bottom: 10 };
  return { left: at.x + b.left, top: at.y + b.top, right: at.x + b.right, bottom: at.y + b.bottom };
}

const overlaps = (a: Box, b: Box, gap = 4) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

/** `part` moved from `near` in steps along `step` until it is clear of `others`. */
function placeClear(part: Component, near: { x: number; y: number }, step: { x: number; y: number }, others: Array<Component | StoredPart>): Component {
  let at = { x: snap(near.x), y: snap(near.y) };
  for (let i = 0; i < 40 && others.some((o) => o.id !== part.id && overlaps(boxOf(part, at), boxOf(o))); i++) {
    at = { x: at.x + step.x, y: at.y + step.y };
  }
  return { ...part, position: at };
}

function newPart(type: string, position: { x: number; y: number }, extra: Partial<Component> = {}): Component {
  const definition = ComponentRegistry.getInstance().get(type);
  if (!definition) throw new Error(`No part "${type}" is registered`);
  return { ...createComponentFromDefinition(definition, position), ...extra } as Component;
}

const wire = (from: End, to: End, like?: Connection): Connection => ({
  ...(like ?? {}),
  id: like?.id ?? generateConnectionId(),
  net: like?.net ?? generateNetId(),
  from, to,
});

export interface MadeComponent {
  /** The circuit with the instance in place of the parts. */
  circuit: Circuit;
  /** The new component, to be saved in the library before the circuit is used. */
  subcircuit: Subcircuit;
  instance: Component;
}

/**
 * Make a component of the parts `ids` in `circuit`: the component, and the
 * circuit with an instance of it where they were. Null when nothing that can
 * go in one is selected.
 */
export function makeComponent(circuit: Circuit, ids: readonly string[], made: { id: string; name: string }): MadeComponent | null {
  const chosen = new Set(ids.filter((id) => circuit.getComponent(id as ComponentId)));
  if (chosen.size === 0) return null;
  const parts = circuit.getComponents();
  const wires = circuit.getConnections();
  const isInside = (end: End) => chosen.has(end.componentId);
  const partOf = new Map(parts.map((p) => [p.id as string, p]));

  const whole = new Nets(), inner = new Nets(), outer = new Nets();
  for (const w of wires) {
    whole.join(endKey(w.from), endKey(w.to));
    if (isInside(w.from) && isInside(w.to)) inner.join(endKey(w.from), endKey(w.to));
    if (!isInside(w.from) && !isInside(w.to)) outer.join(endKey(w.from), endKey(w.to));
  }
  const endsOf = (type: string) => parts.filter((p) => p.type === type)
    .flatMap((p) => p.pins.map((pin, index) => ({ end: { componentId: p.id, pinId: pin.id } as End, index })));
  const groundEnds = endsOf('ground').map((g) => g.end);
  const grounded = new Set(groundEnds.map((e) => whole.find(endKey(e))));
  const groundedInside = new Set(groundEnds.filter(isInside).map((e) => inner.find(endKey(e))));
  const groundedOutside = new Set(groundEnds.filter((e) => !isInside(e)).map((e) => outer.find(endKey(e))));
  const supplyEnds = endsOf('power');

  // The wires that leave the selection, grouped by the point inside they leave from
  const leaving = new Map<string, Array<{ wire: Connection; inside: End; outside: End }>>();
  for (const w of wires) {
    const fromIn = isInside(w.from), toIn = isInside(w.to);
    if (fromIn === toIn) continue;
    const inside = fromIn ? w.from : w.to, outside = fromIn ? w.to : w.from;
    const point = inner.find(endKey(inside));
    leaving.set(point, [...(leaving.get(point) ?? []), { wire: w, inside, outside }]);
  }

  const insideParts: Array<Component | StoredPart> = parts.filter((p) => chosen.has(p.id));
  const innerWires: Connection[] = wires.filter((w) => isInside(w.from) && isInside(w.to));
  const added: Component[] = [];
  const outsideGrounds: Component[] = [];
  const outerWires: Array<{ like: Connection; port: string; outside: End }> = [];
  const extraOuterWires: Connection[] = [];
  const labelsUsed = new Set(insideParts.filter((p) => p.type === 'port').map((p) => portName(p)));
  const label = (base: string) => {
    let name = base;
    for (let n = 2; labelsUsed.has(name); n++) name = `${base} ${n}`;
    labelsUsed.add(name);
    return name;
  };

  const bounds = insideParts.map((p) => boxOf(p)).reduce((a, b) => ({
    left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom),
  }));

  for (const [point, crossings] of leaving) {
    const first = crossings[0];
    if (grounded.has(whole.find(endKey(first.inside)))) {
      if (!groundedInside.has(point)) {
        const at = pinAt(partOf.get(first.inside.componentId)!, first.inside.pinId);
        const ground = placeClear(newPart('ground', at), { x: at.x, y: at.y + 40 }, { x: 0, y: GRID }, [...insideParts, ...added]);
        added.push(ground);
        innerWires.push(wire(first.inside, { componentId: ground.id, pinId: ground.pins[0].id }));
        groundedInside.add(point);
      }
      for (const { outside } of crossings) {
        const root = outer.find(endKey(outside));
        if (groundedOutside.has(root)) continue;
        const at = pinAt(partOf.get(outside.componentId)!, outside.pinId);
        const others = parts.filter((p) => !chosen.has(p.id));
        const ground = placeClear(newPart('ground', at), { x: at.x, y: at.y + 40 }, { x: 0, y: GRID }, [...others, ...outsideGrounds]);
        outsideGrounds.push(ground);
        extraOuterWires.push(wire(outside, { componentId: ground.id, pinId: ground.pins[0].id }));
        groundedOutside.add(root);
      }
      continue;
    }

    // A port the player put on this point already, or a new one
    let port = insideParts.find((p) => p.type === 'port' && p.pins.some((pin) => inner.find(endKey({ componentId: p.id, pinId: pin.id })) === point));
    if (!port) {
      const supply = supplyEnds.find((s) => !isInside(s.end) && whole.find(endKey(s.end)) === whole.find(endKey(first.inside)));
      const driven = insideParts.some((p) => p.type !== 'port' && p.pins.some((pin) =>
        (pin.type === 'output' || p.type === 'power') && inner.find(endKey({ componentId: p.id as ComponentId, pinId: pin.id })) === point));
      const side: PortSide = supply ? 'power' : driven ? 'output' : 'input';
      const name = supply ? label(supply.index === 0 ? 'POWER' : 'V−') : label(side === 'output' ? 'OUT' : 'IN');
      const at = pinAt(partOf.get(first.inside.componentId)!, first.inside.pinId);
      const start = side === 'input' ? { x: bounds.left - 40, y: at.y }
        : side === 'output' ? { x: bounds.right + 40, y: at.y }
          : { x: at.x, y: bounds.top - 40 };
      const step = side === 'power' ? { x: GRID * 2, y: 0 } : { x: 0, y: GRID };
      const made = newPart('port', start, {
        label: name, rotation: PORT_ROTATION[side], parameters: { side: PORT_SIDES.indexOf(side) },
      });
      port = placeClear(made, start, step, [...insideParts, ...added]);
      added.push(port as Component);
      innerWires.push(wire({ componentId: port.id, pinId: port.pins[0].id }, first.inside));
    }
    for (const { wire: w, outside } of crossings) outerWires.push({ like: w, port: port.id, outside });
  }

  const subcircuit: Subcircuit = {
    id: made.id,
    name: made.name,
    description: '',
    components: [...insideParts, ...added].map((p) => {
      const { state: _state, ...kept } = p as Component;
      void _state;
      return kept;
    }),
    connections: innerWires,
    created: new Date().toISOString(),
    modified: new Date().toISOString(),
  };

  // The instance, where the parts were
  const centre = { x: snap((bounds.left + bounds.right) / 2), y: snap((bounds.top + bounds.bottom) / 2) };
  const instance = createComponentFromDefinition(subcircuitDefinition(subcircuit), centre);

  let next = circuit;
  for (const id of chosen) next = next.removeComponent(id as ComponentId);
  next = next.addComponent(instance);
  for (const ground of outsideGrounds) next = next.addComponent(ground);
  for (const { like, port, outside } of outerWires) {
    const leg = { componentId: instance.id, pinId: portPinId(port) as PinId };
    // The wire keeps its id and color, and which way round it was
    const fromOutside = like.from.componentId === outside.componentId && like.from.pinId === outside.pinId;
    next = next.addConnection(wire(fromOutside ? outside : leg, fromOutside ? leg : outside, like));
  }
  for (const w of extraOuterWires) next = next.addConnection(w);
  return { circuit: next, subcircuit, instance };
}
