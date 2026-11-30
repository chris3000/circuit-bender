/**
 * The components that come with the app (the shelf's "Built-in components").
 * They are put in the library at startup, and again by an example that uses
 * one (if it is not there already), so each can be looked inside, changed and
 * used again like one the player made.
 */
import type { Component, Connection, ComponentId } from '@/types/circuit';
import { VCO_ID, WHITE_NOISE_ID } from '@/subcircuits/builtIn';
import type { StoredPart, Subcircuit } from '@/subcircuits/library';
import { capacitor, connect, ground, place, pot, resistor } from './circuits';

/** Pins of the 2N3904, and of the supply. */
const Q = { B: 0, C: 1, E: 2 };

/** A part with an id of its own choosing: a component's legs are named after its ports' ids, which must not change. */
const named = <T extends Component>(id: string, part: T): T => ({ ...part, id: id as ComponentId });

const stored = (parts: Component[]): StoredPart[] => parts.map((part) => {
  const { state: _state, ...kept } = part;
  void _state;
  return kept;
});


/**
 * Ray Wilson's white noise generator (Make: Analog Synthesizers, figure 6-6,
 * the Noise Toaster's): a 2N3904 with its base grounded and its emitter
 * pulled up through 1 MΩ, so the base-emitter junction breaks down backwards
 * and hisses, then two transistor stages, each with 470 kΩ from collector to
 * base, to make the hiss loud enough. A capacitor and a resistor to ground
 * after the last stage put OUT about 0 V, as an output should be.
 */
export function whiteNoiseComponent(): Subcircuit {
  const power = named('wn_power', place('port', 120, 60, { rotation: 90, label: 'POWER', parameters: { side: 2 } }));
  const out = named('wn_out', place('port', 900, 200, { rotation: 180, label: 'OUT', parameters: { side: 1 } }));

  // The noise source
  // Turned over: the emitter up, under its 1 MΩ, and the base to the right, down to ground
  const r8 = named('wn_r8', resistor(1e6, 120, 180, 90));
  const q5 = named('wn_q5', place('2n3904', 120, 300, { rotation: 180 }));
  const q5Ground = named('wn_q5_gnd', ground(180, 380));
  const c3 = named('wn_c3', capacitor(0.1e-6, 240, 240));

  // First stage
  const q2 = named('wn_q2', place('2n3904', 380, 360));
  const r9 = named('wn_r9', resistor(10e3, 380, 200, 90));
  const r10 = named('wn_r10', resistor(470e3, 300, 280));
  const q2Ground = named('wn_q2_gnd', ground(380, 440));
  const c7 = named('wn_c7', capacitor(0.1e-6, 460, 280));

  // Second stage
  const r25 = named('wn_r25', resistor(100e3, 560, 360));
  const q6 = named('wn_q6', place('2n3904', 680, 360));
  const r15 = named('wn_r15', resistor(10e3, 680, 200, 90));
  const r19 = named('wn_r19', resistor(470e3, 600, 280));
  const q6Ground = named('wn_q6_gnd', ground(680, 440));

  // Out, about 0 V
  const coupling = named('wn_cout', capacitor(1e-6, 780, 280));
  const load = named('wn_rload', resistor(100e3, 840, 360, 90));
  const loadGround = named('wn_load_gnd', ground(840, 440));

  const components = [power, out, r8, q5, q5Ground, c3, q2, r9, r10, q2Ground, c7, r25, q6, r15, r19, q6Ground, coupling, load, loadGround];
  const connections: Connection[] = [
    connect(power, 0, r8, 0), connect(r8, 1, q5, Q.E), connect(q5, Q.B, q5Ground, 0), connect(q5, Q.E, c3, 0),
    connect(c3, 1, q2, Q.B),
    connect(power, 0, r9, 0), connect(r9, 1, q2, Q.C), connect(r10, 1, q2, Q.C), connect(r10, 0, q2, Q.B), connect(q2, Q.E, q2Ground, 0),
    connect(q2, Q.C, c7, 0), connect(c7, 1, r25, 0), connect(r25, 1, q6, Q.B),
    connect(power, 0, r15, 0), connect(r15, 1, q6, Q.C), connect(r19, 1, q6, Q.C), connect(r19, 0, q6, Q.B), connect(q6, Q.E, q6Ground, 0),
    connect(q6, Q.C, coupling, 0), connect(coupling, 1, out, 0), connect(coupling, 1, load, 0), connect(load, 1, loadGround, 0),
  ];
  const now = new Date(0).toISOString();
  return {
    id: WHITE_NOISE_ID,
    name: 'White Noise',
    description: "Hiss from a transistor's junction broken down backwards, made louder by two transistor stages: Ray Wilson's noise source. "
      + 'It needs 9 V on POWER. On a run-down 6 V battery it is silent',
    components: stored(components),
    connections,
    created: now,
    modified: now,
  };
}

/** Where the trimmer inside is set: the bottom key, 0 V on CV, plays C3. */
export const VCO_TUNE = 0.86;

/** Pins of the CD4093's first gate and the CD4013's first flip-flop. */
const NAND = { A: 0, B: 1, Y: 8, VDD: 12, VSS: 13 };
const FLIP = { D: 0, CLK: 1, SET: 2, RST: 3, Q: 8, NOT_Q: 9, VDD: 12, VSS: 13 };

/**
 * A voltage-controlled oscillator that goes up an octave for each volt on CV,
 * so a keyboard plays it in tune. A transistor turns the voltage on its base
 * into a current that doubles for every 18 mV more, and the 51 kΩ and 1 kΩ
 * at its base make one volt on CV into 18 mV. That current empties a 10 nF
 * capacitor at a steady rate, a CD4093 gate refills it through a diode each
 * time it is low enough, and a CD4013 flip-flop turns the gate's short pulses
 * into a square wave at half their rate. GATE is the gate's other input: low,
 * it holds the capacitor full and the oscillator still. TUNE, a trimmer in
 * the transistor's bias, sets the pitch of 0 V.
 */
export function vcoComponent(): Subcircuit {
  // CV above GATE, as on the keyboard, so the wires from it do not cross
  const cv = named('vco_cv', place('port', 40, 200, { label: 'CV', parameters: { side: 0 } }));
  const gate = named('vco_gate', place('port', 40, 350, { label: 'GATE', parameters: { side: 0 } }));
  const power = named('vco_power', place('port', 100, 40, { rotation: 90, label: 'POWER', parameters: { side: 2 } }));
  const out = named('vco_out', place('port', 960, 330, { rotation: 180, label: 'OUT', parameters: { side: 1 } }));

  // Volts to current: one volt on CV is 18 mV on the base, an octave
  const tune = named('vco_tune', pot('TUNE', 1e3, VCO_TUNE, 160, 120));
  const r2 = named('vco_r2', resistor(15e3, 240, 140, 90));
  const r1 = named('vco_r1', resistor(51e3, 160, 200));
  const r3 = named('vco_r3', resistor(1e3, 300, 260, 90));
  const r3Ground = named('vco_r3_gnd', ground(300, 340));
  const q = named('vco_q', place('2n3904', 380, 200));
  const qGround = named('vco_q_gnd', ground(380, 280));

  // The capacitor it empties, and the gate that refills it
  const c = named('vco_c', capacitor(10e-9, 480, 420, 90));
  const cGround = named('vco_c_gnd', ground(480, 480));
  const nand = named('vco_nand', place('cd4093', 600, 400));
  const nandGround = named('vco_nand_gnd', ground(680, 300));
  const refill = named('vco_refill', resistor(1e3, 620, 240));
  const diode = named('vco_d', place('1n914', 520, 240, { rotation: 180 }));

  // Half the rate, as a square wave
  const flip = named('vco_ff', place('cd4013', 840, 400));
  const flipGround = named('vco_ff_gnd', ground(900, 300));
  const flipRest = named('vco_ff_rest', ground(760, 520));

  const components = [cv, gate, power, out, r1, tune, r2, r3, r3Ground, q, qGround, c, cGround, nand, nandGround, refill, diode, flip, flipGround, flipRest];
  const connections: Connection[] = [
    connect(cv, 0, r1, 0), connect(r1, 1, q, Q.B),
    connect(power, 0, tune, 0), connect(tune, 1, r2, 0), connect(r2, 1, q, Q.B), connect(r3, 0, q, Q.B), connect(r3, 1, r3Ground, 0),
    connect(q, Q.E, qGround, 0), connect(q, Q.C, nand, NAND.A), connect(c, 0, nand, NAND.A), connect(c, 1, cGround, 0),
    connect(gate, 0, nand, NAND.B),
    connect(nand, NAND.Y, refill, 1), connect(refill, 0, diode, 0), connect(diode, 1, nand, NAND.A),
    connect(power, 0, nand, NAND.VDD), connect(nand, NAND.VSS, nandGround, 0),
    connect(nand, NAND.Y, flip, FLIP.CLK), connect(flip, FLIP.NOT_Q, flip, FLIP.D),
    connect(flip, FLIP.SET, flipRest, 0), connect(flip, FLIP.RST, flipRest, 0),
    connect(power, 0, flip, FLIP.VDD), connect(flip, FLIP.VSS, flipGround, 0),
    connect(flip, FLIP.Q, out, 0),
  ];
  const now = new Date(0).toISOString();
  return {
    id: VCO_ID,
    name: 'VCO',
    description: 'An oscillator that goes up an octave for each volt more on CV, so a keyboard plays it in tune: 0 V is C3. '
      + 'It plays a square wave while GATE is high, and runs on 9 V on POWER. TUNE, a trimmer inside, sets its pitch',
    components: stored(components),
    connections,
    created: now,
    modified: now,
  };
}

export { VCO_ID, WHITE_NOISE_ID };

/** Every component that comes with the app: put on the shelf at startup, whatever example has been opened. */
export const builtInComponents = (): Subcircuit[] => [whiteNoiseComponent(), vcoComponent()];
