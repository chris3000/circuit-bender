/**
 * The app's addresses. Every project and every component has one of its own:
 *
 * - `/`: the front page.
 * - `/workbench`: whatever is on the canvas, when it is nothing kept (new work, a class's circuit).
 * - `/example/<name>`: an example that comes with the app, e.g. `/example/simple-oscillator`.
 * - `/project/<id>`: a circuit saved in this browser, by the id it was saved under.
 * - `/component/<id>`: a component (built in or the player's), with its inside open on the canvas.
 *
 * This file is the pure part: reading an address and writing one.
 */
import { exampleCircuits, type ExampleCircuit } from '@/examples/circuits';

export type Route =
  | { kind: 'home' }
  | { kind: 'workbench' }
  | { kind: 'project'; id: string }
  | { kind: 'example'; slug: string }
  | { kind: 'component'; id: string };

/** Where the app is served from: '/' unless it was built for a folder of a site. */
const BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

/** A name as it goes in an address: "Oscillator + Op-Amp" is "oscillator-op-amp". */
export const slugOf = (name: string): string =>
  name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The example at `/example/<slug>`, if there is one. */
export const exampleBySlug = (slug: string): ExampleCircuit | undefined =>
  exampleCircuits.find((example) => slugOf(example.name) === slug);

/** The route at a path. An address the app does not know is the front page. */
export function parseRoute(pathname: string): Route {
  const inside = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname.replace(/^\//, '');
  const [first, second] = inside.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  if (first === 'workbench' && second === undefined) return { kind: 'workbench' };
  if (first === 'project' && second) return { kind: 'project', id: second };
  if (first === 'example' && second) return { kind: 'example', slug: second };
  if (first === 'component' && second) return { kind: 'component', id: second };
  return { kind: 'home' };
}

/** The path of a route, from the root of the site. */
export function routePath(route: Route): string {
  switch (route.kind) {
    case 'home': return BASE;
    case 'workbench': return `${BASE}workbench`;
    case 'project': return `${BASE}project/${encodeURIComponent(route.id)}`;
    case 'example': return `${BASE}example/${encodeURIComponent(route.slug)}`;
    case 'component': return `${BASE}component/${encodeURIComponent(route.id)}`;
  }
}

export const exampleRoute = (example: ExampleCircuit): Route => ({ kind: 'example', slug: slugOf(example.name) });

/**
 * The address of what is on the canvas: the component whose inside is open
 * (the innermost), else the project if it is saved, else the example it was
 * opened from, else the workbench.
 */
export function canvasRoute(circuitId: string, editing: readonly string[], isSaved: (id: string) => boolean, exampleOf: (id: string) => string | null): Route {
  if (editing.length > 0) return { kind: 'component', id: editing[editing.length - 1] };
  if (isSaved(circuitId)) return { kind: 'project', id: circuitId };
  const slug = exampleOf(circuitId);
  if (slug && exampleBySlug(slug)) return { kind: 'example', slug };
  return { kind: 'workbench' };
}
