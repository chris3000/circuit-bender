import { useCircuit } from '@/context/CircuitContext';
import type { ComponentId, DebugState } from '@/types/circuit';

interface DebugBadgeProps {
  componentId: string;
  state: DebugState;
  /** Where the outline's top left corner is, in the node's own coordinates: the badge sits just above it, clear of the pins. */
  corner: { x: number; y: number };
}

/**
 * The tag on a debug part, over the top left of its outline: says what it is,
 * and switches it on and off with a click (one undo step).
 */
export function DebugBadge({ componentId, state, corner }: DebugBadgeProps) {
  const { updateComponent } = useCircuit();
  const on = state === 'on';
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <button type="button" className="nodrag nopan debug-badge" data-testid="debug-badge" aria-pressed={on}
      aria-label={on ? 'Debug part, on. Switch it off' : 'Debug part, off. Switch it on'}
      title={`A debug part: here only to try the component out, and left out of it everywhere else. Click to switch it ${on ? 'off' : 'on'}.`}
      onPointerDown={stop} onDoubleClick={stop}
      onClick={(e) => { e.stopPropagation(); updateComponent(componentId as ComponentId, { debug: on ? 'off' : 'on' }); }}
      style={{ position: 'absolute', left: corner.x, top: corner.y - 16 }}>
      <span className="debug-badge-light" aria-hidden="true" />
      DEBUG {on ? 'ON' : 'OFF'}
    </button>
  );
}
