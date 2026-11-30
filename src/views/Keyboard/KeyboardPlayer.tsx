/**
 * Playing the keyboards in the circuit. Keys come from three places: the
 * pointer on a keyboard (on the canvas or the cover), the computer's keys and
 * a MIDI keyboard. Each keyboard part keeps the keys held on it
 * (`HeldKeys`), and the one that sounds becomes its `note` and `gate`: live
 * parameters, so the running circuit hears them at once. Playing is not
 * editing: nothing here is an undo step.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useCircuit } from '@/context/CircuitContext';
import { isTextField } from '@/utils/keyboard';
import { computerKey, HeldKeys, midiKey, OCTAVE_DOWN, OCTAVE_UP, type KeySource } from '@/utils/keyboardKeys';
import type { Circuit } from '@/models/Circuit';

export const KEYBOARD_TYPE = 'keyboard';

export interface KeyboardPlayer {
  /** A key down on one keyboard, or on every one (`partId` null). */
  press(partId: string | null, key: number, source: KeySource): void;
  /** A key let go; without `key`, every key from that source. */
  release(partId: string | null, key: number | undefined, source: KeySource): void;
}

const NOBODY: KeyboardPlayer = { press: () => {}, release: () => {} };
const PlayerContext = createContext<KeyboardPlayer>(NOBODY);

export const useKeyboardPlayer = () => useContext(PlayerContext);

const keyboardsIn = (circuit: Circuit) => circuit.getComponents().filter((c) => c.type === KEYBOARD_TYPE);

export function KeyboardPlayerProvider({ children }: { children: ReactNode }) {
  const { circuit, updateComponent } = useCircuit();
  const latest = useRef(circuit);
  latest.current = circuit;
  const held = useRef(new Map<string, HeldKeys>());
  /** What each keyboard was last told, so a change is sent before the circuit has caught up with the last one. */
  const told = useRef(new Map<string, { note: number; gate: number }>());

  const sound = useCallback((partId: string) => {
    const part = latest.current.getComponent(partId as never);
    if (!part || part.type !== KEYBOARD_TYPE) return;
    const sounding = held.current.get(partId)?.sounding ?? null;
    const before = told.current.get(partId) ?? { note: Number(part.parameters.note ?? 0), gate: Number(part.parameters.gate ?? 0) };
    // Let go, it keeps the note it had: only the gate falls
    const now = { note: sounding ?? before.note, gate: sounding === null ? 0 : 1 };
    if (now.note === before.note && now.gate === before.gate && Number(part.parameters.gate ?? 0) === now.gate) return;
    told.current.set(partId, now);
    updateComponent(part.id, { parameters: { ...part.parameters, ...now } }, { record: false });
  }, [updateComponent]);

  const each = useCallback((partId: string | null, act: (keys: HeldKeys) => void) => {
    const ids = partId === null ? keyboardsIn(latest.current).map((c) => c.id as string) : [partId];
    for (const id of ids) {
      let keys = held.current.get(id);
      if (!keys) held.current.set(id, keys = new HeldKeys());
      act(keys);
      sound(id);
    }
  }, [sound]);

  const player = useMemo<KeyboardPlayer>(() => ({
    press: (partId, key, source) => each(partId, (keys) => keys.press(source, key)),
    release: (partId, key, source) => each(partId, (keys) => keys.release(source, key)),
  }), [each]);

  // Another circuit: nothing is held on it, and what was told is forgotten
  useEffect(() => {
    const present = new Set(keyboardsIn(circuit).map((c) => c.id as string));
    for (const id of [...held.current.keys()]) if (!present.has(id)) { held.current.delete(id); told.current.delete(id); }
    for (const part of keyboardsIn(circuit)) {
      const t = told.current.get(part.id);
      if (t && (Number(part.parameters.note) !== t.note || Number(part.parameters.gate) !== t.gate)) told.current.delete(part.id);
    }
  }, [circuit]);

  return <PlayerContext.Provider value={player}>{children}</PlayerContext.Provider>;
}

/** The keys KEYS keeps for itself while it is on, notes or not. */
const TAKEN = /^(Key[A-Z]|Semicolon|Quote|BracketLeft|BracketRight)$/;

const BUTTON: React.CSSProperties = {
  border: 'none', cursor: 'pointer', padding: '4px 10px', borderRadius: '6px',
  fontFamily: "'Courier New', Courier, monospace", fontSize: '11px', fontWeight: 'bold', letterSpacing: '0.5px',
};

type MidiState = 'off' | 'asking' | 'on' | 'none' | 'refused';

/**
 * The header's KEYS and MIDI buttons, shown while the circuit has a
 * keyboard. KEYS plays it from the computer's keys (A to K and the row above
 * for the black keys; Z and X choose the octave): while it is on, the letter
 * keys belong to it, so none of them is a shortcut (R does not rotate, B does
 * not bend) until it is turned off. MIDI plays it from any MIDI keyboard plugged
 * in, after the browser has asked whether it may.
 */
export function PlayKeys() {
  const { circuit } = useCircuit();
  const player = useKeyboardPlayer();
  const present = keyboardsIn(circuit).length > 0;
  const [armed, setArmed] = useState(false);
  const [octave, setOctave] = useState(0);
  const [midi, setMidi] = useState<MidiState>('off');
  const [devices, setDevices] = useState(0);

  // The computer's keys
  useEffect(() => {
    if (!armed || !present) return;
    const down = new Map<string, number>();
    const take = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); };
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTextField(e.target)) return;
      if (e.code === OCTAVE_DOWN || e.code === OCTAVE_UP) { take(e); setOctave(e.code === OCTAVE_UP ? 1 : 0); return; }
      const key = down.get(e.code) ?? computerKey(e.code, octave);
      // Every letter is the keyboard's while KEYS is on, a note or not: none of them is a shortcut meanwhile
      if (key === null) { if (TAKEN.test(e.code)) take(e); return; }
      take(e);
      if (e.repeat || down.has(e.code)) return;
      down.set(e.code, key);
      player.press(null, key, 'computer');
    };
    const onUp = (e: KeyboardEvent) => {
      const key = down.get(e.code);
      if (key === undefined) { if (TAKEN.test(e.code) && !(e.metaKey || e.ctrlKey || e.altKey) && !isTextField(e.target)) take(e); return; }
      take(e);
      down.delete(e.code);
      player.release(null, key, 'computer');
    };
    const letGo = () => { down.clear(); player.release(null, undefined, 'computer'); };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', letGo);
      letGo();
    };
  }, [armed, present, octave, player]);

  // A MIDI keyboard ('asking' becoming 'on' is the same connection)
  const midiWanted = midi === 'asking' || midi === 'on';
  useEffect(() => {
    if (!midiWanted || !present) return;
    let access: MIDIAccess | null = null;
    let gone = false;
    const onMessage = (event: MIDIMessageEvent) => {
      const data = event.data;
      if (!data || data.length < 3) return;
      const command = data[0] & 0xf0;
      if (command === 0x90 && data[2] > 0) player.press(null, midiKey(data[1]), 'midi');
      else if (command === 0x80 || command === 0x90) player.release(null, midiKey(data[1]), 'midi');
    };
    const attach = () => {
      if (!access) return;
      for (const input of access.inputs.values()) input.onmidimessage = onMessage;
      setDevices(access.inputs.size);
    };
    navigator.requestMIDIAccess().then((granted) => {
      if (gone) return;
      access = granted;
      access.onstatechange = attach;
      attach();
      setMidi('on');
    }, () => { if (!gone) setMidi('refused'); });
    return () => {
      gone = true;
      if (access) {
        access.onstatechange = null;
        for (const input of access.inputs.values()) input.onmidimessage = null;
      }
      player.release(null, undefined, 'midi');
    };
  }, [midiWanted, present, player]);

  if (!present) return null;

  const toggleMidi = () => {
    if (midi === 'asking' || midi === 'on') { setMidi('off'); return; }
    setMidi(typeof navigator.requestMIDIAccess === 'function' ? 'asking' : 'none');
  };
  const midiTitle = {
    off: 'Play the keyboard from a MIDI keyboard plugged into this computer',
    asking: 'Waiting for the browser to allow MIDI',
    on: devices === 1 ? 'Playing from 1 MIDI device (click to stop)' : `Playing from ${devices} MIDI devices (click to stop)`,
    none: 'This browser has no MIDI: try Chrome or Edge',
    refused: 'The browser did not allow MIDI. Click to ask again',
  }[midi];

  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }} data-testid="play-keys">
      <button type="button" aria-pressed={armed} data-testid="play-keys-computer"
        title={armed
          ? `Playing from the computer's keys: A to K, and W E T Y U for the black keys. Z and X for the ${octave ? 'lower' : 'upper'} octave. Click to stop`
          : "Play the keyboard from the computer's keys"}
        onClick={() => setArmed((a) => !a)}
        style={{ ...BUTTON, background: armed ? '#FF2D55' : '#333', color: armed ? 'white' : '#FF2D55' }}>
        KEYS{armed ? (octave ? ' ▲' : ' ▼') : ''}
      </button>
      <button type="button" aria-pressed={midi === 'on'} data-testid="play-keys-midi" title={midiTitle} onClick={toggleMidi}
        style={{
          ...BUTTON,
          background: midi === 'on' ? '#FF2D55' : '#333',
          color: midi === 'on' ? 'white' : midi === 'none' || midi === 'refused' ? '#888' : '#FF2D55',
        }}>
        MIDI{midi === 'on' ? ` ${devices}` : ''}
      </button>
    </div>
  );
}
