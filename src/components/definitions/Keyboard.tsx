import type { ComponentDefinition } from '@/types/circuit';
import { generatePinId } from '@/utils/ids';
import { keyboardArt, keysDrawing, octaveSwitchDrawing, soundingKey, type OctaveLook } from '@/components/art/partArt';
import { keyboardBoard } from '@/components/art/boardArt';

const INK = { white: 'none', black: 'currentColor', line: 'currentColor', pressed: '#FF2D55' };
const SWITCH_INK: OctaveLook = { button: 'none', edge: 'currentColor', ink: 'currentColor', text: 'currentColor' };
/** Where the schematic draws the octave switch: above the case, over the bottom keys. */
export const SCHEMATIC_OCTAVE_SWITCH = { x: -70, y: -37 };

/**
 * A synthesizer keyboard: two octaves of keys that play a circuit with
 * voltages. CV is the note of the key last pressed, one volt an octave; GATE
 * is high while a key is held. Played with the mouse, the computer's keys or
 * a MIDI keyboard. Its octave switch (`octave`, -2 to 2) moves every key a
 * volt for each octave.
 */
export const keyboardDefinition: ComponentDefinition = {
  type: 'keyboard',
  metadata: {
    name: 'Keyboard',
    category: 'control',
    description: 'Two octaves of keys that play a circuit with voltages: CV goes up one volt an octave with the key pressed, '
      + 'and GATE is high while a key is held. Its octave switch moves every key up or down by octaves',
  },
  pins: [
    { id: generatePinId('keyboard', 0), label: 'CV', type: 'output', position: { x: 100, y: -10 } },
    { id: generatePinId('keyboard', 1), label: 'GATE', type: 'output', position: { x: 100, y: 10 } },
  ],
  defaultParameters: { note: 0, gate: 0, octave: 0 },
  shelf: {
    title: 'Keyboard', caption: 'CV and gate', art: keyboardArt,
    keywords: ['keys', 'piano', 'synth', 'synthesizer', 'cv', 'gate', 'midi', 'note', 'notes', 'pitch', 'octave', 'transpose', 'volt per octave', '1v/oct', 'controller', 'musical', 'play'],
  },
  cover: { control: 'keys', name: 'KEYBOARD' },
  schematic: {
    symbol: {
      width: 200, height: 60,
      render: (params) => (
        <g>
          <rect x={-98} y={-26} width={184} height={52} rx={3} fill="none" stroke="currentColor" strokeWidth="2" />
          {keysDrawing(-93, -21, 150, 42, INK, soundingKey(params), 1)}
          <line x1="86" y1="-10" x2="100" y2="-10" stroke="currentColor" strokeWidth="2" />
          <line x1="86" y1="10" x2="100" y2="10" stroke="currentColor" strokeWidth="2" />
          <text x="82" y="-7.5" textAnchor="end" fontSize="7" fill="currentColor">CV</text>
          <text x="82" y="12.5" textAnchor="end" fontSize="7" fill="currentColor">GATE</text>
          {octaveSwitchDrawing(SCHEMATIC_OCTAVE_SWITCH.x, SCHEMATIC_OCTAVE_SWITCH.y, params, SWITCH_INK)}
        </g>
      ),
    },
    dimensions: { width: 200, height: 60 },
    // The octave switch, above the case
    overhang: { top: 13 },
  },
  board: {
    symbol: { width: 200, height: 60, render: keyboardBoard },
    dimensions: { width: 200, height: 60 },
  },
};
