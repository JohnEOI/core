import React, { useState } from 'react';
import { DiagnosticResult } from '../types/core';
import { DISC_COLOR_META } from '../data/discProfiles';

interface LivingRadarProps {
  result?: DiagnosticResult | null;
  size?: number;
  interactive?: boolean;
  label?: string;
}

export const LivingRadar: React.FC<LivingRadarProps> = ({
  result = null,
  size = 210,
  interactive = true,
  label,
}) => {
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 14;
    setOffset({ x: nx, y: ny });
  };

  const resetOffset = () => setOffset({ x: 0, y: 0 });

  const outerHex = result
    ? result.armorKey === 'ADAPTIVE'
      ? '#D9A21B'
      : DISC_COLOR_META[result.armorKey].hex
    : '#B5483B';

  const midHex = '#5DD62C';
  const core1Hex = result ? DISC_COLOR_META[result.corePrimary].hex : '#4C8A5B';
  const core2Hex = result?.coreSecondary ? DISC_COLOR_META[result.coreSecondary].hex : '#2C3E8F';

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={resetOffset}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        touchAction: 'manipulation',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 220 220"
        fill="none"
        role="img"
        aria-label={label || 'Core concentric personality radar'}
        style={{ overflow: 'visible' }}
      >
        <defs>
          <radialGradient id="coreRadarAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#5DD62C" stopOpacity="0.28" />
            <stop offset="65%" stopColor="#337418" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#0F0F0F" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="110" cy="110" r="106" fill="url(#coreRadarAura)" />

        {/* Outer Armor Ring reacts stronger to pointer tension */}
        <g
          className="radar-breathe"
          style={{
            transform: `translate(${offset.x * 1.15}px, ${offset.y * 1.15}px)`,
            transition: 'transform 0.2s ease-out',
          }}
        >
          <circle cx="110" cy="110" r="88" stroke={outerHex} strokeWidth="11" strokeOpacity="0.92" />
        </g>

        {/* Electric Lime Separation Ring */}
        <g
          style={{
            transform: `translate(${offset.x * 0.65}px, ${offset.y * 0.65}px)`,
            transition: 'transform 0.22s ease-out',
          }}
        >
          <circle cx="110" cy="110" r="65" stroke={midHex} strokeWidth="5.5" strokeDasharray="6 4" />
        </g>

        {/* Inner Core Primary */}
        <g
          style={{
            transform: `translate(${offset.x * -0.4}px, ${offset.y * -0.4}px)`,
            transition: 'transform 0.25s ease-out',
          }}
        >
          <circle cx="110" cy="110" r="45" stroke={core1Hex} strokeWidth="13" />
        </g>

        {/* Inner Core Center Disc */}
        <circle cx="110" cy="110" r="24" fill={core2Hex} />
      </svg>

      {label && (
        <span
          className="font-mono"
          style={{
            marginTop: '0.5rem',
            fontSize: '0.72rem',
            letterSpacing: '0.06em',
            color: 'var(--accent-lime)',
            textTransform: 'uppercase',
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
};
