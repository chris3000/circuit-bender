/**
 * A drag let go of on the canvas ends in a click there (where the press and
 * the release meet), which React Flow takes for a click on nothing and clears
 * the selection. What the drag selected, or kept selected, stays selected:
 * that click is swallowed. Called as the drag is let go.
 */
export function keepSelection() {
  const swallow = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener('click', swallow, { capture: true, once: true });
  // The click comes straight after the release, or not at all
  setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
}
