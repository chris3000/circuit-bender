/**
 * A component as a part: a box with a leg for each of its ports (inputs down
 * the left, outputs down the right, power along the top, each in the order
 * the ports are drawn inside), drawn and wired like any chip.
 */
import type { ComponentDefinition, Pin, PinDefinition, PinId } from '@/types/circuit';
import { chipViews } from '@/components/art/chipSymbol';
import { chipArt } from '@/components/art/partArt';
import { PORT_SIDE_NAMES, portSide, type PortSide } from '@/components/definitions/Port';
import type { StoredPart, Subcircuit } from './library';
import { isBuiltIn } from './builtIn';

/** The leg a port becomes. Made from the port's own id, so it stays the same however the inside changes. */
export const portPinId = (portId: string): PinId => `port_${portId}` as PinId;

/** The port a leg stands for. */
export const portOfPin = (pinId: string): string | null => (pinId.startsWith('port_') ? pinId.slice(5) : null);

/** What a port is called on its component: its name, or what it is. */
export const portName = (port: Pick<StoredPart, 'label' | 'parameters'>): string =>
  port.label?.trim() || PORT_SIDE_NAMES[portSide(port.parameters)];

const PIN_TYPE: Record<PortSide, Pin['type']> = { input: 'input', output: 'output', power: 'power' };

/** The ports of a component on each side of its box, in order. A debug port is not one of its legs. */
export function portsBySide(components: readonly StoredPart[]): Record<PortSide, StoredPart[]> {
  const ports = components.filter((c) => c.type === 'port' && c.debug === undefined);
  const on = (side: PortSide) => ports.filter((p) => portSide(p.parameters) === side);
  const down = (a: StoredPart, b: StoredPart) => a.position.y - b.position.y || a.position.x - b.position.x;
  const across = (a: StoredPart, b: StoredPart) => a.position.x - b.position.x || a.position.y - b.position.y;
  return { input: on('input').sort(down), output: on('output').sort(down), power: on('power').sort(across) };
}

/** Width of the 7 px pin labels inside the box. */
const CHAR = 4.3;
const up = (n: number, step: number) => Math.ceil(n / step) * step;

/** Size of the box and where each leg is. */
export function outline(sub: Pick<Subcircuit, 'name' | 'components'>): { width: number; height: number; pins: PinDefinition[] } {
  const { input, output, power } = portsBySide(sub.components);
  const longest = (ports: StoredPart[]) => Math.max(0, ...ports.map((p) => portName(p).length));
  const rows = Math.max(input.length, output.length, 1);
  // Room for power's labels under the top edge before the first row
  const topRoom = power.length > 0 ? 40 : 30;
  // As much room under the last row as over the first: the height stays a whole number of grid steps
  const height = 2 * topRoom + (rows - 1) * 20;
  const spacing = up(longest(power) * CHAR + 6, 20);
  const width = Math.max(
    80,
    up(36 + (longest(input) + longest(output)) * CHAR + 12, 20),
    up(power.length * spacing + 20, 20),
  );
  const pins: PinDefinition[] = [];
  const add = (port: StoredPart, side: PortSide, x: number, y: number) =>
    pins.push({ id: portPinId(port.id), label: portName(port), type: PIN_TYPE[side], position: { x, y } });
  input.forEach((port, i) => add(port, 'input', -width / 2 + 10, -height / 2 + topRoom + i * 20));
  output.forEach((port, i) => add(port, 'output', width / 2 - 10, -height / 2 + topRoom + i * 20));
  power.forEach((port, i) => add(port, 'power', (i - (power.length - 1) / 2) * spacing, -height / 2 + 10));
  return { width, height, pins };
}

export function subcircuitDefinition(sub: Subcircuit): ComponentDefinition {
  const type = `subcircuit:${sub.id}`;
  const { width, height, pins } = outline(sub);
  const ins = pins.filter((p) => p.type === 'input').length;
  const outs = pins.filter((p) => p.type === 'output').length;
  const powered = pins.some((p) => p.type === 'power');
  const firstIn = pins.findIndex((p) => p.type === 'input');
  const firstOut = pins.findIndex((p) => p.type === 'output');
  const marking = sub.name.toUpperCase().slice(0, 7);
  const legs = Math.min(16, Math.max(4, up(pins.length, 2)));
  return {
    type,
    metadata: {
      name: sub.name,
      category: isBuiltIn(sub.id) ? 'builtin' : 'made',
      description: sub.description.trim() || 'A component you made. Give it a description to say what it does',
    },
    pins,
    defaultParameters: {},
    overload: 'A part inside it is driven harder than a real one would stand.',
    // A wire it is dropped onto goes in by its first input and out by its first output
    through: firstIn >= 0 && firstOut >= 0 ? [firstIn, firstOut] : undefined,
    shelf: {
      caption: pins.length === 0 ? 'No ports yet' : [`${ins} in`, `${outs} out`, ...(powered ? ['power'] : [])].join(', '),
      keywords: ['component', 'module', 'subcircuit', ...(isBuiltIn(sub.id) ? ['built-in'] : ['mine']), ...sub.name.toLowerCase().split(/\s+/)],
      art: chipArt(legs, marking),
    },
    ...chipViews({ width, height, name: sub.name, lines: [], pins }),
  };
}

/**
 * A stand-in for a component this browser does not have (a circuit saved
 * elsewhere, or a library that was cleared): a box with the legs its
 * instance remembers, so the circuit still draws and its wires still end
 * somewhere. Inside it there is nothing.
 */
export function missingDefinition(type: string, pins: readonly PinDefinition[]): ComponentDefinition {
  const reach = (axis: 'x' | 'y') => Math.max(30, ...pins.map((p) => Math.abs(p.position[axis])));
  const width = up(2 * reach('x') + 20, 20), height = up(2 * reach('y') + 20, 20);
  const copied = pins.map((p) => ({ ...p, position: { ...p.position } }));
  return {
    type,
    metadata: { name: 'Missing component', category: 'made', description: 'A component this browser does not have, so there is nothing inside it. Open the circuit file it came in to bring it here' },
    pins: copied,
    defaultParameters: {},
    ...chipViews({ width, height, name: 'MISSING', lines: [], pins: copied }),
  };
}
