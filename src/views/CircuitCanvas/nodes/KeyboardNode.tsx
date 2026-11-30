import { memo, useEffect, useRef } from 'react';
import type { NodeProps } from 'reactflow';
import { HIGHEST_OCTAVE, keyAt, keysReach, LOWEST_OCTAVE, octaveOf } from '@/utils/keyboardKeys';
import { CASE_OCTAVE_SWITCH, OCTAVE_BUTTON } from '@/components/art/partArt';
import { SCHEMATIC_OCTAVE_SWITCH } from '@/components/definitions/Keyboard';
import { useCircuit } from '@/context/CircuitContext';
import { useKeyboardPlayer } from '@/views/Keyboard/KeyboardPlayer';
import type { CircuitNodeData } from '../useCircuitSync';
import { rotatePin } from '../routing/layout';
import { NodeFrame } from './NodeFrame';

/** Where the keys are in each view's symbol (as `Keyboard.tsx` and `keyboardBoard` draw them), before it is turned. */
export const KEYS_AREA = {
  schematic: { x: -93, y: -21, width: 150, height: 42 },
  board: { x: -90, y: -10, width: 172, height: 32 },
};
/** Where the middle of the octave switch is: the board draws the case 4 to the left. */
const OCTAVE_SWITCH = {
  schematic: SCHEMATIC_OCTAVE_SWITCH,
  board: { x: CASE_OCTAVE_SWITCH.x - 4, y: CASE_OCTAVE_SWITCH.y },
};
/** A button's target is a little bigger than its drawing. */
const BUTTON_TARGET = OCTAVE_BUTTON.size + 4;

/**
 * The keyboard on the canvas: its keys are played with the pointer (sliding
 * along them goes from key to key), and the rest of it drags like any part.
 */
export const KeyboardNode = memo(function KeyboardNode({ data, selected }: NodeProps<CircuitNodeData>) {
  const { component, viewMode } = data;
  const player = useKeyboardPlayer();
  const { updateComponent } = useCircuit();
  const area = KEYS_AREA[viewMode];
  const id = component.id as string;
  const rotation = component.rotation || 0;
  const sideways = ((rotation % 180) + 180) % 180 === 90;
  const centre = rotatePin(area.x + area.width / 2, area.y + area.height / 2, rotation);
  const box = sideways ? { width: area.height, height: area.width } : { width: area.width, height: area.height };

  // A key held when the part leaves the canvas is let go
  const playing = useRef(false);
  useEffect(() => () => { if (playing.current) player.release(id, undefined, 'pointer'); }, [id, player]);

  const press = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget;
    const keyUnder = (clientX: number, clientY: number) => {
      const rect = target.getBoundingClientRect();
      const scale = rect.width / box.width;
      const turned = rotatePin((clientX - rect.left - rect.width / 2) / scale, (clientY - rect.top - rect.height / 2) / scale, 360 - rotation);
      return keyAt(turned.x + area.width / 2, turned.y + area.height / 2, area.width, area.height);
    };
    let key = keyUnder(e.clientX, e.clientY);
    if (key === null) return;
    playing.current = true;
    player.press(id, key, 'pointer');
    const onMove = (move: PointerEvent) => {
      const next = keyUnder(move.clientX, move.clientY);
      if (next === null || next === key) return;
      player.release(id, key!, 'pointer');
      player.press(id, next, 'pointer');
      key = next;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      playing.current = false;
      player.release(id, undefined, 'pointer');
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // The octave switch: each press moves every key an octave, one undo step
  const octave = octaveOf(component.parameters.octave);
  const switchAt = OCTAVE_SWITCH[viewMode];
  const octaveButton = (step: -1 | 1) => {
    const next = octave + step;
    const live = next >= LOWEST_OCTAVE && next <= HIGHEST_OCTAVE;
    const at = rotatePin(switchAt.x + step * OCTAVE_BUTTON.apart, switchAt.y, rotation);
    const words = step > 0 ? 'Octave up' : 'Octave down';
    return (
      <button key={step} type="button" className="nodrag" data-testid={step > 0 ? 'octave-up' : 'octave-down'}
        aria-label={words} disabled={!live}
        title={live ? `${words}: the keys play ${keysReach(next)} (now ${keysReach(octave)})` : `The keys play ${keysReach(octave)}: as ${step > 0 ? 'high' : 'low'} as they go`}
        onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (live) updateComponent(component.id, { parameters: { ...component.parameters, octave: next } });
        }}
        style={{
          position: 'absolute', left: `calc(50% + ${at.x}px)`, top: `calc(50% + ${at.y}px)`,
          transform: 'translate(-50%, -50%)', width: BUTTON_TARGET, height: BUTTON_TARGET, padding: 0,
          border: 'none', background: 'transparent', borderRadius: 3, cursor: live ? 'pointer' : 'default',
        }} />
    );
  };

  return (
    <NodeFrame component={component} viewMode={viewMode} selected={selected}>
      {octaveButton(-1)}
      {octaveButton(1)}
      <div className="nodrag" onPointerDown={press} onDoubleClick={(e) => e.stopPropagation()}
        data-testid="node-keys" title="Play: press a key, or slide along them"
        style={{
          position: 'absolute', left: `calc(50% + ${centre.x}px)`, top: `calc(50% + ${centre.y}px)`,
          transform: 'translate(-50%, -50%)', width: box.width, height: box.height, cursor: 'pointer', touchAction: 'none',
        }} />
    </NodeFrame>
  );
});
