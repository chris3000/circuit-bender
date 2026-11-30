import type { ComponentModel } from './ComponentModel';

/** The type a component's outline has in a circuit sent to the simulation. */
export const SUBCIRCUIT_OUTLINE = 'subcircuit';

/**
 * A part that is nothing but a place where wires meet: a component's port,
 * and the outline of a component in a circuit (its legs, each joined to its
 * port inside). It stamps nothing, so its pins are only nodes.
 */
export class JoinModel implements ComponentModel {
  readonly nonlinear = false;

  constructor(readonly type: string) {}

  getInternalNodeCount(): number { return 0; }
  getBranchCount(): number { return 0; }
  init(_pinNodes: number[], _internalNodeStart: number, _branchStart: number, _params: Record<string, number>): void {}
  stampMatrix(_G: Float64Array[], _dt: number, _be: boolean): void {}
  convergenceError(_xOld: Float64Array, _xNew: Float64Array): number { return 0; }
  reset(): void {}
}
