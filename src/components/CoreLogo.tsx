import React from 'react';
import { DiscColor } from '../types/core';
import { DISC_COLOR_META } from '../data/discProfiles';

interface CoreLogoProps {
  size?: 'sm' | 'md' | 'lg';
  pulseColor?: DiscColor | null;
  onClick?: () => void;
}

export const CoreLogo: React.FC<CoreLogoProps> = ({ size = 'md', pulseColor = null, onClick }) => {
  const fontSize = size === 'lg' ? 38 : size === 'sm' ? 22 : 28;
  const ringPx = size === 'lg' ? 30 : size === 'sm' ? 18 : 22;
  const glowHex = pulseColor ? DISC_COLOR_META[pulseColor].hex : '#5DD62C';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Core home"
      style={{
        background: 'transparent',
        border: 'none',
        padding: 0,
        minHeight: 'auto',
        display: 'inline-flex',
        alignItems: 'center',
        fontFamily: 'var(--font-serif)',
        fontSize: `${fontSize}px`,
        color: '#F8F8F8',
        letterSpacing: '-0.02em',
        lineHeight: 1,
        cursor: onClick ? 'pointer' : 'default',
      }}
    >
      <span>C</span>
      <svg
        width={ringPx}
        height={ringPx}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        style={{
          margin: '0 2px',
          transform: 'translateY(1px)',
          filter: pulseColor ? `drop-shadow(0 0 8px ${glowHex})` : 'none',
          transition: 'filter 0.25s ease',
        }}
      >
        <circle cx="18" cy="18" r="16" stroke="#B5483B" strokeWidth="3.2" />
        <circle cx="18" cy="18" r="11.4" stroke="#D9A21B" strokeWidth="3.2" />
        <circle cx="18" cy="18" r="6.8" stroke="#4C8A5B" strokeWidth="3.2" />
        <circle cx="18" cy="18" r="3.3" fill="#2C3E8F" />
      </svg>
      <span>re</span>
    </button>
  );
};
