import React, { useEffect, useState } from 'react';
import { DiagnosticResult } from '../types/core';
import { ARMOR_PROFILES, CORE_ARCHETYPES, DISC_COLOR_META } from '../data/discProfiles';

interface UnmaskingRevealProps {
  result: DiagnosticResult;
  onComplete: () => void;
}

export const UnmaskingReveal: React.FC<UnmaskingRevealProps> = ({ result, onComplete }) => {
  const [stage, setStage] = useState<1 | 2 | 3>(1);
  const [displaySplit, setDisplaySplit] = useState(0);

  const armor = ARMOR_PROFILES[result.armorKey];
  const core = CORE_ARCHETYPES[result.coreKey] || CORE_ARCHETYPES['G-B'];
  const armorHex = result.armorKey === 'ADAPTIVE' ? '#D9A21B' : DISC_COLOR_META[result.armorKey].hex;
  const coreHex = DISC_COLOR_META[result.corePrimary].hex;

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      onComplete();
      return;
    }

    const t1 = window.setTimeout(() => setStage(2), 1150);
    const t2 = window.setTimeout(() => setStage(3), 2300);
    const t3 = window.setTimeout(() => onComplete(), 3450);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onComplete]);

  useEffect(() => {
    if (stage < 3) return;
    let curr = 0;
    const target = result.maskSplitPct;
    const stepMs = 24;
    const inc = Math.max(1, Math.ceil(target / 22));
    const timer = window.setInterval(() => {
      curr = Math.min(target, curr + inc);
      setDisplaySplit(curr);
      if (curr >= target) window.clearInterval(timer);
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [stage, result.maskSplitPct]);

  return (
    <div
      className="surface-card accent-border anim-enter"
      style={{
        minHeight: '470px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '2.5rem 1.5rem',
      }}
    >
      <svg width="210" height="210" viewBox="0 0 220 220" fill="none" style={{ marginBottom: '1.5rem' }}>
        {/* Outer Armor Ring expands and fades when peeling back in Stage 2+ */}
        <circle
          cx="110"
          cy="110"
          r={stage === 1 ? 82 : 98}
          stroke={armorHex}
          strokeWidth={stage === 1 ? 14 : 6}
          strokeOpacity={stage === 1 ? 1 : 0.45}
          style={{ transition: 'all 0.8s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />

        {/* Inner Core Ring emerges brightly in Stage 2+ */}
        <circle
          cx="110"
          cy="110"
          r={stage >= 2 ? 56 : 18}
          stroke="#5DD62C"
          strokeWidth="5"
          strokeOpacity={stage >= 2 ? 1 : 0}
          style={{ transition: 'all 0.8s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        <circle
          cx="110"
          cy="110"
          r={stage >= 2 ? 42 : 8}
          fill={coreHex}
          fillOpacity={stage >= 2 ? 1 : 0.15}
          style={{ transition: 'all 0.8s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>

      {stage === 1 && (
        <div className="anim-enter">
          <span className="kicker subtle">Step 1 — Locking External Shield</span>
          <h2>Outside under pressure, they see:</h2>
          <h1 style={{ color: armorHex, marginTop: '0.4rem' }}>{armor.shortLabel}</h1>
        </div>
      )}

      {stage === 2 && (
        <div className="anim-enter">
          <span className="kicker">Step 2 — Peeling Back The Armor</span>
          <h2>Behind closed doors, your true Core is:</h2>
          <h1 style={{ marginTop: '0.4rem' }}>
            <em>{core.name}</em>
          </h1>
        </div>
      )}

      {stage === 3 && (
        <div className="anim-enter">
          <span className="kicker">Step 3 — Friction Tax Calculated</span>
          <div
            className="font-mono"
            style={{ fontSize: '3.6rem', fontWeight: 700, color: 'var(--accent-lime)', lineHeight: 1.1 }}
          >
            {displaySplit}%
          </div>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
            Mask Split Divergence • Opening your Deep Mirror...
          </p>
        </div>
      )}

      <button
        type="button"
        className="btn-ghost"
        onClick={onComplete}
        style={{ marginTop: '2rem', fontSize: '0.76rem' }}
      >
        Skip reveal
      </button>
    </div>
  );
};
