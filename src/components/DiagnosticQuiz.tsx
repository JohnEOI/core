import React, { useState } from 'react';
import { ArrowLeft, Loader2, PenLine, Sparkles } from 'lucide-react';
import { AiMemoryProfile, DiscColor, QuizAnswer, StudentScenario } from '../types/core';
import { triggerLightHaptic } from '../lib/nativeBridge';
import { apiScoreWriteIn } from '../lib/apiClient';
import { scoreWriteInLocally } from '../lib/scoringEngine';
import { buildScenarioPersonalizationTip, formatAiMemoryForPrompt } from '../lib/aiBridge';

interface DiagnosticQuizProps {
  scenarios: StudentScenario[];
  step: number;
  answers: (QuizAnswer | null)[];
  aiMemory: AiMemoryProfile | null;
  onAnswer: (stepIdx: number, answer: QuizAnswer, pulseColor: DiscColor) => void;
  onBack: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export const DiagnosticQuiz: React.FC<DiagnosticQuizProps> = ({
  scenarios,
  step,
  answers,
  aiMemory,
  onAnswer,
  onBack,
}) => {
  const current = scenarios[step];
  const existing = answers[step];

  const [writeInOpen, setWriteInOpen] = useState(existing?.type === 'custom');
  const [writeInText, setWriteInText] = useState(existing?.type === 'custom' ? existing.text || '' : '');
  const [scoringCustom, setScoringCustom] = useState(false);

  const ratio = (step + 1) / scenarios.length;
  const progressPct = Math.round(14 + Math.pow(ratio, 0.75) * 86);
  const memoryTip = buildScenarioPersonalizationTip(aiMemory, step);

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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
          <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)', textTransform: 'uppercase' }}>
            {current.title}
          </span>
          <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            0{step + 1} / 0{scenarios.length}
          </span>
        </div>

        <h2 style={{ marginBottom: '0.75rem', fontSize: 'clamp(1.45rem, 3vw, 1.85rem)', lineHeight: 1.24 }}>
          {current.scenario}
        </h2>

        {memoryTip && (
          <div
            className="inset-panel"
            style={{
              marginBottom: '0.85rem',
              padding: '0.65rem 0.85rem',
              borderColor: 'var(--border-forest)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.82rem',
              color: 'var(--accent-lime)',
            }}
          >
            <Sparkles size={14} style={{ flexShrink: 0 }} />
            <span>{memoryTip}</span>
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
                  : 'Write exactly what you would do or say in English or Pidgin. Scored by AI when online.'}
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

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.35rem' }}>
          <button type="button" className="btn-ghost" disabled={step === 0} onClick={onBack}>
            <ArrowLeft size={14} /> Previous
          </button>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Progress auto-saved on reload
          </span>
        </div>
      </div>
    </div>
  );
};
