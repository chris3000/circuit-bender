import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import type { CircuitNodeData } from '../useCircuitSync';
import { NodeFrame } from './NodeFrame';
import { useLibraryVersion } from '@/subcircuits/library';

/** The node type every component the player made is drawn with. */
export const SUBCIRCUIT_NODE = 'subcircuit';

/**
 * An instance of a component the player made: a box with its ports for legs
 * (double-click it to open it).
 * It is drawn again whenever the library changes, since a new name or
 * description changes nothing in the circuit itself.
 */
export const SubcircuitNode = memo(function SubcircuitNode({ data, selected }: NodeProps<CircuitNodeData>) {
  useLibraryVersion();
  return <NodeFrame component={data.component} viewMode={data.viewMode} selected={selected} />;
});
