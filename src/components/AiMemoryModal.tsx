import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AiMemoryProfile, ExternalAiProvider, StudentTrackType } from '../types/core';
import {
  buildMemoryExtractionPrompt,
  copyAndOpenExternalAi,
  copyTextReliable,
  EXTERNAL_AI_META,
  parseMemoryBridgeJson,
  readClipboardText,
} from '../lib/aiBridge';

interface AiMemoryModalProps {
  open: boolean;
  studentType: StudentTrackType;
  aiMemory: AiMemoryProfile | null;
  onClose: () => void;
  onSaveMemory: (memory: AiMemoryProfile) => void;
  onClearMemory: () => void;
}

export const AiMemoryModal: React.FC<AiMemoryModalProps> = ({
  open,
  studentType,
  aiMemory,
  onClose,
  onSaveMemory,
  onClearMemory,
}) => {
  const [selectedAi, setSelectedAi] = useState<ExternalAiProvider>(
    aiMemory?.sourceAi && aiMemory.sourceAi !== 'other' ? aiMemory.sourceAi : 'chatgpt'
  );
  const [pastedJson, setPastedJson] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const extractionPrompt = buildMemoryExtractionPrompt(studentType);

  const handleLaunchAi = async (provider: ExternalAiProvider) => {
    setSelectedAi(provider);
    setErrorMsg('');
    const note = await copyAndOpenExternalAi(provider, extractionPrompt, false);
    setStatusNote(note);
  };

  const handleCopyPromptOnly = async () => {
    setErrorMsg('');
    const ok = await copyTextReliable(extractionPrompt);
    setStatusNote(
      ok
        ? 'Extraction prompt copied! Paste it into ChatGPT, Gemini, or Claude, then bring the JSON back here.'
        : 'Could not auto-copy on this device — select and copy the prompt manually.'
    );
  };

  const handlePasteFromClipboard = async () => {
    setErrorMsg('');
    try {
      const txt = await readClipboardText();
      if (txt) setPastedJson(txt);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Long-press the box below and tap Paste.');
    }
  };

  const handleImport = () => {
    setErrorMsg('');
    try {
      const parsed = parseMemoryBridgeJson(pastedJson, selectedAi);
      onSaveMemory(parsed);
      setPastedJson('');
      setStatusNote('AI Memory imported! Core will now personalize scenarios, scripts, and 10X plans around your real life.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid JSON output from AI.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 15, 15, 0.88)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        zIndex: 110,
        overflowY: 'auto',
      }}
    >
      <div
        className="surface-card accent-border anim-enter"
        style={{ width: '100%', maxWidth: 560, position: 'relative', maxHeight: '92vh', overflowY: 'auto' }}
      >
        <button
          type="button"
          className="btn-ghost"
          onClick={onClose}
          aria-label="Close AI Memory Bridge"
          style={{ position: 'absolute', top: '1rem', right: '1rem' }}
        >
          <X size={16} />
        </button>

        <span className="kicker">
          <Sparkles size={12} /> Hybrid AI Memory Bridge
        </span>
        <h2 style={{ marginBottom: '0.4rem' }}>Supercharge Core With Your Most-Used AI</h2>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          Pull your courses, side hustles, and recurring habits from ChatGPT, Gemini, or Claude in 30 seconds—so Core stops guessing and builds around your real life.
        </p>

        {/* Active Imported Memory Preview */}
        {aiMemory && (
          <div className="inset-panel" style={{ borderColor: 'var(--accent-lime)', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
              <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)' }}>
                <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                ACTIVE MEMORY ({aiMemory.sourceAi.toUpperCase()})
              </span>
              <button
                type="button"
                className="btn-ghost"
                onClick={onClearMemory}
                style={{ minHeight: 30, padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
              >
                <Trash2 size={12} /> Clear
              </button>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>{aiMemory.summary}</p>
            {aiMemory.coursesOrMajor.length > 0 && (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <strong>Courses/Major:</strong> {aiMemory.coursesOrMajor.join(' • ')}
              </p>
            )}
            {aiMemory.sideHustlesOrSkills.length > 0 && (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <strong>Hustles/Skills:</strong> {aiMemory.sideHustlesOrSkills.join(' • ')}
              </p>
            )}
            {aiMemory.recurringStruggles.length > 0 && (
              <p style={{ fontSize: '0.78rem', color: 'var(--warn-amber)' }}>
                <strong>Known Friction:</strong> {aiMemory.recurringStruggles.join(' • ')}
              </p>
            )}
          </div>
        )}

        {/* Step 1: Launch User's AI */}
        <div className="inset-panel" style={{ marginBottom: '0.9rem' }}>
          <span className="field-label">Step 1 — Copy Prompt & Open Your AI</span>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
            Tapping any button copies Core&apos;s extraction prompt automatically. Send it to your AI and copy the JSON block it replies with.
          </p>
          <div className="grid-3" style={{ marginBottom: '0.6rem' }}>
            {(['chatgpt', 'gemini', 'claude'] as ExternalAiProvider[]).map((prov) => (
              <button
                key={prov}
                type="button"
                className={selectedAi === prov ? 'btn-primary' : 'btn-secondary'}
                onClick={() => handleLaunchAi(prov)}
                style={{ fontSize: '0.82rem', padding: '0.55rem 0.7rem' }}
              >
                {EXTERNAL_AI_META[prov].name} <ExternalLink size={13} />
              </button>
            ))}
          </div>
          <button type="button" className="btn-ghost" onClick={handleCopyPromptOnly} style={{ width: '100%' }}>
            <Copy size={13} /> Copy Extraction Prompt Only
          </button>
        </div>

        {/* Step 2: Paste JSON Back */}
        <div className="inset-panel" style={{ marginBottom: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
            <span className="field-label" style={{ marginBottom: 0 }}>
              Step 2 — Paste Your AI&apos;s JSON Reply
            </span>
            <button
              type="button"
              className="btn-ghost"
              onClick={handlePasteFromClipboard}
              style={{ minHeight: 32, padding: '0.2rem 0.6rem', fontSize: '0.74rem' }}
            >
              <ClipboardPaste size={13} /> Paste
            </button>
          </div>
          <textarea
            className="textarea-field font-mono"
            rows={5}
            value={pastedJson}
            onChange={(e) => setPastedJson(e.target.value)}
            placeholder='Paste the full reply from ChatGPT, Gemini, or Claude here (even if it has extra text around the { ... } JSON)...'
            style={{ fontSize: '0.78rem' }}
          />
          <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
            Tip on Android APK: You can also tap <strong>Share → Core</strong> directly on your AI&apos;s JSON reply!
          </p>
        </div>

        {statusNote && (
          <div className="inset-panel" style={{ borderColor: 'var(--accent-lime)', color: 'var(--accent-lime)', fontSize: '0.82rem', marginBottom: '0.75rem' }}>
            {statusNote}
          </div>
        )}

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary"
            disabled={!pastedJson.trim()}
            onClick={handleImport}
            style={{ flex: 1 }}
          >
            Import Memory Into Core
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
