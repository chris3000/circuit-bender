/**
 * The front page: every example, component and saved project is there, each
 * linking to its own address, and a link is followed without a reload.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { Circuit } from '@/models/Circuit';
import { exampleCircuits, place } from '@/examples/circuits';
import { builtInComponents } from '@/examples/components';
import { adoptSubcircuits, clearLibrary, saveSubcircuit, newSubcircuitId } from '@/subcircuits/library';
import { StorageManager } from '@/storage/StorageManager';
import { SYLLABUS } from '@/classes/syllabus';
import { FrontPage } from '@/views/FrontPage/FrontPage';
import { slugOf } from '@/routing/routes';
import { ALL_PARTS } from './allParts';
import { installMemoryHistory } from '../routing/memoryHistory';

const links = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'));

describe('the front page', () => {
  beforeEach(() => {
    const registry = ComponentRegistry.getInstance();
    registry.clear();
    for (const definition of ALL_PARTS) registry.register(definition);
    localStorage.clear();
    clearLibrary();
    adoptSubcircuits(builtInComponents());
    installMemoryHistory();
  });
  afterEach(cleanup);

  it('links every example to its own address, drawn', () => {
    render(<FrontPage />);
    for (const example of exampleCircuits) expect(links()).toContain(`/example/${slugOf(example.name)}`);
    const card = screen.getAllByRole('link').find((a) => a.getAttribute('href') === '/example/low-drone' && within(a).queryByRole('heading'))!;
    expect(within(card).getByRole('img')).toBeInTheDocument();
  });

  it('links every component, built in and the player\'s, to its own address', () => {
    const id = newSubcircuitId();
    saveSubcircuit({ id, name: 'My Fuzz', description: 'Grit', components: [], connections: [], created: '', modified: '' });
    render(<FrontPage />);
    for (const target of ['/component/sc_vco', '/component/sc_white_noise', `/component/${id}`]) expect(links()).toContain(target);
    expect(screen.getByText('My Fuzz').parentElement).toHaveTextContent('YOURS');
  });

  it('lists the projects saved in this browser, newest first, and follows a saved one as it appears', () => {
    render(<FrontPage />);
    expect(screen.getByTestId('no-projects')).toBeInTheDocument();
    const older = new Circuit('Older').addComponent(place('resistor', 0, 0));
    const newer = new Circuit('Newer').addComponent(place('resistor', 0, 0));
    act(() => {
      new StorageManager().saveCircuit(Circuit.fromJSON({ ...older.toJSON(), metadata: { ...older.metadata, modified: '2026-01-01T00:00:00Z' } }));
      new StorageManager().saveCircuit(Circuit.fromJSON({ ...newer.toJSON(), metadata: { ...newer.metadata, modified: '2026-06-01T00:00:00Z' } }));
    });
    const projects = links().filter((href) => href?.startsWith('/project/'));
    expect(projects).toEqual([`/project/${newer.id}`, `/project/${older.id}`]);
  });

  it('shows the course and the parts', () => {
    render(<FrontPage />);
    for (const unit of SYLLABUS) for (const c of unit.classes) expect(screen.getAllByText(c.title).length).toBeGreaterThan(0);
    expect(screen.getByText('Resistor')).toBeInTheDocument();
    expect(screen.getByText('Keyboard')).toBeInTheDocument();
  });

  it('follows a link without reloading the page; a click for a new tab is left to the browser', () => {
    render(<FrontPage />);
    const link = screen.getAllByRole('link').find((a) => a.getAttribute('href') === '/example/high-chirp')!;
    expect(fireEvent.click(link, { metaKey: true })).toBe(true);
    expect(window.location.pathname).toBe('/');
    expect(fireEvent.click(link)).toBe(false);
    expect(window.location.pathname).toBe('/example/high-chirp');
  });
});
