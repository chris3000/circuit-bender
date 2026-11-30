import { useCircuit } from '@/context/CircuitContext';
import type { ComponentId } from '@/types/circuit';
import { rotateParts } from '@/utils/circuitEdits';
import { keepSelection } from '../keepSelection';

export const ROTATE_HANDLE_SIZE = 18;
/** How far the handle reaches in over the outline's corner, so it reads as part of it. */
const DOCK = 5;
/** A press that moves less than this is a click: a quarter turn clockwise. */
const CLICK_SLOP = 3;
/** How long the part takes to settle on the quarter it was let go nearest. */
export const SETTLE_MS = 120;

/** How a part looks while its handle is held: turned by `degrees`, eased there when `easing`. */
export interface Spin {
  degrees: number;
  easing: boolean;
}

interface RotateHandleProps {
  componentId: string;
  /** Where the outline's top right corner is, in the node's own coordinates: the handle sits on it. */
  corner: { x: number; y: number };
  /** Shows the part turned while the handle is held (null: as it is). */
  onSpin: (spin: Spin | null) => void;
}

/** The smallest turn from one angle to the next, so a drag past ±180° keeps counting. */
const step = (from: number, to: number) => ((to - from + 540) % 360) - 180;

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The turn handle on a selected part, docked to the top right corner of its
 * outline. Dragged round the part, the part turns smoothly with it; let go, it
 * settles on the nearest quarter turn, as one undo step. A click is a quarter
 * turn clockwise, and Escape while dragging puts it back. Shown while it is
 * the only part selected (R and Shift+R turn a whole selection).
 */
export function RotateHandle({ componentId, corner, onSpin }: RotateHandleProps) {
  const { editCircuit, selectedComponents } = useCircuit();
  if (selectedComponents.length > 1) return null;

  const turn = (by: number) => {
    if (((by % 360) + 360) % 360 !== 0) editCircuit((c) => rotateParts(c, [componentId as ComponentId], by));
  };

  const grab = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    // The part turns about its centre: the middle of its frame, measured before it turns
    const frame = (e.currentTarget.closest('[data-part-frame]') ?? e.currentTarget).getBoundingClientRect();
    const cx = frame.left + frame.width / 2, cy = frame.top + frame.height / 2;
    const angleOf = (x: number, y: number) => (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
    const start = { x: e.clientX, y: e.clientY };
    let last = angleOf(e.clientX, e.clientY);
    let turned = 0;
    let dragged = false;

    const onMove = (move: PointerEvent) => {
      if (!dragged && Math.hypot(move.clientX - start.x, move.clientY - start.y) < CLICK_SLOP) return;
      dragged = true;
      const now = angleOf(move.clientX, move.clientY);
      turned += step(last, now);
      last = now;
      onSpin({ degrees: turned, easing: false });
    };
    let cancelled = false;
    const stopListening = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
    };
    const onUp = () => {
      stopListening();
      if (dragged) keepSelection();
      if (cancelled) return;
      if (!dragged) { onSpin(null); turn(90); return; }
      const snapped = Math.round(turned / 90) * 90;
      turn(snapped);
      // The part is now drawn at the quarter it snapped to: start it from where
      // the pointer left it and ease the rest of the way
      const left = turned - snapped;
      if (left === 0 || reducedMotion()) { onSpin(null); return; }
      onSpin({ degrees: left, easing: false });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        onSpin({ degrees: 0, easing: true });
        setTimeout(() => onSpin(null), SETTLE_MS);
      }));
    };
    const onCancel = () => { stopListening(); onSpin(null); };
    // Escape puts the part back; the button is still down, and its release must not clear the selection either
    const onKey = (key: KeyboardEvent) => {
      if (key.key !== 'Escape' || cancelled) return;
      key.preventDefault();
      key.stopPropagation();
      cancelled = true;
      window.removeEventListener('pointermove', onMove);
      onSpin(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
  };

  return (
    <div className="nodrag nopan rotate-handle" data-testid="rotate-handle" role="button" aria-label="Turn"
      title="Drag to turn (snaps to a quarter turn). Click: a quarter turn clockwise (R)"
      onPointerDown={grab}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{
        position: 'absolute', left: corner.x - DOCK, top: corner.y - ROTATE_HANDLE_SIZE + DOCK,
        width: ROTATE_HANDLE_SIZE, height: ROTATE_HANDLE_SIZE, borderRadius: '50%', background: '#FF2D55',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10, touchAction: 'none',
        boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
      }}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        {/* A turn both ways: an arc with a head at each end */}
        <path d="M2.2 8.2 A4.5 4.5 0 0 1 9.8 3.8" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8.3 1.6 L11.6 2.8 L9.4 5.6 Z" fill="white" />
        <path d="M0.4 6.2 L3.9 6.6 L2.0 9.9 Z" fill="white" />
      </svg>
    </div>
  );
}
