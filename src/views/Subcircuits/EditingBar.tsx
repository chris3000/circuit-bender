import { useCircuit } from '@/context/CircuitContext';
import { getSubcircuit, updateSubcircuit, useLibraryVersion } from '@/subcircuits/library';
import { isDebugPart } from '@/subcircuits/debug';
import styles from './Subcircuits.module.css';

/**
 * Above the canvas while a component's inside is open: which component it
 * is (and where it is used from, for one inside another), that a change here
 * reaches every copy of it, and the way back out. And its debug mode: while
 * it is on, every part added is a debug part (`subcircuits/debug.ts`); and a
 * switch for all its debug parts at once.
 */
export function EditingBar() {
  const { editing, leaveComponent, project, circuit, editCircuit } = useCircuit();
  useLibraryVersion();
  if (editing.length === 0) return null;
  const names = editing.map((id) => getSubcircuit(id)?.name ?? 'Component');
  const here = names[names.length - 1];
  const levels = (to: number) => { for (let i = editing.length; i > to; i--) leaveComponent(); };
  const id = editing[editing.length - 1];
  const debugMode = Boolean(getSubcircuit(id)?.debugMode);
  const debugParts = circuit.getComponents().filter(isDebugPart);
  const anyOn = debugParts.some((part) => part.debug === 'on');
  // Every debug part on or off: one undo step
  const switchAll = () => editCircuit((c) => debugParts.reduce(
    (next, part) => next.updateComponent(part.id, { debug: anyOn ? 'off' : 'on' }), c));
  return (
    <div className={styles.bar} role="region" aria-label="Editing a component" data-testid="editing-bar">
      <span className={styles.kind}>INSIDE</span>
      <span className={styles.path}>
        <button className={styles.crumb} onClick={() => levels(0)} title="Back to the circuit">{project.circuit.name}</button>
        {names.slice(0, -1).map((name, i) => (
          <span key={editing[i]}>
            {' › '}
            <button className={styles.crumb} onClick={() => levels(i + 1)}>{name}</button>
          </span>
        ))}
        {' › '}<span className={styles.here}>{here}</span>
      </span>
      <p className={styles.text}>
        {debugMode
          ? 'Debug mode: parts you add are debug parts, to try it out here. They are left out of the component.'
          : `Changes here reach every ${here} in every circuit. Add a Port for each wire that comes in or goes out.`}
      </p>
      {debugParts.length > 0 && (
        <button className={styles.debugAll} data-testid="debug-all" onClick={switchAll}
          title={`Switch every debug part ${anyOn ? 'off' : 'on'}`}>
          {anyOn ? 'Debug parts off' : 'Debug parts on'}
        </button>
      )}
      <button className={styles.debugMode} data-testid="debug-mode" aria-pressed={debugMode}
        onClick={() => updateSubcircuit(id, { debugMode: !debugMode || undefined })}
        title={debugMode ? 'Leave debug mode: parts you add are part of the component' : 'Debug mode: parts you add are only for trying the component out here'}>
        <span className={styles.debugLight} aria-hidden="true" />
        DEBUG
      </button>
      <button className={styles.done} data-testid="editing-done" onClick={leaveComponent}>Done</button>
    </div>
  );
}
