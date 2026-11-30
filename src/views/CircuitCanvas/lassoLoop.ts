/**
 * Lasso selection, as in Blender: a loop drawn freehand round what is to be
 * picked (Ctrl + drag on the canvas adds to the selection, Ctrl + Shift +
 * drag takes away from it). A part is in the loop when its middle is, as an
 * object in Blender is when its origin is; a wire when the whole of it is.
 * The pure part, in canvas coordinates; `Lasso.tsx` is the gesture.
 */
import type { Position2D } from '@/types/circuit';
import type { WireRoutes } from './routing/useWireRoutes';

export type LassoMode = 'add' | 'remove';

/** Whether a point is inside the loop, which closes itself from its last point to its first (even-odd). */
export function insideLoop(point: Position2D, loop: readonly Position2D[]): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The area a loop closes round (its sign is which way it was drawn). */
export function loopArea(loop: readonly Position2D[]): number {
  let twice = 0;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) twice += (loop[j].x - loop[i].x) * (loop[j].y + loop[i].y);
  return Math.abs(twice) / 2;
}

/** What a loop takes in: the parts whose middle is in it, and the wires that lie wholly in it. */
export function lassoed(
  loop: readonly Position2D[], parts: ReadonlyArray<{ id: string; position: Position2D }>, routes: WireRoutes,
): { components: string[]; connections: string[] } {
  if (loop.length < 3) return { components: [], connections: [] };
  return {
    components: parts.filter((part) => insideLoop(part.position, loop)).map((part) => part.id),
    connections: [...routes].filter(([, route]) => route.points.length > 0 && route.points.every((p) => insideLoop(p, loop))).map(([id]) => id),
  };
}

/** The selection after a loop: what it took in added to what was selected, or taken from it. */
export function afterLasso<T extends string>(selected: readonly T[], taken: readonly string[], mode: LassoMode): T[] {
  const picked = new Set(taken);
  if (mode === 'remove') return selected.filter((id) => !picked.has(id));
  return [...selected, ...(taken as T[]).filter((id) => !selected.includes(id))];
}
