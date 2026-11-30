/**
 * The app's addresses: read and written the same way, one for every example,
 * and the address of whatever is on the canvas.
 */
import { describe, expect, it } from 'vitest';
import { exampleCircuits } from '@/examples/circuits';
import { canvasRoute, exampleBySlug, exampleRoute, parseRoute, routePath, slugOf, type Route } from '@/routing/routes';

describe('addresses', () => {
  it('are read as they are written', () => {
    const routes: Route[] = [
      { kind: 'home' }, { kind: 'workbench' }, { kind: 'project', id: 'V1StGXR8_Z5jdHi6B-myT' },
      { kind: 'example', slug: 'low-drone' }, { kind: 'component', id: 'sc_vco' }, { kind: 'project', id: 'a b/c' },
    ];
    for (const route of routes) expect(parseRoute(routePath(route))).toEqual(route);
    expect(routePath({ kind: 'component', id: 'sc_vco' })).toBe('/component/sc_vco');
    expect(routePath({ kind: 'example', slug: 'low-drone' })).toBe('/example/low-drone');
  });

  it('that the app does not know are the front page', () => {
    for (const path of ['/', '/nowhere', '/project', '/project/', '/workbench/extra', '']) expect(parseRoute(path)).toEqual({ kind: 'home' });
    expect(parseRoute('/project/abc/')).toEqual({ kind: 'project', id: 'abc' });
  });

  it('give every example one of its own, made from its name', () => {
    expect(slugOf('Oscillator + Op-Amp')).toBe('oscillator-op-amp');
    expect(slugOf('MFOS Weird Sound Generator')).toBe('mfos-weird-sound-generator');
    const slugs = exampleCircuits.map((e) => slugOf(e.name));
    expect(new Set(slugs).size).toBe(exampleCircuits.length);
    for (const example of exampleCircuits) {
      expect(slugOf(example.name)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(exampleBySlug((exampleRoute(example) as { slug: string }).slug)).toBe(example);
    }
    expect(exampleBySlug('no-such-thing')).toBeUndefined();
  });

  it('of the canvas: the open component, else the saved project, else the example it came from, else the workbench', () => {
    const saved = (id: string) => id === 'kept';
    const origin = (id: string) => (id === 'fresh' || id === 'kept' ? 'low-drone' : id === 'odd' ? 'gone' : null);
    expect(canvasRoute('kept', ['sc_a', 'sc_b'], saved, origin)).toEqual({ kind: 'component', id: 'sc_b' });
    expect(canvasRoute('kept', [], saved, origin)).toEqual({ kind: 'project', id: 'kept' });
    expect(canvasRoute('fresh', [], saved, origin)).toEqual({ kind: 'example', slug: 'low-drone' });
    expect(canvasRoute('odd', [], saved, origin)).toEqual({ kind: 'workbench' });
    expect(canvasRoute('new', [], saved, origin)).toEqual({ kind: 'workbench' });
  });
});
