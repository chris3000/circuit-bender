import { useEffect, useRef, useState, type RefObject } from 'react';
import { useStoreApi } from 'reactflow';
import { useCircuit } from '@/context/CircuitContext';
import type { ComponentId, ConnectionId, Position2D } from '@/types/circuit';
import type { WireRoutes } from './routing/useWireRoutes';
import { afterLasso, lassoed, loopArea, type LassoMode } from './lassoLoop';
import { keepSelection } from './keepSelection';

/** Points of the loop closer than this, on screen, are one. */
const STEP = 3;
/** A loop round less than this, on screen (px²), is a click, not a loop. */
const LEAST_AREA = 64;

interface LassoProps {
  /** The canvas's own box: a loop is drawn over it, and starts on its empty background. */
  surface: RefObject<HTMLDivElement>;
  routes: WireRoutes;
  /** Off while the canvas is out of sight or the bend tool is on. */
  enabled: boolean;
  viewMode: 'schematic' | 'board';
}

/**
 * Lasso selection, as in Blender: Ctrl + drag (with either button) on the
 * empty canvas draws a loop freehand, and whatever it closes round is added
 * to the selection; with Shift as well it is taken away. Escape while drawing
 * leaves the selection as it was. The loop is drawn dashed, closing back to
 * where it began. Shift + drag is still the box.
 */
export function Lasso({ surface, routes, enabled, viewMode }: LassoProps) {
  const { circuit, selectedComponents, selectedConnections, setSelection } = useCircuit();
  const flow = useStoreApi();
  // The loop being drawn, in the page's coordinates
  const [loop, setLoop] = useState<{ points: Position2D[]; mode: LassoMode } | null>(null);
  const latest = useRef({ circuit, selectedComponents, selectedConnections, routes });
  latest.current = { circuit, selectedComponents, selectedConnections, routes };

  useEffect(() => {
    const element = surface.current;
    if (!element || !enabled) return;
    const onEmpty = (e: Event) => e.target instanceof Element && e.target.closest('.react-flow__pane') !== null;

    const pick = (points: Position2D[], mode: LassoMode) => {
      if (points.length < 3 || loopArea(points) < LEAST_AREA) return;
      const { transform: [x, y, zoom], domNode } = flow.getState();
      const box = (domNode ?? element).getBoundingClientRect();
      const onCanvas = points.map((p) => ({ x: (p.x - box.left - x) / zoom, y: (p.y - box.top - y) / zoom }));
      const now = latest.current;
      const taken = lassoed(onCanvas, now.circuit.getComponents(), now.routes);
      setSelection(
        afterLasso<ComponentId>(now.selectedComponents, taken.components, mode),
        afterLasso<ConnectionId>(now.selectedConnections, taken.connections, mode),
      );
    };

    const onDown = (e: PointerEvent) => {
      if (!e.ctrlKey || (e.button !== 0 && e.button !== 2) || !onEmpty(e)) return;
      // Not a pan, nor (on a Mac, where Ctrl + click is a right click) a menu
      e.preventDefault();
      e.stopPropagation();
      const mode: LassoMode = e.shiftKey ? 'remove' : 'add';
      const points: Position2D[] = [{ x: e.clientX, y: e.clientY }];
      let cancelled = false;
      setLoop({ points: [...points], mode });

      const onMove = (move: PointerEvent) => {
        const last = points[points.length - 1];
        if (Math.hypot(move.clientX - last.x, move.clientY - last.y) < STEP) return;
        points.push({ x: move.clientX, y: move.clientY });
        setLoop({ points: [...points], mode });
      };
      const stop = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('keydown', onKey, true);
      };
      const onUp = (up: PointerEvent) => {
        stop();
        setLoop(null);
        // Let go on the canvas: the click that follows would clear the selection
        if (up.button === 0) keepSelection();
        if (!cancelled) pick(points, mode);
      };
      const onCancel = () => { stop(); setLoop(null); };
      // Escape drops the loop; the button is still down, and its release must change nothing
      const onKey = (key: KeyboardEvent) => {
        if (key.key !== 'Escape' || cancelled) return;
        key.preventDefault();
        key.stopPropagation();
        cancelled = true;
        window.removeEventListener('pointermove', onMove);
        setLoop(null);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKey, true);
    };
    // Ctrl + right click on the empty canvas is the lasso's, not the browser's menu
    const onMenu = (e: MouseEvent) => { if (e.ctrlKey && onEmpty(e)) e.preventDefault(); };

    element.addEventListener('pointerdown', onDown, true);
    element.addEventListener('contextmenu', onMenu, true);
    return () => {
      element.removeEventListener('pointerdown', onDown, true);
      element.removeEventListener('contextmenu', onMenu, true);
    };
  }, [surface, enabled, flow, setSelection]);

  if (!loop || !surface.current) return null;
  const box = surface.current.getBoundingClientRect();
  const at = loop.points.map((p) => `${p.x - box.left},${p.y - box.top}`);
  const ink = loop.mode === 'add' ? '#FF2D55' : viewMode === 'schematic' ? '#222' : '#F5F5F5';
  return (
    <svg data-testid="lasso" data-mode={loop.mode} aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 5 }}>
      <polygon points={at.join(' ')} fill={loop.mode === 'add' ? 'rgba(255, 45, 85, 0.07)' : 'rgba(128, 128, 128, 0.1)'} stroke="none" />
      <polyline points={at.join(' ')} fill="none" stroke={ink} strokeWidth="1.5" strokeDasharray="5 4" strokeLinejoin="round" />
      {/* Where it will close: from the pointer back to the start */}
      {at.length > 1 && (
        <polyline points={`${at[at.length - 1]} ${at[0]}`} fill="none" stroke={ink} strokeOpacity="0.45" strokeWidth="1" strokeDasharray="2 4" />
      )}
    </svg>
  );
}
