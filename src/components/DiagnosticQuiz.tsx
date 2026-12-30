import React, { useState } from 'react';
import { ArrowLeft, Loader2, PenLine, Sparkles, Wand2 } from 'lucide-react';
import { AiMemoryProfile, DiscColor, QuizAnswer, StudentScenario } from '../types/core';
import { triggerLightHaptic } from '../lib/nativeBridge';
import { apiScoreWriteIn } from '../lib/apiClient';
import { scoreWriteInLocally } from '../lib/scoringEngine';
import { formatAiMemoryForPrompt } from '../lib/aiBridge';

interface DiagnosticQuizProps {
  scenarios: StudentScenario[];
  step: number;
  answers: (QuizAnswer | null)[];
  aiMemory: AiMemoryProfile | null;
  onAnswer: (stepIdx: number, answer: QuizAnswer, pulseColor: DiscColor) => void;
  onBack: () => void;
  onOpenScenarioEditor: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export const DiagnosticQuiz: React.FC<DiagnosticQuizProps> = ({
  scenarios,
  step,
  answers,
  aiMemory,
  onAnswer,
  onBack,
  onOpenScenarioEditor,
}) => {
  const current = scenarios[step];
  const existing = answers[step];

  const [writeInOpen, setWriteInOpen] = useState(existing?.type === 'custom');
  const [writeInText, setWriteInText] = useState(existing?.type === 'custom' ? existing.text || '' : '');
  const [scoringCustom, setScoringCustom] = useState(false);

  const ratio = (step + 1) / scenarios.length;
  const progressPct = Math.round(14 + Math.pow(ratio, 0.75) * 86);

  const pickChoice = async (optIdx: number) => {
    await triggerLightHaptic();
    const opt = current.options[optIdx];
    const armorKeys = Object.keys(opt.armor) as DiscColor[];
    const coreKeys = Object.keys(opt.core) as DiscColor[];
    const pulse: DiscColor = armorKeys[0] || coreKeys[0] || 'G';
    setWriteInOpen(false);
    onAnswer(step, { type: 'choice', idx: optIdx }, pulse);
  };

  const submitWriteIn = async () => {
    const trimmed = writeInText.trim();
    if (!trimmed) return;
    await triggerLightHaptic();
    setScoringCustom(true);

    let scored = scoreWriteInLocally(trimmed, step);
    try {
      const aiScored = await apiScoreWriteIn({
        scenario_index: step,
        scenario_text: current.scenario,
        user_response: trimmed,
        ai_memory_context: formatAiMemoryForPrompt(aiMemory),
      });
      if (aiScored && aiScored.core && aiScored.armor) {
        scored = aiScored;
      }
    } catch {
      // Offline fallback already computed deterministically
    } finally {
      setScoringCustom(false);
    }

    const aEntries = Object.entries(scored.armor || {}) as [DiscColor, number][];
    const cEntries = Object.entries(scored.core || {}) as [DiscColor, number][];
    const topPulse =
      [...aEntries, ...cEntries].sort((a, b) => (b[1] || 0) - (a[1] || 0))[0]?.[0] || 'B';

    setWriteInOpen(false);
    onAnswer(step, { type: 'custom', text: trimmed, scored }, topPulse);
  };

  return (
    <div key={step} className="anim-enter">
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
          <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)', textTransform: 'uppercase' }}>
            {current.title}
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            {current.isPersonalized && (
              <span
                className="font-mono"
                style={{
                  fontSize: '0.66rem',
                  color: 'var(--accent-lime)',
                  background: 'var(--accent-lime-soft)',
                  border: '1px solid rgba(93, 214, 44, 0.3)',
                  padding: '0.15rem 0.45rem',
                  borderRadius: 99,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Sparkles size={10} /> TAILORED TO YOU
              </span>
            )}
            <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              0{step + 1} / 0{scenarios.length}
            </span>
          </div>
        </div>

        <h2 style={{ marginBottom: '0.75rem', fontSize: 'clamp(1.42rem, 3vw, 1.82rem)', lineHeight: 1.24 }}>
          {current.scenario}
        </h2>

        {/* If user imported memory but hasn't rewritten the 8 scenarios yet, offer a 1-tap rewrite button instead of a fake tip */}
        {aiMemory && !current.isPersonalized && (
          <div
            className="inset-panel"
            style={{
              marginBottom: '0.9rem',
              padding: '0.65rem 0.85rem',
              borderColor: 'var(--border-forest)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Your AI memory is loaded, but these are still the default scenarios.
            </span>
            <button
              type="button"
              className="btn-ghost"
              onClick={onOpenScenarioEditor}
              style={{ minHeight: 32, padding: '0.2rem 0.65rem', fontSize: '0.74rem', color: 'var(--accent-lime)', borderColor: 'var(--border-forest)' }}
            >
              <Wand2 size={12} /> Rewrite All 8 Now
            </button>
          </div>
        )}

        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>{current.prompt}</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {current.options.map((opt, idx) => {
            const isSelected = existing?.type === 'choice' && existing.idx === idx;
            return (
              <button
                key={idx}
                type="button"
                className={`tile-btn ${isSelected ? 'selected' : ''}`}
                onClick={() => pickChoice(idx)}
                style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '0.85rem' }}
              >
                <span
                  className="font-mono"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 7,
                    border: `1px solid ${isSelected ? 'var(--accent-lime)' : 'var(--border-subtle)'}`,
                    background: isSelected ? 'var(--accent-lime-soft)' : 'var(--bg-base)',
                    color: isSelected ? 'var(--accent-lime)' : 'var(--text-muted)',
                    fontSize: '0.76rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '0.1rem',
                  }}
                >
                  {LETTERS[idx]}
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <strong>{opt.headline}</strong>
                  <span>{opt.desc}</span>
                </div>
              </button>
            );
          })}

          {/* Option E: AI-Scored Write-In */}
          <button
            type="button"
            className={`tile-btn ${writeInOpen || existing?.type === 'custom' ? 'selected' : ''}`}
            onClick={() => setWriteInOpen(true)}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '0.85rem' }}
          >
            <span
              className="font-mono"
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                border: '1px solid var(--border-forest)',
                background: 'var(--bg-base)',
                color: 'var(--accent-lime)',
                fontSize: '0.76rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: '0.1rem',
              }}
            >
              E
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <PenLine size={14} /> None of these — write my real move (AI Scored)
              </strong>
              <span>
                {existing?.type === 'custom' && existing.text
                  ? `“${existing.text}”`
                  : 'Write exactly what you would do or say in English or Pidgin. Scored by AI using your memory when online.'}
              </span>
            </div>
          </button>
        </div>

        {writeInOpen && (
          <div className="inset-panel anim-enter" style={{ marginTop: '0.75rem', borderColor: 'var(--accent-lime)' }}>
            <label className="field-label" htmlFor="write-in-response">
              Your exact move (scored into your Core & Armor)
            </label>
            <textarea
              id="write-in-response"
              className="textarea-field"
              rows={3}
              maxLength={220}
              value={writeInText}
              onChange={(e) => setWriteInText(e.target.value)}
              placeholder="e.g., I'd keep quiet during the defense so we don't fail, then confront them sharply outside..."
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.65rem' }}>
              <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {writeInText.length} / 220
              </span>
              <button
                type="button"
                className="btn-primary"
                disabled={!writeInText.trim() || scoringCustom}
                onClick={submitWriteIn}
              >
                {scoringCustom ? (
                  <>
                    <Loader2 size={16} /> Scoring...
                  </>
                ) : (
                  'Lock In My Move'
                )}
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.35rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button type="button" className="btn-ghost" disabled={step === 0} onClick={onBack}>
            <ArrowLeft size={14} /> Previous
          </button>
          <button type="button" className="btn-ghost" onClick={onOpenScenarioEditor}>
            <Wand2 size={13} /> Edit / Customize Scenarios
          </button>
        </div>
      </div>
    </div>
  );
};
