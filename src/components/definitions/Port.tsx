import type { ComponentDefinition, ComponentParameters } from '@/types/circuit';
import { generatePinId } from '@/utils/ids';
import { BRASS, BRASS_DARK } from '@/components/art/partArt';

/**
 * Where a port goes on the outline of its component: an input on the left, an
 * output on the right, power along the top. Kept as a number in the `side`
 * parameter (models are only given numbers). Ground is never a port: every
 * ground is the same point, so a ground symbol inside is ground outside too.
 */
export type PortSide = 'input' | 'output' | 'power';
export const PORT_SIDES: PortSide[] = ['input', 'output', 'power'];
/** What a port is called until it is given a name. */
export const PORT_SIDE_NAMES: Record<PortSide, string> = { input: 'IN', output: 'OUT', power: 'POWER' };
/** Which way a port is turned so that its wire leaves toward the inside: an input's to the right, an output's to the left, power's down. */
export const PORT_ROTATION: Record<PortSide, number> = { input: 0, output: 180, power: 90 };

export function portSide(parameters: ComponentParameters): PortSide {
  return PORT_SIDES[Number(parameters.side)] ?? 'input';
}

const TAG = 'M-18,-7 L8,-7 L15,0 L8,7 L-18,7 Z';

/**
 * A tag pointing at its pin, with what it carries drawn on it: an arrow in
 * toward the pin for an input, out away from it for an output, a + for
 * power. Its name is the part's own label, beside it.
 */
const tag = (fill: string, stroke: string, mark: string) => (parameters: ComponentParameters) => {
  const side = portSide(parameters);
  return (
    <g>
      <path d={TAG} fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
      <line x1="20" y1="0" x2="15" y2="0" stroke={stroke} strokeWidth="2" />
      {side === 'input' && <path d="M-9,-4 L0,0 L-9,4 Z" fill={mark} />}
      {side === 'output' && <path d="M0,-4 L-9,0 L0,4 Z" fill={mark} />}
      {side === 'power' && <path d="M-9,0 L1,0 M-4,-5 L-4,5" stroke={mark} strokeWidth="2" />}
    </g>
  );
};

/** The shelf's picture of a port: a brass tag, turned as it is when put down (an output's points left, power's down). */
const portArt = (parameters: ComponentParameters) => {
  const side = portSide(parameters);
  const mark = '#3A2E12';
  const upright = side === 'power';
  return (
    <g transform={`rotate(${PORT_ROTATION[side]}) translate(-1 0) scale(${upright ? 0.62 : 1.1})`}>
      <path d={TAG} fill={BRASS} stroke={BRASS_DARK} strokeWidth="1" strokeLinejoin="round" />
      {side === 'input' && <path d="M-9,-4 L0,0 L-9,4 Z" fill={mark} />}
      {side === 'output' && <path d="M0,-4 L-9,0 L0,4 Z" fill={mark} />}
      {side === 'power' && <path d="M-9,0 L1,0 M-4,-5 L-4,5" stroke={mark} strokeWidth="2" />}
    </g>
  );
};

const variant = (side: PortSide, title: string, caption: string, keywords: string[]) =>
  ({ key: side, title, caption, parameters: { side: PORT_SIDES.indexOf(side) }, keywords });

export const portDefinition: ComponentDefinition = {
  type: 'port',
  metadata: {
    name: 'Port',
    category: 'port',
    description: 'Where a wire comes into or goes out of a component you make. Each port is a leg of the component, with the port\'s name. '
      + 'Inputs go down the left of it, outputs down the right and power along the top',
  },
  pins: [
    { id: generatePinId('port', 0), label: 'P', type: 'bidirectional', position: { x: 20, y: 0 } },
  ],
  defaultParameters: { side: 0 },
  orient: (parameters) => PORT_ROTATION[portSide(parameters)],
  shelf: {
    caption: 'A leg for a component', keywords: ['port', 'pin', 'leg', 'connector', 'terminal', 'component', 'module', 'subcircuit'],
    art: portArt,
    variants: [
      variant('input', 'Input port', 'Left leg', ['input', 'in']),
      variant('output', 'Output port', 'Right leg', ['output', 'out']),
      variant('power', 'Power port', 'Top leg', ['power', 'supply', 'vcc', 'vdd', 'plus']),
    ],
  },
  schematic: {
    symbol: { width: 40, height: 20, render: tag('white', 'currentColor', 'currentColor') },
    dimensions: { width: 40, height: 20 },
  },
  board: {
    symbol: { width: 40, height: 20, render: tag(BRASS, BRASS_DARK, '#3A2E12') },
    dimensions: { width: 40, height: 20 },
  },
};
