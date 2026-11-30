/**
 * happy-dom's `history` does nothing, so tests of addresses get one that
 * behaves as a browser's does: push and replace change the address, Back
 * and Forward move through the entries and send `popstate`.
 */
type HappyWindow = Window & { happyDOM: { setURL: (url: string) => void } };

export function installMemoryHistory(start = '/'): void {
  const origin = window.location.origin;
  let entries = [start];
  let index = 0;
  const show = () => (window as HappyWindow).happyDOM.setURL(origin + entries[index]);
  const go = (delta: number) => {
    const next = Math.max(0, Math.min(entries.length - 1, index + delta));
    if (next === index) return;
    index = next;
    show();
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  const memory = {
    get length() { return entries.length; },
    state: null,
    scrollRestoration: 'auto',
    pushState: (_state: unknown, _title: string, url?: string | URL | null) => {
      if (url == null) return;
      entries = [...entries.slice(0, index + 1), String(url)];
      index = entries.length - 1;
      show();
    },
    replaceState: (_state: unknown, _title: string, url?: string | URL | null) => {
      if (url == null) return;
      entries[index] = String(url);
      show();
    },
    back: () => go(-1),
    forward: () => go(1),
    go: (delta = 0) => go(delta),
  };
  Object.defineProperty(window, 'history', { value: memory, configurable: true });
  show();
}
