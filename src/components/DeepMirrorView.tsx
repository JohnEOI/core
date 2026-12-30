import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  MessageSquare,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AiMemoryProfile, DiagnosticResult, DiscColor, UserProfileMeta } from '../types/core';
import {
  ARMOR_PROFILES,
  CORE_ARCHETYPES,
  DISC_COLOR_META,
  getExternalPlaybookScripts,
} from '../data/discProfiles';
import { getDynamicReferralUrl, renderShareCardToCanvas } from '../lib/shareCardCanvas';
import { apiCommunicatorReply } from '../lib/apiClient';
import { savePngToDevice, sharePngNative } from '../lib/nativeBridge';
import { formatAiMemoryForPrompt } from '../lib/aiBridge';

interface DeepMirrorViewProps {
  result: DiagnosticResult;
  profile: UserProfileMeta;
  aiMemory: AiMemoryProfile | null;
  onConfirmFit: (fits: boolean) => void;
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
  onRetakeQuiz,
  onOpenAiMemory,
  onProceedToGoals,
  isOnboardingPreview = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shareNote, setShareNote] = useState('');
  const [shareError, setShareError] = useState('');
  const [commTarget, setCommTarget] = useState<'lecturer' | 'debtor' | 'peer' | 'client'>('lecturer');
  const [commInput, setCommInput] = useState('');
  const [commLoading, setCommLoading] = useState(false);
  const [commError, setCommError] = useState('');
  const [commOutput, setCommOutput] = useState<{
    tactical_read: string;
    exact_script: string;
    do_not_do: string;
  } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  const coreProfile = CORE_ARCHETYPES[result.coreKey] || CORE_ARCHETYPES['G-B'];
  const armorProfile = ARMOR_PROFILES[result.armorKey];
  const isEntrepreneur = profile.studentType === 'student_entrepreneur';
  const extScripts = getExternalPlaybookScripts(result.coreLabel, armorProfile.shortLabel, isEntrepreneur);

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

  const handleGenerateCommunicator = async () => {
    const clean = commInput.trim();
    if (!clean) return;
    setCommLoading(true);
    setCommError('');
    try {
      const res = await apiCommunicatorReply({
        target_type: commTarget,
        situation: clean,
        core_colors: result.coreLabel,
        armor_type: armorProfile.shortLabel,
        is_student_entrepreneur: isEntrepreneur,
        ai_memory_context: formatAiMemoryForPrompt(aiMemory),
      });
      setCommOutput(res);
    } catch (err: any) {
      setCommError(err?.message || 'Could not reach the Core backend. Turn on internet and retry.');
    } finally {
      setCommLoading(false);
    }
  };

  const copyText = async (txt: string) => {
    try {
      await navigator.clipboard?.writeText(txt);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1600);
    } catch {}
  };

  return (
    <div className="anim-enter">
      {isOnboardingPreview && onProceedToGoals && (
        <div className="surface-card lime-glow" style={{ marginBottom: '1.25rem' }}>
          <span className="kicker">
            <Sparkles size={12} /> Mirror Unlocked — Ready For Your 4 Yearly Pillars
          </span>
          <h2 style={{ marginBottom: '0.4rem' }}>
            Now let&apos;s turn your <em>{coreProfile.name}</em> wiring into a 10X year.
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
            Review your Deep Mirror below, save your Share Card, then step into your 4 Yearly Goal Pillars (Personal, Financial, Mental, Social) and Academic Timetable.
          </p>
          <button type="button" className="btn-primary" onClick={onProceedToGoals} style={{ width: '100%' }}>
            Set My 4 Yearly Goal Pillars & Timetable
          </button>
        </div>
      )}

      {/* AI Memory Context Status Bar */}
      <div className="surface-card" style={{ borderColor: aiMemory ? 'var(--border-forest)' : 'var(--border-subtle)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
          <div style={{ flex: '1 1 220px' }}>
            <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.2rem' }}>
              {aiMemory ? `PERSONAL AI MEMORY ACTIVE (${aiMemory.sourceAi.toUpperCase()})` : 'PERSONAL AI MEMORY NOT CONNECTED'}
            </span>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {aiMemory
                ? aiMemory.summary
                : 'Import your ChatGPT, Gemini, or Claude memory so Core calibrates your scripts, rescheduler, and 10X plans to your exact courses & hustles.'}
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={onOpenAiMemory}>
            <Sparkles size={14} /> {aiMemory ? 'Update Memory' : 'Connect My AI'}
          </button>
        </div>
      </div>

      {/* Card 1: True Baseline (Core) */}
      <div className="surface-card accent-border">
        <span className="kicker">1. Who You Are When Nobody Is Trying To Play You (True Core)</span>
        <h2 style={{ marginBottom: '0.45rem' }}>{coreProfile.name}</h2>
        <p className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent-lime)', marginBottom: '0.75rem' }}>
          {result.coreIsSingle ? 'SINGLE DOMINANT BASELINE' : 'ORDERED 2-COLOR CORE BLEND'} • {coreProfile.tagline}
        </p>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.93rem' }}>{coreProfile.coreNarrative}</p>
      </div>

      {/* Card 2: Survival Shield */}
      <div className="surface-card">
        <span className="kicker subtle">2. Who Campus & Hustle Forced You To Become (Survival Armor)</span>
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

      {/* Card 3: Mask Split % & Bars */}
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
            ? `You spend your day wearing ${armorProfile.shortLabel} outside while your natural baseline runs on ${result.coreLabel}. That gap is why you can win an argument at 2 PM and still lie on your bed at 10 PM feeling drained.`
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

        <div className="inset-panel" style={{ marginTop: '1.15rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
          <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Does this mirror clock your real behavior?
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className={result.fitConfirmed === true ? 'btn-primary' : 'btn-ghost'}
              onClick={() => onConfirmFit(true)}
            >
              <Check size={14} /> Accurate
            </button>
            <button
              type="button"
              className={result.fitConfirmed === false ? 'btn-danger' : 'btn-ghost'}
              onClick={() => onConfirmFit(false)}
            >
              Doesn&apos;t fit
            </button>
          </div>
        </div>
      </div>

      {/* Card 4: Behind Closed Doors */}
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

      {/* Card 5: External Survival Playbook + Live Communicator */}
      <div className="surface-card">
        <span className="kicker subtle">
          <MessageSquare size={12} /> 5. External Survival Playbook & Live Communicator
        </span>
        <h3 style={{ marginBottom: '0.8rem' }}>Handling Lecturers, Debtors & Difficult People Without Losing Peace</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.2rem' }}>
          {extScripts.map((item, idx) => (
            <div key={idx} className="inset-panel">
              <strong style={{ fontSize: '0.88rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.25rem' }}>
                {item.title}
              </strong>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{item.guidance}</p>
              <div className="script-quote">{item.script}</div>
            </div>
          ))}
        </div>

        <div className="inset-panel" style={{ borderColor: 'var(--border-forest)' }}>
          <span className="field-label">Live Communicator — Generate an exact reply for a messy situation right now</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', margin: '0.6rem 0 0.75rem' }}>
            {(
              [
                ['lecturer', 'Lecturer / Supervisor'],
                ['debtor', 'Debtor / Unpaid Cash'],
                ['peer', 'Lazy Group Mate'],
                ['client', 'Difficult Client'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className="btn-ghost"
                onClick={() => setCommTarget(val)}
                style={{
                  borderColor: commTarget === val ? 'var(--accent-lime)' : undefined,
                  color: commTarget === val ? 'var(--accent-lime)' : undefined,
                  background: commTarget === val ? 'var(--accent-lime-soft)' : undefined,
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <textarea
            className="textarea-field"
            rows={2}
            maxLength={360}
            value={commInput}
            onChange={(e) => setCommInput(e.target.value)}
            placeholder="Describe what happened in one line (e.g., Course mate owing ₦10k just posted shawarma on status)..."
          />

          <button
            type="button"
            className="btn-primary"
            onClick={handleGenerateCommunicator}
            disabled={commLoading || !commInput.trim()}
            style={{ marginTop: '0.65rem' }}
          >
            {commLoading ? (
              <>
                <Loader2 size={16} /> Crafting Tactical Reply...
              </>
            ) : (
              'Generate Exact Move'
            )}
          </button>

          {commError && (
            <div className="error-banner">
              <span>{commError}</span>
              <button type="button" className="btn-ghost" onClick={handleGenerateCommunicator} style={{ alignSelf: 'flex-start' }}>
                <RefreshCw size={13} /> Retry
              </button>
            </div>
          )}

          {commOutput && (
            <div className="anim-enter" style={{ marginTop: '0.9rem' }}>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                <strong style={{ color: 'var(--accent-lime)' }}>Tactical Read:</strong> {commOutput.tactical_read}
              </p>
              <div className="script-quote">{commOutput.exact_script}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.55rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--warn-amber)' }}>Avoid: {commOutput.do_not_do}</span>
                <button type="button" className="btn-ghost" onClick={() => copyText(commOutput.exact_script)}>
                  <Copy size={13} /> {copiedScript ? 'Copied' : 'Copy Script'}
                </button>
              </div>
            </div>
          )}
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
