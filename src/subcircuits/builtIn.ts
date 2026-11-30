/**
 * The components that come with the app (`src/examples/components.ts`: White
 * Noise, the VCO). They live in the library like the player's own, with fixed
 * ids, and the shelf keeps them in a section of their own. A copy of one
 * (Duplicate, Clone) has an id of its own, so it is the player's.
 */
export const WHITE_NOISE_ID = 'sc_white_noise';
export const VCO_ID = 'sc_vco';

const BUILT_IN = new Set([WHITE_NOISE_ID, VCO_ID]);

export const isBuiltIn = (id: string): boolean => BUILT_IN.has(id);
