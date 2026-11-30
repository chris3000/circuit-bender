/**
 * The components the player has made: each is a circuit of its own, with
 * ports for legs, used in other circuits as a single part. A circuit holds
 * only a reference to one (a part whose type is `subcircuit:<id>`), so a
 * change made here reaches every place it is used, in every circuit.
 *
 * The library is kept in this browser. Each component is registered with the
 * part registry under its own type, so the shelf, the canvas, the router and
 * the inspector treat it like any other part.
 */
import { useSyncExternalStore } from 'react';
import { nanoid } from 'nanoid';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import type { Component, Connection } from '@/types/circuit';
import { subcircuitDefinition } from './definition';

/** A part inside a component, as it is kept: everything but the simulation's runtime state. */
export type StoredPart = Omit<Component, 'state'>;

export interface Subcircuit {
  id: string;
  name: string;
  /** What it does, in the player's words. May be empty. */
  description: string;
  /** What is inside, ports included, where it was drawn. */
  components: StoredPart[];
  connections: Connection[];
  created: string;
  modified: string;
  /**
   * Taken off the shelf. It is kept, so that circuits that still use it go
   * on working, and it can be put back.
   */
  removed?: boolean;
  /** Debug mode: every part added to the inside is a debug part (`debug.ts`). */
  debugMode?: boolean;
}

const TYPE_PREFIX = 'subcircuit:';
const STORAGE_KEY = 'circuit_bender_subcircuits';

/** The part type of a component's instances. */
export const subcircuitType = (id: string): string => `${TYPE_PREFIX}${id}`;

/** The component a part type is an instance of, or null for any other part. */
export function subcircuitIdOf(type: string): string | null {
  return type.startsWith(TYPE_PREFIX) ? type.slice(TYPE_PREFIX.length) : null;
}

export const isSubcircuitType = (type: string): boolean => type.startsWith(TYPE_PREFIX);

const library = new Map<string, Subcircuit>();
const listeners = new Set<() => void>();
let version = 0;

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function' ? localStorage : null;
  } catch {
    return null;
  }
}

function persist(): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify([...library.values()]));
  } catch {
    // A full or switched-off storage: the library still works until the page is closed
  }
}

function changed(): void {
  version += 1;
  for (const listener of [...listeners]) listener();
}

function register(sub: Subcircuit): void {
  ComponentRegistry.getInstance().set(subcircuitDefinition(sub));
}

const isPart = (p: unknown): p is StoredPart => typeof p === 'object' && p !== null
  && typeof (p as StoredPart).id === 'string' && typeof (p as StoredPart).type === 'string'
  && Array.isArray((p as StoredPart).pins);

/** Whether something read from storage or a file is a component, well enough to use. */
export function isSubcircuit(value: unknown): value is Subcircuit {
  const sub = value as Subcircuit;
  return typeof value === 'object' && value !== null
    && typeof sub.id === 'string' && /^[\w-]+$/.test(sub.id) && typeof sub.name === 'string'
    && Array.isArray(sub.components) && sub.components.every(isPart) && Array.isArray(sub.connections);
}

/** Read the library from storage and register its components. Called once at startup. */
export function loadLibrary(): void {
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    const stored: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(stored)) {
      for (const sub of stored) {
        if (!isSubcircuit(sub)) continue;
        const kept: Subcircuit = { ...sub, description: typeof sub.description === 'string' ? sub.description : '' };
        library.set(kept.id, kept);
        register(kept);
      }
    }
  } catch {
    // Nothing to load
  }
  changed();
}

/** Every component, in the order they were made; those taken off the shelf only when asked for. */
export function listSubcircuits(options: { removed?: boolean } = {}): Subcircuit[] {
  return [...library.values()].filter((sub) => options.removed || !sub.removed);
}

export function getSubcircuit(id: string): Subcircuit | undefined {
  return library.get(id);
}

const sameContent = (a: Subcircuit, b: Subcircuit) => JSON.stringify({ ...a, modified: '' }) === JSON.stringify({ ...b, modified: '' });

/**
 * Add a component, or change one: every instance of it follows. Saving what
 * is already there changes nothing.
 */
export function saveSubcircuit(sub: Subcircuit): void {
  const old = library.get(sub.id);
  if (old && sameContent(old, sub)) return;
  const kept = { ...sub, modified: new Date().toISOString() };
  library.set(sub.id, kept);
  register(kept);
  persist();
  changed();
}

/** Change some of a component's fields. */
export function updateSubcircuit(id: string, changes: Partial<Omit<Subcircuit, 'id'>>): void {
  const old = library.get(id);
  if (old) saveSubcircuit({ ...old, ...changes });
}

/** A new, empty-named component id. */
export const newSubcircuitId = (): string => `sc_${nanoid(10)}`;

/** A name no component on the shelf has yet: "Component 3", or "Tone copy 2". */
export function freshName(base: string): string {
  const taken = new Set(listSubcircuits().map((s) => s.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/**
 * A copy of a component, with no link to it: changing either leaves the
 * other as it is. The parts inside keep their ids, so the copy's legs are
 * the same as the original's and an instance can be switched to it without
 * losing a wire.
 */
export function duplicateSubcircuit(id: string): Subcircuit | null {
  const original = library.get(id);
  if (!original) return null;
  const now = new Date().toISOString();
  const copy: Subcircuit = {
    ...original,
    id: newSubcircuitId(),
    name: freshName(`${original.name} copy`),
    created: now, modified: now, removed: undefined,
  };
  saveSubcircuit(copy);
  return library.get(copy.id)!;
}

/** Take a component off the shelf, or put it back. Circuits that use it keep working either way. */
export function setSubcircuitRemoved(id: string, removed: boolean): void {
  updateSubcircuit(id, { removed: removed || undefined });
}

/**
 * Add components that came with a circuit file. One already here (the same
 * id) is left as it is: it is the same component, and this browser's copy
 * of it is the one being worked on.
 */
export function adoptSubcircuits(subs: Subcircuit[]): void {
  let added = false;
  for (const sub of subs) {
    if (library.has(sub.id)) continue;
    const kept = { ...sub, description: sub.description ?? '' };
    library.set(sub.id, kept);
    register(kept);
    added = true;
  }
  if (added) { persist(); changed(); }
}

/** The components `id` has inside it, at any depth (not itself, unless it is inside itself). */
export function nestedSubcircuits(id: string): Set<string> {
  const found = new Set<string>();
  const visit = (at: string) => {
    for (const part of library.get(at)?.components ?? []) {
      const inner = subcircuitIdOf(part.type);
      if (inner && !found.has(inner)) { found.add(inner); visit(inner); }
    }
  };
  visit(id);
  return found;
}

/** Every component a set of parts uses, those inside them included. */
export function usedSubcircuits(parts: ReadonlyArray<{ type: string }>): Subcircuit[] {
  const ids = new Set<string>();
  for (const part of parts) {
    const id = subcircuitIdOf(part.type);
    if (!id || ids.has(id)) continue;
    ids.add(id);
    for (const inner of nestedSubcircuits(id)) ids.add(inner);
  }
  return [...ids].map((id) => library.get(id)).filter((sub): sub is Subcircuit => sub !== undefined);
}

/** Whether a part of type `type` may go inside each of `editing` without a component ending up inside itself. */
export function fitsInside(type: string, editing: readonly string[]): boolean {
  const id = subcircuitIdOf(type);
  if (!id || editing.length === 0) return true;
  if (editing.includes(id)) return false;
  const nested = nestedSubcircuits(id);
  return !editing.some((e) => nested.has(e));
}

export function subscribeLibrary(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** A number that changes whenever the library does. */
export const libraryVersion = (): number => version;

/** Re-render when the library changes; returns its version. */
export function useLibraryVersion(): number {
  return useSyncExternalStore(subscribeLibrary, libraryVersion, libraryVersion);
}

/** Forget every component (tests). */
export function clearLibrary(): void {
  const registry = ComponentRegistry.getInstance();
  for (const id of library.keys()) registry.unregister(subcircuitType(id));
  library.clear();
  try { storage()?.removeItem(STORAGE_KEY); } catch { /* nothing kept */ }
  changed();
}
