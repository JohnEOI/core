import {
  BandwidthMood,
  DiagnosticResult,
  DiscColor,
  DiscVector,
  QuizAnswer,
  StudentScenario,
} from '../types/core';
import { ARMOR_PROFILES, DISC_COLOR_META } from '../data/discProfiles';

export function scoreWriteInLocally(
  text: string,
  scenarioIndex: number
): { core: Partial<DiscVector>; armor: Partial<DiscVector>; friction: number } {
  const t = String(text || '').toLowerCase();
  const detected: DiscVector = { R: 0, Y: 0, G: 0, B: 0 };
  let friction = 1;

  if (
    /(scatter|seize|drag|ultimatum|force|fight|craze|warn|cutoff|cut off|expose|shout|confront|command|collect my|insist|blast|demand|boss|charge)/.test(
      t
    )
  ) {
    detected.R += 3;
    friction += 1;
  }
  if (
    /(smile|laugh|whine|finesse|sweet|joke|hype|vibe|charm|negotiate|half|gist|call my|friend|talk am|hail|cruise|play along)/.test(
      t
    )
  ) {
    detected.Y += 3;
  }
  if (
    /(leave am|peace|quiet|ignore|forgive|nothing|move on|avoid|calm|no wahala|no problem|swallow|patient|gentle|tired|drained|headache|hate fighting|soft|rest)/.test(
      t
    )
  ) {
    detected.G += 3;
    friction += 2;
  }
  if (
    /(screenshot|receipt|proof|record|document|evidence|contract|log|audit|file|alone|corner|earpiece|calculate|plan|system|check|detail|timestamp|watertight)/.test(
      t
    )
  ) {
    detected.B += 3;
  }

  if (detected.R + detected.Y + detected.G + detected.B === 0) {
    if (t.includes('!') || t.length < 32) {
      detected.R += 2;
      detected.B += 1;
    } else {
      detected.G += 2;
      detected.B += 2;
    }
  }

  // Q0-Q3 = External survival pressure (Armor heavy + secondary Core)
  // Q4-Q7 = Internal check, battery drain, irritation, soft-life reset (Core heavy)
  if (scenarioIndex <= 3) {
    return {
      armor: { R: detected.R, Y: detected.Y, G: detected.G, B: detected.B },
      core: {
        R: Math.round(detected.R * 0.4),
        Y: Math.round(detected.Y * 0.4),
        G: detected.G > 0 ? detected.G : 1,
        B: detected.B > 0 ? detected.B : 0,
      },
      friction,
    };
  }

  return {
    core: { R: detected.R, Y: detected.Y, G: detected.G, B: detected.B },
    armor: {
      R: Math.round(detected.R * 0.25),
      Y: Math.round(detected.Y * 0.25),
      G: Math.round(detected.G * 0.25),
      B: Math.round(detected.B * 0.25),
    },
    friction,
  };
}

function normalizeVector(vec: DiscVector): DiscVector {
  const sum = vec.R + vec.Y + vec.G + vec.B;
  if (sum <= 0) return { R: 25, Y: 25, G: 25, B: 25 };
  return {
    R: Math.round((vec.R / sum) * 100),
    Y: Math.round((vec.Y / sum) * 100),
    G: Math.round((vec.G / sum) * 100),
    B: Math.round((vec.B / sum) * 100),
  };
}

function sortColors(vec: DiscVector, tieBreak?: DiscVector): DiscColor[] {
  const priority: Record<DiscColor, number> = { B: 4, G: 3, R: 2, Y: 1 };
  const keys: DiscColor[] = ['R', 'Y', 'G', 'B'];
  return keys.sort((a, b) => {
    if (vec[b] !== vec[a]) return vec[b] - vec[a];
    if (tieBreak && tieBreak[b] !== tieBreak[a]) return tieBreak[b] - tieBreak[a];
    return priority[b] - priority[a];
  });
}

/**
 * Computes exact agreed Core Student OS diagnostic:
 * - True Baseline (Core): 1 color ONLY if strongly dominant (>=58% OR >=25 pts lead);
 *   otherwise 2 ORDERED colors across all 12 ordered pairs (never flipped).
 * - Survival Armor: 1 single color OR 'ADAPTIVE' (Chameleon) when top 3 armor traits sit within 15 pts.
 */
export function computeDiagnosticResult(
  answers: (QuizAnswer | null)[],
  scenarios: StudentScenario[],
  mood: BandwidthMood
): DiagnosticResult {
  const coreRaw: DiscVector = { R: 0, Y: 0, G: 0, B: 0 };
  const armorRaw: DiscVector = { R: 0, Y: 0, G: 0, B: 0 };
  let frictionScore = 0;
  let totalScored = 0;

  answers.forEach((ans, idx) => {
    if (!ans) return;
    let payload: { core?: Partial<DiscVector>; armor?: Partial<DiscVector>; friction?: number } | null = null;

    if (ans.type === 'choice' && typeof ans.idx === 'number') {
      const opt = scenarios[idx]?.options[ans.idx];
      if (opt) payload = opt;
    } else if (ans.type === 'custom') {
      payload = ans.scored || scoreWriteInLocally(ans.text || '', idx);
    }

    if (!payload) return;
    totalScored += 1;

    (['R', 'Y', 'G', 'B'] as DiscColor[]).forEach((c) => {
      coreRaw[c] += payload?.core?.[c] || 0;
      armorRaw[c] += payload?.armor?.[c] || 0;
    });
    frictionScore += payload.friction || 0;
  });

  if (mood === 'stressed') frictionScore += 2;
  if (mood === 'chilled' && frictionScore > 1) frictionScore -= 1;

  const corePct = normalizeVector(coreRaw);
  const armorPct = normalizeVector(armorRaw);

  // Core Resolution (1 color if strongly dominant; else 2 ordered colors)
  const coreOrder = sortColors(corePct, coreRaw);
  const c1 = coreOrder[0];
  const c2 = coreOrder[1];
  const coreIsSingle = corePct[c1] >= 58 || corePct[c1] - corePct[c2] >= 25;
  const coreKey = coreIsSingle ? c1 : `${c1}-${c2}`;
  const coreLabel = coreIsSingle
    ? DISC_COLOR_META[c1].name
    : `${DISC_COLOR_META[c1].name}-${DISC_COLOR_META[c2].name}`;

  // Armor Resolution (1 single color OR Adaptive Chameleon when top 3 spread <= 15 pts)
  const armorOrder = sortColors(armorPct, armorRaw);
  const a1 = armorOrder[0];
  const a3 = armorOrder[2];
  const isAdaptive = armorPct[a1] - armorPct[a3] <= 15;
  const armorKey: DiscColor | 'ADAPTIVE' = isAdaptive ? 'ADAPTIVE' : a1;
  const armorLabel = isAdaptive ? ARMOR_PROFILES.ADAPTIVE.shortLabel : DISC_COLOR_META[a1].name;

  // Mask Split % (L1 distance / 2 between Core and Armor vectors)
  const maskSplitPct = Math.round(
    0.5 *
      (Math.abs(corePct.R - armorPct.R) +
        Math.abs(corePct.Y - armorPct.Y) +
        Math.abs(corePct.G - armorPct.G) +
        Math.abs(corePct.B - armorPct.B))
  );

  // Pattern match count
  let patternMatches = 0;
  answers.forEach((ans, idx) => {
    if (!ans) return;
    const p =
      ans.type === 'choice' && typeof ans.idx === 'number'
        ? scenarios[idx]?.options[ans.idx]
        : ans.scored || scoreWriteInLocally(ans.text || '', idx);
    if (!p) return;
    if (isAdaptive) {
      patternMatches += 1;
    } else if ((p.armor?.[a1] || 0) > 0 || (p.core?.[c1] || 0) > 0) {
      patternMatches += 1;
    }
  });

  return {
    coreKey,
    coreLabel,
    corePrimary: c1,
    coreSecondary: coreIsSingle ? null : c2,
    coreIsSingle,
    armorKey,
    armorLabel,
    corePct,
    armorPct,
    maskSplitPct,
    frictionScore,
    patternMatches: Math.max(1, Math.min(totalScored || 8, patternMatches)),
    totalScored: totalScored || 8,
    fitConfirmed: null,
  };
}
