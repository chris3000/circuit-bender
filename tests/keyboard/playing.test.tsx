/**
 * Playing the keyboard: from the computer's keys once KEYS is on (and not
 * before), and with the pointer on its keys on the cover. Playing is not an
 * edit: nothing goes on the undo history.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { CircuitProvider, useCircuit } from '@/context/CircuitContext';
import { Circuit } from '@/models/Circuit';
import { place } from '@/examples/circuits';
import { KeyboardPlayerProvider, PlayKeys, useKeyboardPlayer } from '@/views/Keyboard/KeyboardPlayer';
import { ALL_PARTS } from '../views/allParts';

let state: { note: number; gate: number; canUndo: boolean } = { note: 0, gate: 0, canUndo: false };
let player: ReturnType<typeof useKeyboardPlayer>;
function Watch({ id }: { id: string }) {
  const { circuit, canUndo } = useCircuit();
  const part = circuit.getComponent(id as never);
  state = { note: Number(part?.parameters.note), gate: Number(part?.parameters.gate), canUndo };
  player = useKeyboardPlayer();
  return null;
}

function setUp(withKeyboard = true) {
  const keys = place('keyboard', 0, 0);
  const circuit = withKeyboard ? new Circuit('k').addComponent(keys) : new Circuit('k').addComponent(place('resistor', 0, 0));
  render(
    <CircuitProvider initial={{ circuit, dirty: false }}>
      <KeyboardPlayerProvider>
        <PlayKeys />
        <Watch id={keys.id} />
        <input data-testid="text" />
      </KeyboardPlayerProvider>
    </CircuitProvider>,
  );
  return keys;
}
const key = (type: 'keyDown' | 'keyUp', code: string, target: Element = document.body) =>
  act(() => { (type === 'keyDown' ? fireEvent.keyDown : fireEvent.keyUp)(target, { code, key: code.slice(-1).toLowerCase() }); });

describe('playing the keyboard', () => {
  beforeEach(() => {
    const registry = ComponentRegistry.getInstance();
    registry.clear();
    for (const definition of ALL_PARTS) registry.register(definition);
  });
  afterEach(() => { state = { note: 0, gate: 0, canUndo: false }; });

  it('KEYS and MIDI are there only while the circuit has a keyboard', () => {
    setUp(false);
    expect(screen.queryByTestId('play-keys')).toBeNull();
  });

  it('the computer\'s keys play it once KEYS is on: A is the bottom C, X the octave above; let go, the gate falls and the note stays', () => {
    setUp();
    key('keyDown', 'KeyD');
    expect(state.gate).toBe(0);
    fireEvent.click(screen.getByTestId('play-keys-computer'));
    key('keyDown', 'KeyD');
    expect(state).toMatchObject({ note: 4, gate: 1 });
    key('keyDown', 'KeyG');
    expect(state).toMatchObject({ note: 7, gate: 1 });
    key('keyUp', 'KeyG');
    expect(state).toMatchObject({ note: 4, gate: 1 });
    key('keyUp', 'KeyD');
    expect(state).toMatchObject({ note: 4, gate: 0 });
    key('keyDown', 'KeyX');
    key('keyDown', 'KeyA');
    expect(state).toMatchObject({ note: 12, gate: 1 });
    key('keyUp', 'KeyA');
    expect(state.canUndo).toBe(false);
  });

  it('while KEYS is on, a letter that is not a note goes no further: no shortcut hears it', () => {
    setUp();
    let heard = 0;
    const listen = () => { heard++; };
    document.addEventListener('keydown', listen);
    key('keyDown', 'KeyR');
    expect(heard).toBe(1);
    fireEvent.click(screen.getByTestId('play-keys-computer'));
    key('keyDown', 'KeyR');
    key('keyDown', 'KeyB');
    expect(heard).toBe(1);
    // With Cmd or Ctrl it is still a shortcut
    act(() => { fireEvent.keyDown(window, { code: 'KeyZ', key: 'z', metaKey: true }); });
    document.removeEventListener('keydown', listen);
    expect(state.gate).toBe(0);
  });

  it('leaves a text box\'s typing alone, and stops when KEYS is turned off', () => {
    setUp();
    fireEvent.click(screen.getByTestId('play-keys-computer'));
    key('keyDown', 'KeyA', screen.getByTestId('text'));
    expect(state.gate).toBe(0);
    key('keyDown', 'KeyA');
    expect(state.gate).toBe(1);
    fireEvent.click(screen.getByTestId('play-keys-computer'));
    expect(state.gate).toBe(0);
  });

  it('keys held on the part and on the computer together: the newest sounds', () => {
    const keys = setUp();
    fireEvent.click(screen.getByTestId('play-keys-computer'));
    act(() => player.press(keys.id, 9, 'pointer'));
    key('keyDown', 'KeyA');
    expect(state.note).toBe(0);
    key('keyUp', 'KeyA');
    expect(state).toMatchObject({ note: 9, gate: 1 });
    act(() => player.release(keys.id, undefined, 'pointer'));
    expect(state.gate).toBe(0);
  });

  it('says so when the browser has no MIDI', () => {
    setUp();
    fireEvent.click(screen.getByTestId('play-keys-midi'));
    expect(screen.getByTestId('play-keys-midi').title).toContain('no MIDI');
  });
});
