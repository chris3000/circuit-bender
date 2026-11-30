/**
 * Which example a circuit on the canvas was opened from, so its address is
 * the example's (`/example/<name>`) until it is saved as a project of its
 * own, and stays so after a reload. Kept in this browser, for the last few
 * circuits only.
 */
const KEY = 'circuit_bender_origins';
const KEPT = 20;

type Origins = Array<[circuitId: string, slug: string]>;

function read(): Origins {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((e): e is [string, string] => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberExample(circuitId: string, slug: string): void {
  try {
    const list = [...read().filter(([id]) => id !== circuitId), [circuitId, slug] as [string, string]].slice(-KEPT);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Without storage the address is the workbench's after a reload; nothing is lost
  }
}

/** The example `circuitId` was opened from, or null. */
export function exampleOrigin(circuitId: string): string | null {
  return read().find(([id]) => id === circuitId)?.[1] ?? null;
}
