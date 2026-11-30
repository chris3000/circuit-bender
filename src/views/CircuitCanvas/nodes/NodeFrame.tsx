import { useCallback, useId, useState, type ReactNode } from 'react';
import { Handle, Position, useUpdateNodeInternals } from 'reactflow';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import type { Component } from '@/types/circuit';
import { outlineBox, OUTLINE_PAD, pinLayout, rotateDimensions, type ViewMode } from '../routing/layout';
import type { Side } from '../routing/router';
import { pinTooltip } from './pinTooltip';
import { RotateHandle, SETTLE_MS, type Spin } from './RotateHandle';
import { NodeLabel, NAME_PLACEHOLDER } from './NodeLabel';
import { DebugBadge } from './DebugBadge';
import { OVERLOADED, useInstruments } from '@/views/Instruments';

const HANDLE_POSITION: Record<Side, Position> = {
  left: Position.Left, right: Position.Right, top: Position.Top, bottom: Position.Bottom,
};

interface NodeFrameProps {
  component: Component;
  viewMode: ViewMode;
  selected: boolean;
  cursor?: string;
  onSymbolClick?: (e: React.MouseEvent) => void;
  /** SVG drawn behind the symbol, not rotated with it. */
  underlay?: ReactNode;
  /** SVG drawn over the symbol, not rotated with it. */
  overlay?: ReactNode;
  /** HTML placed over the node (editors, drag targets). */
  children?: ReactNode;
}

/** What every part on the canvas has: its symbol, selection outline, turn handle, name and pins. */
export function NodeFrame({
  component, viewMode, selected, cursor = 'grab', onSymbolClick, underlay, overlay, children,
}: NodeFrameProps) {
  // Looked up each time: a component the player made is registered again whenever it changes
  const definition = ComponentRegistry.getInstance().get(component.type);
  const overloaded = useInstruments().overloaded.has(component.id);
  // Turned by its handle and not yet let go: the whole part is drawn turned
  const [spin, setSpinning] = useState<Spin | null>(null);
  // React Flow measures where the pins are; once the part has stopped turning, it measures again
  const updateNodeInternals = useUpdateNodeInternals();
  const stripes = `debug-stripes-${useId().replace(/[^\w-]/g, '')}`;
  const setSpin = useCallback((next: Spin | null) => {
    setSpinning(next);
    if (!next) requestAnimationFrame(() => updateNodeInternals(component.id));
  }, [component.id, updateNodeInternals]);
  if (!definition) return null;
  const symbol = definition[viewMode].symbol;
  const raw = definition[viewMode].dimensions;
  const rotation = component.rotation || 0;
  const { width, height } = rotateDimensions(raw.width, raw.height, rotation);

  // The outline goes round everything the part shows, its value and name
  // included (the "+ name" offer too, while selected), so it never crosses text
  const shownName = component.label || (selected ? NAME_PLACEHOLDER : null);
  const box = outlineBox(component, viewMode, shownName)
    ?? { left: -width / 2 - OUTLINE_PAD, right: width / 2 + OUTLINE_PAD, top: -height / 2 - OUTLINE_PAD, bottom: height / 2 + OUTLINE_PAD };
  const outline = {
    x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top, rx: 6,
  };

  // A debug part (inside a component, only for trying it out) is drawn on stripes in a dashed box
  const debug = component.debug;
  const ink = viewMode === 'schematic' ? '34, 34, 34' : '255, 255, 255';

  return (
    <div data-part-frame="" data-spinning={spin ? '' : undefined} data-debug={debug}
      className={debug === 'off' ? 'part-debug-off' : undefined}
      style={{
        width, height, position: 'relative', cursor,
        ...(spin && {
          transform: `rotate(${spin.degrees}deg)`,
          transition: spin.easing ? `transform ${SETTLE_MS}ms ease-out` : undefined,
        }),
      }}>
      {selected && <RotateHandle componentId={component.id} corner={{ x: width / 2 + box.right, y: height / 2 + box.top }} onSpin={setSpin} />}
      {debug && <DebugBadge componentId={component.id} state={debug} corner={{ x: width / 2 + box.left, y: height / 2 + box.top }} />}
      <svg
        width={width} height={height}
        viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}
        style={{ display: 'block', overflow: 'visible' }}
        onClick={onSymbolClick}
      >
        {debug && (
          <>
            <defs>
              <pattern id={stripes} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke={`rgba(${ink}, 0.13)`} strokeWidth="2.5" />
              </pattern>
            </defs>
            <rect {...outline} data-testid="debug-outline" fill={`url(#${stripes})`}
              stroke={`rgba(${ink}, 0.6)`} strokeWidth="1.2" strokeDasharray="2 3" pointerEvents="none" />
          </>
        )}
        {selected
          ? <rect {...outline} data-testid="selection-outline" fill="rgba(255, 45, 85, 0.06)"
            stroke="#FF2D55" strokeWidth="1.5" strokeDasharray="4 3" pointerEvents="none" />
          // Shown by CSS while the pointer is over the part: what a click would pick up
          : <rect {...outline} className="part-hover-outline" fill="none"
            stroke={viewMode === 'schematic' ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.45)'} strokeWidth="1" pointerEvents="none" />}
        {underlay}
        <g transform={rotation ? `rotate(${rotation})` : undefined}
          className={rotation === 90 || rotation === 180 ? 'symbol-upright-text' : undefined}>
          {symbol.render(component.parameters)}
        </g>
        {overlay}
      </svg>
      {children}
      {overloaded && (
        // Driven harder than a real one would stand: the app carries on, and says so
        <div role="img" data-testid="overload-mark" aria-label={`Overloaded. ${definition.overload ?? OVERLOADED}`}
          title={definition.overload ?? OVERLOADED}
          style={{
            position: 'absolute', left: -9, top: -11, width: 16, height: 16, borderRadius: '50%', zIndex: 5,
            background: '#FF2D55', color: 'white', border: '1.5px solid white', boxSizing: 'border-box',
            font: "bold 11px/13px 'Courier New', Courier, monospace", textAlign: 'center',
            boxShadow: '0 1px 3px rgba(0,0,0,0.35)', cursor: 'help',
          }}>!</div>
      )}
      <NodeLabel component={component} viewMode={viewMode} selected={selected} width={width} height={height} />
      {pinLayout(component, viewMode).flatMap((p, index) => {
        const pin = component.pins[index];
        const style: React.CSSProperties = {
          position: 'absolute',
          left: `${p.x + width / 2}px`,
          top: `${p.y + height / 2}px`,
          transform: 'translate(-50%, -50%)',
          width: 10, height: 10, borderRadius: '50%',
          background: viewMode === 'schematic' ? '#999' : '#c4a24e',
          border: viewMode === 'schematic' ? '2px solid #666' : '1px solid #8a7030',
        };
        const position = HANDLE_POSITION[p.side];
        return [
          <Handle key={`${pin.id}-src`} id={pin.id} type="source" position={position} isConnectable={true}
            style={style} title={pinTooltip(component.type, pin.label, pin.type)} />,
          <Handle key={`${pin.id}-tgt`} id={pin.id} type="target" position={position} isConnectable={true}
            style={{ ...style, opacity: 0, pointerEvents: 'none' }} />,
        ];
      })}
    </div>
  );
}
