import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  Share2,
  ShieldAlert,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { AiMemoryProfile, DiagnosticResult, DiscColor, UserProfileMeta } from '../types/core';
import {
  ARMOR_PROFILES,
  buildRecalibratedResult,
  CALIBRATION_TIE_BREAKERS,
  CORE_ARCHETYPES,
  DISC_COLOR_META,
} from '../data/discProfiles';
import { getDynamicReferralUrl, renderShareCardToCanvas } from '../lib/shareCardCanvas';
import { savePngToDevice, sharePngNative } from '../lib/nativeBridge';

interface DeepMirrorViewProps {
  result: DiagnosticResult;
  profile: UserProfileMeta;
  aiMemory: AiMemoryProfile | null;
  onConfirmFit: (fits: boolean) => void;
  onRecalibrateResult: (updated: DiagnosticResult) => void;
  onRetakeQuiz: () => void;
  onOpenAiMemory: () => void;
  onProceedToGoals?: () => void;
  isOnboardingPreview?: boolean;
}

export const DeepMirrorView: React.FC<DeepMirrorViewProps> = ({
  result,
  profile,
  aiMemory,
  onConfirmFit,
  onRecalibrateResult,
  onRetakeQuiz,
  onOpenAiMemory,
  onProceedToGoals,
  isOnboardingPreview = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shareNote, setShareNote] = useState('');
  const [shareError, setShareError] = useState('');

  // "Doesn't Fit" Recalibration Drawer State
  const [calibOpen, setCalibOpen] = useState(result.fitConfirmed === false);
  const [calibIssue, setCalibIssue] = useState<'armor' | 'core' | 'both'>('both');
  const [calibMode, setCalibMode] = useState<'tiebreakers' | 'manual'>('tiebreakers');
  const [tbCoreChoice, setTbCoreChoice] = useState<DiscColor>(result.corePrimary);
  const [tbArmorChoice, setTbArmorChoice] = useState<DiscColor | 'ADAPTIVE'>(result.armorKey);

  // Manual Color Picker State
  const [manCore1, setManCore1] = useState<DiscColor>(result.corePrimary);
  const [manCore2, setManCore2] = useState<DiscColor | 'NONE'>(result.coreSecondary || 'NONE');
  const [manArmor, setManArmor] = useState<DiscColor | 'ADAPTIVE'>(result.armorKey);
  const [calibSavedMsg, setCalibSavedMsg] = useState('');

  const coreProfile = CORE_ARCHETYPES[result.coreKey] || CORE_ARCHETYPES['G-B'];
  const armorProfile = ARMOR_PROFILES[result.armorKey];

  useEffect(() => {
    const draw = () => {
      if (canvasRef.current) {
        renderShareCardToCanvas(canvasRef.current, result, profile.refCode, 1);
      }
    };
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(draw).catch(draw);
    } else {
      draw();
    }
  }, [result, profile.refCode]);

  const handleClickDoesNotFit = () => {
    onConfirmFit(false);
    setCalibOpen(true);
    setCalibSavedMsg('');
    setTbCoreChoice(result.corePrimary);
    setTbArmorChoice(result.armorKey);
    setManCore1(result.corePrimary);
    setManCore2(result.coreSecondary || 'NONE');
    setManArmor(result.armorKey);
  };

  const handleApplyTieBreakers = () => {
    const nextCorePrimary = calibIssue === 'armor' ? result.corePrimary : tbCoreChoice;
    const nextCoreSecondary =
      calibIssue === 'armor'
        ? result.coreSecondary
        : result.corePrimary !== tbCoreChoice
          ? result.corePrimary
          : result.coreSecondary;
    const nextArmor = calibIssue === 'core' ? result.armorKey : tbArmorChoice;

    const updated = buildRecalibratedResult(result, nextCorePrimary, nextCoreSecondary, nextArmor);
    onRecalibrateResult(updated);
    setCalibOpen(false);
    setCalibSavedMsg(
      `Profile recalibrated to ${updated.coreLabel} Core + ${updated.armorLabel} Armor (${updated.maskSplitPct}% Split).`
    );
  };

  const handleApplyManualPick = () => {
    const sec = manCore2 === 'NONE' || manCore2 === manCore1 ? null : manCore2;
    const updated = buildRecalibratedResult(result, manCore1, sec, manArmor);
    onRecalibrateResult(updated);
    setCalibOpen(false);
    setCalibSavedMsg(
      `Profile locked to ${updated.coreLabel} Core + ${updated.armorLabel} Armor (${updated.maskSplitPct}% Split).`
    );
  };

  const handleDownloadCard = async () => {
    if (!canvasRef.current) return;
    setShareError('');
    setShareNote('');
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const fileName = `core-${result.coreKey.toLowerCase()}-${Date.now()}.png`;
      const msg = await savePngToDevice(dataUrl, fileName);
      setShareNote(msg);
    } catch (err: any) {
      setShareError(err?.message || 'Could not save PNG card to device.');
    }
  };

  const handleShareCard = async () => {
    if (!canvasRef.current) return;
    setShareError('');
    setShareNote('');
    const shareUrl = getDynamicReferralUrl(profile.refCode);
    const shareText = `My Core result: ${armorProfile.shortLabel} under pressure, ${coreProfile.name} when pressure is off (${result.maskSplitPct}% Mask Split). Test yours: ${shareUrl}`;
    const fileName = `core-${result.coreKey.toLowerCase()}-card.png`;

    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const msg = await sharePngNative(dataUrl, fileName, shareText);
      setShareNote(msg);
    } catch (err: any) {
      try {
        const dataUrl = canvasRef.current.toDataURL('image/png');
        const msg = await savePngToDevice(dataUrl, fileName);
        setShareNote(`${msg} Ready to share from Gallery.`);
      } catch (saveErr: any) {
        setShareError(saveErr?.message || err?.message || 'Could not share or save card.');
      }
    }
  };

  return (
    <div className="anim-enter">
      {isOnboardingPreview && onProceedToGoals && (
        <div className="surface-card lime-glow" style={{ marginBottom: '1.25rem' }}>
          <span className="kicker">
            <Sparkles size={12} /> Mirror Unlocked — Ready For Your Yearly Goals
          </span>
          <h2 style={{ marginBottom: '0.4rem' }}>
            Now let&apos;s turn your <em>{coreProfile.name}</em> wiring into a 10X year.
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
            Confirm or calibrate your Core below, save your Share Card, then drop all your yearly goals in one place.
          </p>
          <button type="button" className="btn-primary" onClick={onProceedToGoals} style={{ width: '100%' }}>
            Set My Yearly Goals & Timetable
          </button>
        </div>
      )}

      {/* AI Memory Status */}
      <div className="surface-card" style={{ borderColor: aiMemory ? 'var(--border-forest)' : 'var(--border-subtle)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
          <div style={{ flex: '1 1 220px' }}>
            <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.2rem' }}>
              {aiMemory
                ? `PERSONAL AI MEMORY ACTIVE ${aiMemory.academicLevel ? `• ${aiMemory.academicLevel.toUpperCase()}` : ''}`
                : 'PERSONAL AI MEMORY NOT CONNECTED'}
            </span>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {aiMemory
                ? aiMemory.summary
                : 'Connect your ChatGPT, Gemini, or Claude memory so Core personalizes your scenarios and yearly roadmaps.'}
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={onOpenAiMemory}>
            <Sparkles size={14} /> {aiMemory ? 'Edit Memory' : 'Connect My AI'}
          </button>
        </div>
      </div>

      {/* Card 1: True Baseline (Core) */}
      <div className="surface-card accent-border">
        <span className="kicker">1. Who You Are When Pressure Is Off (True Core)</span>
        <h2 style={{ marginBottom: '0.45rem' }}>{coreProfile.name}</h2>
        <p className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent-lime)', marginBottom: '0.75rem' }}>
          {result.coreIsSingle ? 'SINGLE DOMINANT BASELINE' : 'ORDERED 2-COLOR CORE BLEND'} • {coreProfile.tagline}
        </p>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.93rem' }}>{coreProfile.coreNarrative}</p>
      </div>

      {/* Card 2: Survival Shield */}
      <div className="surface-card">
        <span className="kicker subtle">2. Who Campus & Pressure Forced You To Become (Survival Armor)</span>
        <h3 style={{ marginBottom: '0.5rem' }}>{armorProfile.name}</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '0.75rem' }}>
          {armorProfile.description}
        </p>
        <div className="inset-panel" style={{ borderColor: 'rgba(229, 169, 60, 0.35)' }}>
          <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--warn-amber)', display: 'block', marginBottom: '0.25rem' }}>
            ARMOR BLIND-SPOT WARNING
          </span>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{armorProfile.triggerWarning}</p>
        </div>
      </div>

      {/* Card 3: Mask Split % + Bars + Working Recalibration Drawer */}
      <div className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
          <span className="kicker" style={{ marginBottom: 0 }}>
            3. Mask Split & Energy Leak
          </span>
          <span className="font-mono" style={{ fontSize: '0.86rem', color: 'var(--accent-lime)', fontWeight: 600 }}>
            {result.maskSplitPct}% MASK SPLIT • FRICTION {result.frictionScore}
          </span>
        </div>
        <h3 style={{ marginBottom: '0.5rem' }}>
          {result.maskSplitPct >= 30
            ? `Heavy Mask Tax (${result.maskSplitPct}% Divergence)`
            : `Controlled Tactical Shield (${result.maskSplitPct}% Divergence)`}
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.15rem' }}>
          {result.maskSplitPct >= 30
            ? `You spend your day wearing ${armorProfile.shortLabel} outside while your natural baseline runs on ${result.coreLabel}. That gap is why you can win a clash at 2 PM and still lie on your bed at 10 PM feeling drained.`
            : `Your defensive habits stay closely aligned with your ${result.coreLabel} wiring. Protect your bandwidth on Red-Eye stressed days so your shield does not over-fire.`}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {(['R', 'Y', 'G', 'B'] as DiscColor[]).map((color) => (
            <div key={color}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.3rem' }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 99,
                    background: DISC_COLOR_META[color].hex,
                    display: 'inline-block',
                  }}
                />
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {DISC_COLOR_META[color].label}
                </span>
              </div>
              <div className="bar-row">
                <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--accent-lime)' }}>
                  CORE
                </span>
                <div className="bar-track">
                  <div className="bar-fill-core" style={{ width: `${result.corePct[color]}%` }} />
                </div>
                <span className="font-mono" style={{ fontSize: '0.74rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                  {result.corePct[color]}%
                </span>
              </div>
              <div className="bar-row">
                <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  ARMOR
                </span>
                <div className="bar-track">
                  <div className="bar-fill-armor" style={{ width: `${result.armorPct[color]}%` }} />
                </div>
                <span className="font-mono" style={{ fontSize: '0.74rem', textAlign: 'right', color: 'var(--text-muted)' }}>
                  {result.armorPct[color]}%
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Confirm / Doesn't Fit Action Bar */}
        <div className="inset-panel" style={{ marginTop: '1.15rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
          <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Does this mirror clock your real behavior?
          </span>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={result.fitConfirmed === true ? 'btn-primary' : 'btn-ghost'}
              onClick={() => {
                onConfirmFit(true);
                setCalibOpen(false);
                setCalibSavedMsg('Locked in! Core will calibrate all yearly roadmaps to this profile.');
              }}
            >
              <Check size={14} /> Accurate
            </button>
            <button
              type="button"
              className={calibOpen || result.fitConfirmed === false ? 'btn-danger' : 'btn-ghost'}
              onClick={handleClickDoesNotFit}
            >
              <Sliders size={14} /> Doesn&apos;t fit — Recalibrate
            </button>
          </div>
        </div>

        {calibSavedMsg && (
          <div className="inset-panel anim-enter" style={{ marginTop: '0.75rem', borderColor: 'var(--accent-lime)', color: 'var(--accent-lime)', fontSize: '0.84rem' }}>
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {calibSavedMsg}
          </div>
        )}

        {/* WORKING RECALIBRATION DRAWER (BOTH 2 TIE-BREAKERS + MANUAL COLOR PICKER) */}
        {calibOpen && (
          <div className="inset-panel anim-enter" style={{ marginTop: '0.9rem', borderColor: 'var(--warn-amber)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--warn-amber)' }}>
                RECALIBRATE YOUR CORE & ARMOR
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  className={calibMode === 'tiebreakers' ? 'btn-primary' : 'btn-ghost'}
                  onClick={() => setCalibMode('tiebreakers')}
                  style={{ minHeight: 34, padding: '0.25rem 0.65rem', fontSize: '0.76rem' }}
                >
                  2 Tie-Breakers
                </button>
                <button
                  type="button"
                  className={calibMode === 'manual' ? 'btn-primary' : 'btn-ghost'}
                  onClick={() => setCalibMode('manual')}
                  style={{ minHeight: 34, padding: '0.25rem 0.65rem', fontSize: '0.76rem' }}
                >
                  Pick Manually
                </button>
              </div>
            </div>

            {calibMode === 'tiebreakers' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <span className="field-label">What felt off?</span>
                  <div className="grid-3">
                    {(
                      [
                        ['core', 'My True Core'],
                        ['armor', 'My Survival Armor'],
                        ['both', 'Both Missed'],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        className={`tile-btn ${calibIssue === val ? 'selected' : ''}`}
                        onClick={() => setCalibIssue(val)}
                        style={{ padding: '0.6rem 0.75rem' }}
                      >
                        <strong style={{ fontSize: '0.84rem' }}>{lbl}</strong>
                      </button>
                    ))}
                  </div>
                </div>

                {(calibIssue === 'core' || calibIssue === 'both') && (
                  <div>
                    <span className="field-label">{CALIBRATION_TIE_BREAKERS[0].title}</span>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
                      {CALIBRATION_TIE_BREAKERS[0].prompt}
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {CALIBRATION_TIE_BREAKERS[0].options.map((opt) => (
                        <button
                          key={opt.color}
                          type="button"
                          className={`tile-btn ${tbCoreChoice === opt.color ? 'selected' : ''}`}
                          onClick={() => setTbCoreChoice(opt.color as DiscColor)}
                          style={{ padding: '0.6rem 0.8rem' }}
                        >
                          <strong style={{ fontSize: '0.84rem' }}>
                            {DISC_COLOR_META[opt.color as DiscColor].name}: {opt.label}
                          </strong>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(calibIssue === 'armor' || calibIssue === 'both') && (
                  <div>
                    <span className="field-label">{CALIBRATION_TIE_BREAKERS[1].title}</span>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
                      {CALIBRATION_TIE_BREAKERS[1].prompt}
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {CALIBRATION_TIE_BREAKERS[1].options.map((opt) => (
                        <button
                          key={opt.color}
                          type="button"
                          className={`tile-btn ${tbArmorChoice === opt.color ? 'selected' : ''}`}
                          onClick={() => setTbArmorChoice(opt.color)}
                          style={{ padding: '0.6rem 0.8rem' }}
                        >
                          <strong style={{ fontSize: '0.84rem' }}>{opt.label}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-primary" onClick={handleApplyTieBreakers} style={{ flex: 1 }}>
                    Update My Profile From Tie-Breakers
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => setCalibOpen(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div>
                  <span className="field-label">1. Primary True Core Color (Unwatched Baseline)</span>
                  <div className="grid-2">
                    {(['R', 'Y', 'G', 'B'] as DiscColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`tile-btn ${manCore1 === c ? 'selected' : ''}`}
                        onClick={() => setManCore1(c)}
                        style={{ padding: '0.65rem 0.8rem' }}
                      >
                        <strong style={{ color: DISC_COLOR_META[c].hex }}>{DISC_COLOR_META[c].name}</strong>
                        <span>{DISC_COLOR_META[c].shortDesc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="field-label">2. Secondary Core Color (Optional Blend)</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    <button
                      type="button"
                      className={manCore2 === 'NONE' ? 'btn-primary' : 'btn-ghost'}
                      onClick={() => setManCore2('NONE')}
                      style={{ minHeight: 36, fontSize: '0.8rem' }}
                    >
                      Pure Single Color
                    </button>
                    {(['R', 'Y', 'G', 'B'] as DiscColor[])
                      .filter((c) => c !== manCore1)
                      .map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={manCore2 === c ? 'btn-primary' : 'btn-ghost'}
                          onClick={() => setManCore2(c)}
                          style={{ minHeight: 36, fontSize: '0.8rem' }}
                        >
                          + {DISC_COLOR_META[c].name}
                        </button>
                      ))}
                  </div>
                </div>

                <div>
                  <span className="field-label">3. Survival Armor (1 Color or Adaptive Chameleon)</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    {(['R', 'Y', 'G', 'B', 'ADAPTIVE'] as const).map((a) => (
                      <button
                        key={a}
                        type="button"
                        className={manArmor === a ? 'btn-primary' : 'btn-ghost'}
                        onClick={() => setManArmor(a)}
                        style={{ minHeight: 36, fontSize: '0.8rem' }}
                      >
                        {a === 'ADAPTIVE' ? 'Adaptive (Chameleon)' : ARMOR_PROFILES[a].shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-primary" onClick={handleApplyManualPick} style={{ flex: 1 }}>
                    Lock In Manual Profile
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => setCalibOpen(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Card 4: Behind Closed Doors (Solo Self-Sabotage Audit) */}
      <div className="surface-card accent-border">
        <span className="kicker warn">
          <ShieldAlert size={12} /> 4. Behind Closed Doors (Solo Self-Sabotage Audit)
        </span>
        <h2 style={{ marginBottom: '0.5rem' }}>{coreProfile.trapTitle}</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>{coreProfile.trapDesc}</p>

        <div className="lie-quote">
          <span className="font-mono" style={{ fontStyle: 'normal', fontSize: '0.68rem', color: '#ff8a86', display: 'block', marginBottom: '0.25rem' }}>
            THE LIE YOU TELL YOURSELF
          </span>
          {coreProfile.lieQuote}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '1.1rem' }}>
          {coreProfile.rules.map((rule, i) => (
            <div key={i} className="inset-panel">
              <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.2rem' }}>
                SELF-MASTERY RULE 0{i + 1}
              </span>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{rule}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Share Card Export */}
      <div className="surface-card">
        <span className="kicker">1080×1920 Shareable Core Card</span>
        <h3 style={{ marginBottom: '0.75rem' }}>Challenge Your Friends & Project Partners</h3>
        <div
          style={{
            maxWidth: 280,
            margin: '0 auto 1rem',
            borderRadius: 14,
            overflow: 'hidden',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <canvas ref={canvasRef} width={1080} height={1920} style={{ width: '100%', height: 'auto', display: 'block' }} />
        </div>
        <div className="grid-2">
          <button type="button" className="btn-primary" onClick={handleShareCard}>
            <Share2 size={16} /> Share Card
          </button>
          <button type="button" className="btn-secondary" onClick={handleDownloadCard}>
            <Download size={16} /> Save to Gallery
          </button>
        </div>
        {shareNote && (
          <p className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--accent-lime)', marginTop: '0.65rem', textAlign: 'center' }}>
            {shareNote}
          </p>
        )}
        {shareError && <div className="error-banner">{shareError}</div>}

        <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button type="button" className="btn-ghost" onClick={onRetakeQuiz}>
            Retake 8-Situation Diagnostic
          </button>
          {isOnboardingPreview && onProceedToGoals && (
            <button type="button" className="btn-primary" onClick={onProceedToGoals}>
              Continue to Yearly Goals OS
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
