import type React from 'react';

export function getWireColor(
  fromComponentType: string,
  fromPinType: string,
  toComponentType: string,
  toPinType: string,
): string {
  // Check pin types first — a ground pin on a power supply should be black, not red
  if (fromPinType === 'ground' || toPinType === 'ground' ||
      fromComponentType === 'ground' || toComponentType === 'ground') {
    return '#333';
  }
  if (fromPinType === 'power' || toPinType === 'power' ||
      fromComponentType === 'power' || toComponentType === 'power') {
    return '#e04040';
  }
  return '#4a82c4';
}

export function getWireType(
  fromComponentType: string,
  fromPinType: string,
  toComponentType: string,
  toPinType: string,
): 'power' | 'ground' | 'signal' {
  if (fromPinType === 'ground' || toPinType === 'ground' ||
      fromComponentType === 'ground' || toComponentType === 'ground') {
    return 'ground';
  }
  if (fromPinType === 'power' || toPinType === 'power' ||
      fromComponentType === 'power' || toComponentType === 'power') {
    return 'power';
  }
  return 'signal';
}

/** A wire to a debug part is dashed, and faint while the part is off. */
export const debugStroke = (debug: unknown): React.SVGProps<SVGPathElement> =>
  debug === 'on' ? { strokeDasharray: '6 4', strokeLinecap: 'butt' }
    : debug === 'off' ? { strokeDasharray: '6 4', strokeLinecap: 'butt', opacity: 0.3, 'data-debug-off': '' } as React.SVGProps<SVGPathElement>
      : {};
