/**
 * The address bar, as React state: `useLocationPath` follows it (links,
 * back and forward), `navigate` changes it without reloading the page.
 */
import { useSyncExternalStore } from 'react';

const CHANGED = 'circuit-bender:navigate';

function subscribe(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(CHANGED, listener);
  };
}

const current = () => window.location.pathname;

export function useLocationPath(): string {
  return useSyncExternalStore(subscribe, current, () => '/');
}

/** Go to `path` in the app. `replace`: in place of the address there now, so Back skips it. */
export function navigate(path: string, options: { replace?: boolean } = {}): void {
  if (path === window.location.pathname) return;
  if (options.replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * What a link in the app does on a plain click: go there without reloading.
 * A click with a modifier (a new tab, a new window) is left to the browser.
 */
export function followLink(e: React.MouseEvent<HTMLAnchorElement>): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = e.currentTarget.getAttribute('href');
  if (!href || /^[a-z]+:/i.test(href)) return;
  e.preventDefault();
  navigate(href);
  window.scrollTo?.(0, 0);
}
