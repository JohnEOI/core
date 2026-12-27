import { DiagnosticResult } from '../types/core';
import { ARMOR_PROFILES, CORE_ARCHETYPES, DISC_COLOR_META } from '../data/discProfiles';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let currY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line + words[i] + ' ';
    if (ctx.measureText(test).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, currY);
      line = words[i] + ' ';
      currY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, currY);
    currY += lineHeight;
  }
  return currY;
}

function drawWordmark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.fillStyle = '#F8F8F8';
  ctx.font = "400 68px 'Instrument Serif', Georgia, serif";
  ctx.fillText('C', x, y);
  const cW = ctx.measureText('C').width;

  const cx = x + cW + 28;
  const cy = y - 20;
  const rings = [
    { r: 22, color: '#B5483B', fill: false },
    { r: 15.5, color: '#D9A21B', fill: false },
    { r: 9.2, color: '#4C8A5B', fill: false },
    { r: 4.5, color: '#2C3E8F', fill: true },
  ];
  rings.forEach((ring) => {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    if (ring.fill) {
      ctx.fillStyle = ring.color;
      ctx.fill();
    } else {
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  });

  ctx.fillStyle = '#F8F8F8';
  ctx.fillText('re', cx + 28, y);
  ctx.restore();
}

export function getDynamicReferralUrl(refCode: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://core-student-os.app';
  return `${origin}/?ref=${encodeURIComponent(refCode)}`;
}

export function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  result: DiagnosticResult,
  refCode: string,
  progress = 1
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;

  // Carbon Black base + subtle forest green ambient glow
  ctx.fillStyle = '#0F0F0F';
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 520);
  grad.addColorStop(0, 'rgba(93, 214, 44, 0.22)');
  grad.addColorStop(0.55, 'rgba(51, 116, 24, 0.14)');
  grad.addColorStop(1, 'rgba(15, 15, 15, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 1100);

  const marginX = 88;
  const maxW = W - marginX * 2;
  drawWordmark(ctx, marginX, 136);

  // Mask Split Pill top-right
  ctx.fillStyle = 'rgba(93, 214, 44, 0.14)';
  ctx.strokeStyle = '#5DD62C';
  ctx.lineWidth = 2;
  const pillText = `${result.maskSplitPct}% MASK SPLIT`;
  ctx.font = "600 28px 'JetBrains Mono', monospace";
  const pillW = ctx.measureText(pillText).width + 48;
  ctx.beginPath();
  ctx.roundRect(W - marginX - pillW, 88, pillW, 56, 28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5DD62C';
  ctx.fillText(pillText, W - marginX - pillW + 24, 126);

  // 4 Concentric Data Rings
  const cx = W / 2;
  const cy = 545;
  const sweep = Math.PI * 2 * Math.max(0.05, Math.min(1, progress));
  const start = -Math.PI / 2;

  const armorHex =
    result.armorKey === 'ADAPTIVE' ? '#D9A21B' : DISC_COLOR_META[result.armorKey].hex;
  const core1Hex = DISC_COLOR_META[result.corePrimary].hex;
  const core2Hex = result.coreSecondary
    ? DISC_COLOR_META[result.coreSecondary].hex
    : '#5DD62C';

  // Ring 1 (Outer): Survival Armor
  ctx.beginPath();
  ctx.arc(cx, cy, 290, start, start + sweep);
  ctx.strokeStyle = armorHex;
  ctx.lineWidth = Math.max(38, Math.min(76, 30 + result.patternMatches * 6));
  ctx.stroke();

  // Ring 2: Electric Lime Separation Signal
  ctx.beginPath();
  ctx.arc(cx, cy, 214, start, start + sweep);
  ctx.strokeStyle = '#5DD62C';
  ctx.lineWidth = 18;
  ctx.stroke();

  // Ring 3: Primary Core
  ctx.beginPath();
  ctx.arc(cx, cy, 152, start, start + sweep);
  ctx.strokeStyle = core1Hex;
  ctx.lineWidth = 46;
  ctx.stroke();

  // Ring 4 (Inner Disc): Secondary Core or Dominant Accent
  ctx.beginPath();
  ctx.arc(cx, cy, 86 * Math.max(0.25, progress), 0, Math.PI * 2);
  ctx.fillStyle = core2Hex;
  ctx.fill();

  const archetype = CORE_ARCHETYPES[result.coreKey] || CORE_ARCHETYPES['G-B'];
  const armorMeta = ARMOR_PROFILES[result.armorKey];

  // Surface Card Panel for Diagnosis Copy
  ctx.fillStyle = '#202020';
  ctx.strokeStyle = '#337418';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(marginX - 18, 920, maxW + 36, 650, 28);
  ctx.fill();
  ctx.stroke();

  let y = 1005;
  ctx.textAlign = 'left';

  ctx.fillStyle = '#5DD62C';
  ctx.font = "500 28px 'JetBrains Mono', monospace";
  ctx.fillText('OUTSIDE UNDER PRESSURE (ARMOR)', marginX + 18, y);
  y += 58;

  ctx.fillStyle = '#F8F8F8';
  ctx.font = "400 58px 'Instrument Serif', Georgia, serif";
  y = wrapText(ctx, armorMeta.shortLabel, marginX + 18, y, maxW - 36, 66);

  y += 30;
  ctx.fillStyle = '#5DD62C';
  ctx.font = "500 28px 'JetBrains Mono', monospace";
  ctx.fillText('WHEN PRESSURE IS GONE (TRUE CORE)', marginX + 18, y);
  y += 58;

  ctx.fillStyle = '#F8F8F8';
  ctx.font = "400 62px 'Instrument Serif', Georgia, serif";
  y = wrapText(ctx, archetype.name, marginX + 18, y, maxW - 36, 70);

  y += 26;
  ctx.fillStyle = 'rgba(248, 248, 248, 0.78)';
  ctx.font = "400 36px 'Plus Jakarta Sans', sans-serif";
  y = wrapText(ctx, archetype.tagline, marginX + 18, y, maxW - 36, 48);

  // Footer CTA & Dynamic Ref Link
  ctx.fillStyle = '#5DD62C';
  ctx.font = "600 36px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("What's your Core vs. Armor? 8 situations, 3 minutes.", marginX, 1690);

  ctx.fillStyle = 'rgba(248, 248, 248, 0.65)';
  ctx.font = "500 32px 'JetBrains Mono', monospace";
  const cleanLink = getDynamicReferralUrl(refCode).replace(/^https?:\/\//, '');
  wrapText(ctx, cleanLink, marginX, 1755, maxW, 44);
}
