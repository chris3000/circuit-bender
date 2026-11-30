import { exampleToCircuit } from '@/examples/load';
import type { ExampleCircuit } from '@/examples/circuits';
import type { Circuit } from '@/models/Circuit';
import { rememberExample } from './origin';
import { slugOf } from './routes';

/**
 * Put an example on the canvas (through `replace`, which asks first if there
 * are unsaved changes), remembering where it came from: its address is then
 * the example's.
 */
export function openExample(example: ExampleCircuit, replace: (circuit: Circuit, options?: { onCancel?: () => void }) => void, onCancel?: () => void): void {
  const circuit = exampleToCircuit(example);
  rememberExample(circuit.id, slugOf(example.name));
  replace(circuit, { onCancel });
}
