/**
 * Keeps the address bar and the canvas in step, both ways:
 *
 * - An address that is arrived at (a link, a typed address, Back or Forward)
 *   opens what it names: the example, the saved project, the component. It
 *   goes through `useReplaceCircuit`, so unsaved work is asked about first,
 *   and if the person keeps it, the address goes back to it.
 * - What is on the canvas changing (an example from the menu, a save, a
 *   component opened or left) changes the address to match: a new history
 *   entry when the canvas has something else on it, in place otherwise.
 *
 * It also names the browser tab after what is open, and says so when an
 * address names nothing this browser has.
 */
import { useEffect, useRef, useState } from 'react';
import { useCircuit } from '@/context/CircuitContext';
import { useReplaceCircuit } from '@/views/ReplaceGuard';
import { SAVES_CHANGED, StorageManager } from '@/storage/StorageManager';
import { getSubcircuit } from '@/subcircuits/library';
import { canvasRoute, exampleBySlug, routePath, type Route } from './routes';
import { navigate } from './location';
import { exampleOrigin } from './origin';
import { openExample } from './openExample';

const storage = new StorageManager();

/** Rendered again whenever the saved circuits change (one deleted while it is open). */
function useSavesVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(SAVES_CHANGED, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(SAVES_CHANGED, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);
  return version;
}

export function RouteSync({ route }: { route: Route }) {
  const { project, editing, enterComponent, leaveComponent } = useCircuit();
  const replace = useReplaceCircuit();
  const saves = useSavesVersion();
  const [missing, setMissing] = useState<string | null>(null);
  // Something an address asked for is on its way (or the person is being asked about unsaved work)
  const pending = useRef<string | null>(null);
  // The address the canvas was last put at, by an address or by following it
  const settled = useRef<string | null>(null);
  // Which circuit, and which component in it, the canvas had last time: a change is a new history entry
  const identity = `${project.circuit.id}|${editing.join('/')}`;
  const lastIdentity = useRef(identity);
  const [retry, setRetry] = useState(0);

  const here = canvasRoute(project.circuit.id, editing, (id) => storage.isSaved(id), exampleOrigin);
  const want = routePath(route);
  const have = routePath(here);

  useEffect(() => {
    const moved = identity !== lastIdentity.current;
    lastIdentity.current = identity;
    if (route.kind === 'home') { settled.current = null; return; }
    if (want === have) { pending.current = null; settled.current = want; return; }
    if (pending.current === want) return;

    // A new address: open what it names
    if (settled.current !== want) {
      settled.current = want;
      const gaveUp = () => { pending.current = null; setRetry((r) => r + 1); };
      const leaveAll = () => { for (let i = 0; i < editing.length; i++) leaveComponent(); };
      let started = false;
      setMissing(null);
      switch (route.kind) {
        case 'workbench':
          // Whatever is on the bench: the address follows it
          break;
        case 'project':
          if (project.circuit.id === route.id) { started = editing.length > 0; leaveAll(); break; }
          {
            const saved = storage.loadCircuit(route.id);
            if (saved) { replace(saved, { onCancel: gaveUp }); started = true; }
            else setMissing('There is no saved project at that address in this browser. Projects are kept in the browser they were saved in: to take one elsewhere, export it to a file.');
          }
          break;
        case 'example':
          // The example as it was opened (once saved, it is a project of its own and the example opens afresh)
          if (exampleOrigin(project.circuit.id) === route.slug && !storage.isSaved(project.circuit.id)) { started = editing.length > 0; leaveAll(); break; }
          {
            const example = exampleBySlug(route.slug);
            if (example) { openExample(example, replace, gaveUp); started = true; }
            else setMissing('There is no example at that address. The examples are in the Examples menu.');
          }
          break;
        case 'component': {
          const at = editing.indexOf(route.id);
          if (at >= 0) {
            // Further in than that: back out to it
            for (let i = at + 1; i < editing.length; i++) leaveComponent();
            started = true;
          } else if (getSubcircuit(route.id)) {
            leaveAll();
            enterComponent(route.id);
            started = true;
          } else {
            setMissing('There is no component at that address in this browser. Components you make are kept in the browser you made them in.');
          }
          break;
        }
      }
      if (started) { pending.current = want; return; }
    }

    // The canvas is somewhere else: the address follows it
    settled.current = have;
    navigate(have, { replace: !moved });
  // `editing` and `project` are read through `identity` and `have`
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, have, identity, retry, saves]);

  // The tab is named after what is open
  useEffect(() => {
    const open = editing.length > 0 ? getSubcircuit(editing[editing.length - 1])?.name : project.circuit.name;
    document.title = route.kind === 'home' || !open ? 'Circuit Bender' : `${open} · Circuit Bender`;
  }, [route.kind, editing, project.circuit.name]);

  if (!missing || route.kind === 'home') return null;
  return (
    <div role="status" data-testid="route-missing"
      style={{
        position: 'fixed', top: 44, left: '50%', transform: 'translateX(-50%)', zIndex: 1500, maxWidth: 520,
        background: '#222', color: '#eee', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'flex-start',
        fontFamily: "'Courier New', Courier, monospace", fontSize: 12, lineHeight: 1.5, boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
      }}>
      <span><b style={{ color: '#FF2D55' }}>NOT FOUND.</b> {missing}</span>
      <button type="button" onClick={() => setMissing(null)} aria-label="Close"
        style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 14, fontFamily: 'inherit' }}>×</button>
    </div>
  );
}
