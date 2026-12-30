import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Edit3,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  AiMemoryProfile,
  ExternalAiProvider,
  PersonalizedScenarioPatch,
  StudentTrackType,
} from '../types/core';
import {
  buildMemoryExtractionPrompt,
  buildScenarioRewriteBridgePrompt,
  copyAndOpenExternalAi,
  copyTextReliable,
  EXTERNAL_AI_META,
  formatAiMemoryForPrompt,
  parseMemoryAndScenariosBridgeJson,
  parseScenariosBridgeJson,
  readClipboardText,
} from '../lib/aiBridge';
import { apiPersonalizeScenarios } from '../lib/apiClient';
import { resolveActiveScenarios } from '../data/studentScenarios';

interface AiMemoryModalProps {
  open: boolean;
  initialTab?: 'import' | 'edit' | 'scenarios';
  studentType: StudentTrackType;
  aiMemory: AiMemoryProfile | null;
  customScenarios: PersonalizedScenarioPatch[];
  onClose: () => void;
  onSaveMemory: (memory: AiMemoryProfile, scenarios?: PersonalizedScenarioPatch[]) => void;
  onUpdateCustomScenarios: (scenarios: PersonalizedScenarioPatch[]) => void;
  onClearMemory: () => void;
}

const listToLines = (arr?: string[]) => (arr && arr.length ? arr.join('\n') : '');
const linesToList = (txt: string, max = 15) =>
  txt
    .split(/\r?\n/)
    .map((s) => s.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, max);

export const AiMemoryModal: React.FC<AiMemoryModalProps> = ({
  open,
  initialTab,
  studentType,
  aiMemory,
  customScenarios,
  onClose,
  onSaveMemory,
  onUpdateCustomScenarios,
  onClearMemory,
}) => {
  const [tab, setTab] = useState<'import' | 'edit' | 'scenarios'>(
    initialTab || (aiMemory ? 'edit' : 'import')
  );
  const [selectedAi, setSelectedAi] = useState<ExternalAiProvider>(
    aiMemory?.sourceAi && aiMemory.sourceAi !== 'other' ? aiMemory.sourceAi : 'chatgpt'
  );
  const [includeScenariosInPrompt, setIncludeScenariosInPrompt] = useState(true);
  const [pastedJson, setPastedJson] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Editable Memory Form State
  const [editLevel, setEditLevel] = useState('');
  const [editUniDept, setEditUniDept] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editCourses, setEditCourses] = useState('');
  const [editHustles, setEditHustles] = useState('');
  const [editProjects, setEditProjects] = useState('');
  const [editStruggles, setEditStruggles] = useState('');
  const [editGoals, setEditGoals] = useState('');
  const [editPeople, setEditPeople] = useState('');
  const [editExtraNotes, setEditExtraNotes] = useState('');
  const [editEntrepreneur, setEditEntrepreneur] = useState(studentType === 'student_entrepreneur');

  // Scenario Rewriting & Manual Editing State
  const [rewritingInCore, setRewritingInCore] = useState(false);
  const [scenarioPasteOpen, setScenarioPasteOpen] = useState(false);
  const [scenarioPasteText, setScenarioPasteText] = useState('');
  const [editingScenarioIdx, setEditingScenarioIdx] = useState<number | null>(null);
  const [editScenTitle, setEditScenTitle] = useState('');
  const [editScenBody, setEditScenBody] = useState('');
  const [editScenPrompt, setEditScenPrompt] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab || (aiMemory ? 'edit' : 'import'));
    setStatusNote('');
    setErrorMsg('');
    setEditLevel(aiMemory?.academicLevel || '');
    setEditUniDept(aiMemory?.universityAndDept || '');
    setEditSummary(aiMemory?.summary || '');
    setEditCourses(listToLines(aiMemory?.coursesOrMajor));
    setEditHustles(listToLines(aiMemory?.sideHustlesOrSkills));
    setEditProjects(listToLines(aiMemory?.activeProjects));
    setEditStruggles(listToLines(aiMemory?.recurringStruggles));
    setEditGoals(listToLines(aiMemory?.activeGoals));
    setEditPeople(listToLines(aiMemory?.keyPeopleAndDynamics));
    setEditExtraNotes(aiMemory?.extraNotes || '');
    setEditEntrepreneur(
      typeof aiMemory?.studentEntrepreneurDetected === 'boolean'
        ? aiMemory.studentEntrepreneurDetected
        : studentType === 'student_entrepreneur'
    );
  }, [open, aiMemory, initialTab, studentType]);

  if (!open) return null;

  const extractionPrompt = buildMemoryExtractionPrompt(studentType, includeScenariosInPrompt);
  const activeScenarios = resolveActiveScenarios(studentType, customScenarios);
  const personalizedCount = activeScenarios.filter((s) => s.isPersonalized).length;

  const buildCurrentEditedMemory = (): AiMemoryProfile => ({
    sourceAi: aiMemory?.sourceAi || selectedAi,
    importedAt: new Date().toISOString(),
    academicLevel: editLevel.trim(),
    universityAndDept: editUniDept.trim(),
    summary: editSummary.trim() || 'Student personal memory profile.',
    coursesOrMajor: linesToList(editCourses, 15),
    sideHustlesOrSkills: linesToList(editHustles, 15),
    activeProjects: linesToList(editProjects, 12),
    recurringStruggles: linesToList(editStruggles, 12),
    activeGoals: linesToList(editGoals, 12),
    keyPeopleAndDynamics: linesToList(editPeople, 10),
    extraNotes: editExtraNotes.trim(),
    studentEntrepreneurDetected: editEntrepreneur,
  });

  const handleLaunchAiImport = async (provider: ExternalAiProvider) => {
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
        ? 'Deep Forensic Prompt copied! Send it to ChatGPT, Gemini, or Claude, then paste the JSON reply below.'
        : 'Could not auto-copy on this device — select and copy manually.'
    );
  };

  const handlePasteFromClipboard = async (setter: (v: string) => void) => {
    setErrorMsg('');
    try {
      const txt = await readClipboardText();
      if (txt) setter(txt);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Long-press the text box below and tap Paste.');
    }
  };

  const handleImportJson = () => {
    setErrorMsg('');
    try {
      const { memory, customScenarios: parsedScenarios } = parseMemoryAndScenariosBridgeJson(
        pastedJson,
        selectedAi
      );

      if (memory) {
        onSaveMemory(memory, parsedScenarios.length > 0 ? parsedScenarios : undefined);
        setEditLevel(memory.academicLevel || '');
        setEditUniDept(memory.universityAndDept || '');
        setEditSummary(memory.summary || '');
        setEditCourses(listToLines(memory.coursesOrMajor));
        setEditHustles(listToLines(memory.sideHustlesOrSkills));
        setEditProjects(listToLines(memory.activeProjects));
        setEditStruggles(listToLines(memory.recurringStruggles));
        setEditGoals(listToLines(memory.activeGoals));
        setEditPeople(listToLines(memory.keyPeopleAndDynamics));
        setEditExtraNotes(memory.extraNotes || '');
        setEditEntrepreneur(Boolean(memory.studentEntrepreneurDetected));
      } else if (parsedScenarios.length > 0) {
        onUpdateCustomScenarios(parsedScenarios);
      }

      setPastedJson('');
      setStatusNote(
        parsedScenarios.length > 0
          ? `Imported your deep memory AND ${parsedScenarios.length} custom rewritten scenarios! Review or edit any outdated detail (like your level) below.`
          : 'Deep memory imported! Review and edit any details below, then switch to "8 Scenarios" to rewrite your quiz.'
      );
      setTab('edit');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid JSON output from AI.');
    }
  };

  const handleSaveManualEdits = () => {
    setErrorMsg('');
    const updated = buildCurrentEditedMemory();
    onSaveMemory(updated);
    setStatusNote(
      'Edits saved! Switch to "8 Scenarios" and tap Rewrite to update all 8 diagnostic questions with your edited info.'
    );
  };

  const handleRewriteScenariosInCore = async () => {
    setErrorMsg('');
    setStatusNote('');
    const mem = aiMemory ? buildCurrentEditedMemory() : buildCurrentEditedMemory();
    const formatted = formatAiMemoryForPrompt(mem);
    if (formatted.length < 15) {
      setErrorMsg('Add your level, courses, hustles, or summary in "Edit Memory" first so Core has real details to write from.');
      return;
    }

    onSaveMemory(mem);
    setRewritingInCore(true);
    try {
      const res = await apiPersonalizeScenarios({
        ai_memory_context: formatted,
        student_type: mem.studentEntrepreneurDetected ? 'student_entrepreneur' : studentType,
        academic_level: mem.academicLevel || '',
        university_and_dept: mem.universityAndDept || '',
      });
      if (res.custom_scenarios && res.custom_scenarios.length > 0) {
        onUpdateCustomScenarios(res.custom_scenarios);
        setStatusNote(`Rewrote all ${res.custom_scenarios.length} diagnostic scenarios using your updated memory!`);
      } else {
        setErrorMsg('Backend returned empty scenarios. Try "Rewrite in My Own AI" below.');
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Could not reach Core backend right now. Use "Rewrite in My Own AI" below instead.'
      );
    } finally {
      setRewritingInCore(false);
    }
  };

  const handleLaunchUserAiForScenarios = async (provider: ExternalAiProvider) => {
    setErrorMsg('');
    const mem = buildCurrentEditedMemory();
    onSaveMemory(mem);
    const prompt = buildScenarioRewriteBridgePrompt(
      mem,
      mem.studentEntrepreneurDetected ? 'student_entrepreneur' : studentType
    );
    const note = await copyAndOpenExternalAi(provider, prompt, false);
    setScenarioPasteOpen(true);
    setStatusNote(note);
  };

  const handleCopyScenarioPromptOnly = async () => {
    setErrorMsg('');
    const mem = buildCurrentEditedMemory();
    onSaveMemory(mem);
    const prompt = buildScenarioRewriteBridgePrompt(
      mem,
      mem.studentEntrepreneurDetected ? 'student_entrepreneur' : studentType
    );
    const ok = await copyTextReliable(prompt);
    setScenarioPasteOpen(true);
    setStatusNote(
      ok
        ? '8-Scenario Rewrite Prompt copied with your edited memory! Paste into your AI, then paste the JSON reply below.'
        : 'Could not auto-copy on this device.'
    );
  };

  const handleImportScenariosJson = () => {
    setErrorMsg('');
    try {
      const parsed = parseScenariosBridgeJson(scenarioPasteText);
      onUpdateCustomScenarios(parsed);
      setScenarioPasteText('');
      setScenarioPasteOpen(false);
      setStatusNote(`Loaded ${parsed.length} personalized scenarios into your Core diagnostic!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not parse custom scenarios JSON.');
    }
  };

  const startEditingSingleScenario = (idx: number) => {
    const s = activeScenarios[idx];
    setEditingScenarioIdx(idx);
    setEditScenTitle(s.title);
    setEditScenBody(s.scenario);
    setEditScenPrompt(s.prompt);
  };

  const saveSingleScenarioEdit = () => {
    if (editingScenarioIdx === null) return;
    const nextList: PersonalizedScenarioPatch[] = activeScenarios.map((s, idx) => {
      if (idx === editingScenarioIdx) {
        return {
          id: idx + 1,
          title: editScenTitle.trim() || s.title,
          scenario: editScenBody.trim() || s.scenario,
          prompt: editScenPrompt.trim() || s.prompt,
          options: s.options.map((o) => ({ headline: o.headline, desc: o.desc })),
        };
      }
      return {
        id: idx + 1,
        title: s.title,
        scenario: s.scenario,
        prompt: s.prompt,
        options: s.options.map((o) => ({ headline: o.headline, desc: o.desc })),
      };
    });
    onUpdateCustomScenarios(nextList);
    setEditingScenarioIdx(null);
    setStatusNote(`Saved your manual edit to Scenario 0${editingScenarioIdx + 1}.`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 15, 15, 0.9)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.75rem',
        zIndex: 110,
      }}
    >
      <div
        className="surface-card accent-border anim-enter"
        style={{
          width: '100%',
          maxWidth: 640,
          position: 'relative',
          maxHeight: '92vh',
          overflowY: 'auto',
          marginBottom: 0,
        }}
      >
        <button
          type="button"
          className="btn-ghost"
          onClick={onClose}
          aria-label="Close AI Memory Bridge"
          style={{ position: 'absolute', top: '0.9rem', right: '0.9rem' }}
        >
          <X size={16} />
        </button>

        <span className="kicker">
          <Sparkles size={12} /> Deep AI Memory & Custom Scenarios
        </span>
        <h2 style={{ marginBottom: '0.35rem', paddingRight: '2.5rem' }}>
          Your Personal Context Engine
        </h2>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          Import deep context from ChatGPT, Gemini, or Claude, edit anything outdated or missing yourself, and rewrite all 8 diagnostic scenarios around your real life.
        </p>

        {/* 3-Tab Switcher */}
        <div className="grid-3" style={{ marginBottom: '1rem', gap: '0.45rem' }}>
          <button
            type="button"
            className={tab === 'import' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('import')}
            style={{ fontSize: '0.8rem', padding: '0.5rem 0.6rem' }}
          >
            <Sparkles size={13} /> 1. Import AI
          </button>
          <button
            type="button"
            className={tab === 'edit' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('edit')}
            style={{ fontSize: '0.8rem', padding: '0.5rem 0.6rem' }}
          >
            <Edit3 size={13} /> 2. Edit Memory
          </button>
          <button
            type="button"
            className={tab === 'scenarios' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('scenarios')}
            style={{ fontSize: '0.8rem', padding: '0.5rem 0.6rem' }}
          >
            <Wand2 size={13} /> 3. 8 Scenarios ({personalizedCount}/8)
          </button>
        </div>

        {statusNote && (
          <div
            className="inset-panel"
            style={{
              borderColor: 'var(--accent-lime)',
              color: 'var(--accent-lime)',
              fontSize: '0.82rem',
              marginBottom: '0.85rem',
            }}
          >
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {statusNote}
          </div>
        )}

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {/* ================================================================= */}
        {/* TAB 1: IMPORT FROM USER'S AI (DEEP FORENSIC PROMPT)               */}
        {/* ================================================================= */}
        {tab === 'import' && (
          <div className="anim-enter">
            <div className="inset-panel" style={{ marginBottom: '0.9rem' }}>
              <span className="field-label">Step 1 — Copy Deep Forensic Prompt & Open Your AI</span>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
                This upgraded prompt explicitly stops your AI from being shallow—pulling your real courses, projects, hustles, people dynamics, struggles, and optionally rewriting all 8 scenarios in one shot.
              </p>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '0.82rem',
                  color: 'var(--text-primary)',
                  marginBottom: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={includeScenariosInPrompt}
                  onChange={(e) => setIncludeScenariosInPrompt(e.target.checked)}
                  style={{ accentColor: '#5DD62C', width: 16, height: 16 }}
                />
                <span>Also have my AI rewrite all 8 Core diagnostic scenarios immediately</span>
              </label>

              <div className="grid-3" style={{ marginBottom: '0.55rem' }}>
                {(['chatgpt', 'gemini', 'claude'] as ExternalAiProvider[]).map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    className={selectedAi === prov ? 'btn-primary' : 'btn-secondary'}
                    onClick={() => handleLaunchAiImport(prov)}
                    style={{ fontSize: '0.82rem', padding: '0.55rem 0.65rem' }}
                  >
                    {EXTERNAL_AI_META[prov].name} <ExternalLink size={12} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleCopyPromptOnly}
                style={{ width: '100%' }}
              >
                <Copy size={13} /> Copy Full Deep Prompt Only
              </button>
            </div>

            <div className="inset-panel" style={{ marginBottom: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <span className="field-label" style={{ marginBottom: 0 }}>
                  Step 2 — Paste Your AI&apos;s JSON Output
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handlePasteFromClipboard(setPastedJson)}
                  style={{ minHeight: 32, padding: '0.2rem 0.6rem', fontSize: '0.74rem' }}
                >
                  <ClipboardPaste size={13} /> Paste
                </button>
              </div>
              <textarea
                className="textarea-field font-mono"
                rows={6}
                value={pastedJson}
                onChange={(e) => setPastedJson(e.target.value)}
                placeholder="Paste the full JSON reply from ChatGPT, Gemini, or Claude here..."
                style={{ fontSize: '0.76rem' }}
              />
              <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                After importing, Core switches automatically to <strong>Edit Memory</strong> so you can fix anything outdated (e.g., update your level or add extra details).
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                disabled={!pastedJson.trim()}
                onClick={handleImportJson}
                style={{ flex: 1 }}
              >
                Import Deep Memory Into Core
              </button>
              <button type="button" className="btn-ghost" onClick={() => setTab('edit')}>
                Type Manually Instead
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: FULL MANUAL MEMORY EDITOR (FIX LEVEL, ADD DETAILS, SAVE)   */}
        {/* ================================================================= */}
        {tab === 'edit' && (
          <div className="anim-enter" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="grid-2">
              <div>
                <label className="field-label" htmlFor="mem-level">
                  Current Academic Level
                </label>
                <input
                  id="mem-level"
                  className="input-field"
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value)}
                  placeholder="e.g., 400 Level"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="mem-uni">
                  University & Department
                </label>
                <input
                  id="mem-uni"
                  className="input-field"
                  value={editUniDept}
                  onChange={(e) => setEditUniDept(e.target.value)}
                  placeholder="e.g., FUTMinna — Mechatronics"
                />
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.84rem',
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={editEntrepreneur}
                onChange={(e) => setEditEntrepreneur(e.target.checked)}
                style={{ accentColor: '#5DD62C', width: 16, height: 16 }}
              />
              <span>Student-Entrepreneur Mode (include clients, ventures & cashflow in scenarios)</span>
            </label>

            <div>
              <label className="field-label" htmlFor="mem-summary">
                Detailed Personal Summary
              </label>
              <textarea
                id="mem-summary"
                className="textarea-field"
                rows={4}
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                placeholder="Who you are, what you're studying, what you're building, and what matters most this year..."
              />
            </div>

            <div className="grid-2">
              <div>
                <label className="field-label" htmlFor="mem-courses">
                  Courses & Academic Obligations (1 per line)
                </label>
                <textarea
                  id="mem-courses"
                  className="textarea-field"
                  rows={4}
                  value={editCourses}
                  onChange={(e) => setEditCourses(e.target.value)}
                  placeholder={"Control Engineering\nRobotics & Embedded Systems\n400L SIWES / Group Project"}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="mem-hustles">
                  Side Hustles, Agencies & Skills (1 per line)
                </label>
                <textarea
                  id="mem-hustles"
                  className="textarea-field"
                  rows={4}
                  value={editHustles}
                  onChange={(e) => setEditHustles(e.target.value)}
                  placeholder={"Shopify / Wix CRO Freelancing\nAgency Client Outreach\nPython & Video Grading"}
                />
              </div>
            </div>

            <div className="grid-2">
              <div>
                <label className="field-label" htmlFor="mem-projects">
                  Active Projects & Builds (1 per line)
                </label>
                <textarea
                  id="mem-projects"
                  className="textarea-field"
                  rows={3}
                  value={editProjects}
                  onChange={(e) => setEditProjects(e.target.value)}
                  placeholder={"Core Student OS APK\nCold Outreach Web App\nAgency Site"}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="mem-struggles">
                  Recurring Struggles & Triggers (1 per line)
                </label>
                <textarea
                  id="mem-struggles"
                  className="textarea-field"
                  rows={3}
                  value={editStruggles}
                  onChange={(e) => setEditStruggles(e.target.value)}
                  placeholder={"Balancing lectures with client deadlines\nPower outages before submissions"}
                />
              </div>
            </div>

            <div className="grid-2">
              <div>
                <label className="field-label" htmlFor="mem-goals">
                  Active Yearly Goals (1 per line)
                </label>
                <textarea
                  id="mem-goals"
                  className="textarea-field"
                  rows={3}
                  value={editGoals}
                  onChange={(e) => setEditGoals(e.target.value)}
                  placeholder={"First-class 400L GPA\nConsistent international client revenue"}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="mem-people">
                  Key People & Dynamics (1 per line)
                </label>
                <textarea
                  id="mem-people"
                  className="textarea-field"
                  rows={3}
                  value={editPeople}
                  onChange={(e) => setEditPeople(e.target.value)}
                  placeholder={"Agency teammates\nEngineering project group\nSiblings at home"}
                />
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="mem-extra">
                Extra Notes & Manual Additions (Anything Your AI Missed or Got Wrong)
              </label>
              <textarea
                id="mem-extra"
                className="textarea-field"
                rows={3}
                value={editExtraNotes}
                onChange={(e) => setEditExtraNotes(e.target.value)}
                placeholder="Add any extra context, current exam schedule, new venture, or personal quirks..."
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: '0.25rem' }}>
              <button type="button" className="btn-primary" onClick={handleSaveManualEdits} style={{ flex: '1 1 180px' }}>
                <Save size={15} /> Save My Edits
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={rewritingInCore}
                onClick={async () => {
                  handleSaveManualEdits();
                  setTab('scenarios');
                  await handleRewriteScenariosInCore();
                }}
                style={{ flex: '1 1 200px' }}
              >
                {rewritingInCore ? (
                  <>
                    <Loader2 size={15} /> Rewriting 8 Scenarios...
                  </>
                ) : (
                  <>
                    <Wand2 size={15} /> Save & Rewrite 8 Scenarios
                  </>
                )}
              </button>
              {aiMemory && (
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    onClearMemory();
                    setStatusNote('Cleared imported AI memory and reset scenarios to default.');
                  }}
                >
                  <Trash2 size={14} /> Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: REWRITE, PREVIEW & MANUALLY EDIT ALL 8 SCENARIOS           */}
        {/* ================================================================= */}
        {tab === 'scenarios' && (
          <div className="anim-enter">
            <div className="inset-panel" style={{ marginBottom: '0.9rem', borderColor: 'var(--border-forest)' }}>
              <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.35rem' }}>
                GENERATE ALL 8 SCENARIOS FROM YOUR EDITED MEMORY
              </span>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                This actually rewrites every scenario story, title, and option A–D wording around your edited profile (while keeping Core&apos;s DISC math intact).
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={rewritingInCore}
                  onClick={handleRewriteScenariosInCore}
                  style={{ flex: '1 1 200px' }}
                >
                  {rewritingInCore ? (
                    <>
                      <Loader2 size={15} /> Rewriting 8 Scenarios...
                    </>
                  ) : (
                    <>
                      <RefreshCw size={15} /> Rewrite in Core AI (Instant)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setScenarioPasteOpen((v) => !v)}
                  style={{ flex: '1 1 200px' }}
                >
                  <Sparkles size={14} /> Rewrite in My Own AI (Free)
                </button>
              </div>

              {scenarioPasteOpen && (
                <div className="inset-panel anim-enter" style={{ marginTop: '0.65rem', borderColor: 'var(--accent-lime)' }}>
                  <div className="grid-3" style={{ marginBottom: '0.5rem' }}>
                    {(['chatgpt', 'gemini', 'claude'] as ExternalAiProvider[]).map((prov) => (
                      <button
                        key={prov}
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleLaunchUserAiForScenarios(prov)}
                        style={{ fontSize: '0.78rem', padding: '0.45rem 0.55rem' }}
                      >
                        {EXTERNAL_AI_META[prov].name} <ExternalLink size={12} />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleCopyScenarioPromptOnly}
                    style={{ width: '100%', marginBottom: '0.6rem' }}
                  >
                    <Copy size={13} /> Copy 8-Scenario Rewrite Prompt
                  </button>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span className="field-label" style={{ marginBottom: 0 }}>
                      Paste JSON With Rewritten Scenarios
                    </span>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => handlePasteFromClipboard(setScenarioPasteText)}
                      style={{ minHeight: 30, padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
                    >
                      <ClipboardPaste size={12} /> Paste
                    </button>
                  </div>
                  <textarea
                    className="textarea-field font-mono"
                    rows={4}
                    value={scenarioPasteText}
                    onChange={(e) => setScenarioPasteText(e.target.value)}
                    placeholder="Paste the JSON reply containing custom_scenarios..."
                    style={{ fontSize: '0.76rem' }}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={!scenarioPasteText.trim()}
                    onClick={handleImportScenariosJson}
                    style={{ width: '100%', marginTop: '0.55rem' }}
                  >
                    Apply Rewritten Scenarios
                  </button>
                </div>
              )}
            </div>

            {/* Preview & Manual Edit List of All 8 Scenarios */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem' }}>
              <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                ACTIVE QUIZ SCENARIOS ({personalizedCount}/8 PERSONALIZED)
              </span>
              {customScenarios.length > 0 && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    onUpdateCustomScenarios([]);
                    setStatusNote('Reset scenarios back to Core defaults.');
                  }}
                  style={{ minHeight: 30, padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
                >
                  <RotateCcw size={12} /> Reset Defaults
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {activeScenarios.map((scen, idx) => {
                const isEditing = editingScenarioIdx === idx;
                return (
                  <div
                    key={scen.id}
                    className="inset-panel"
                    style={{
                      borderColor: scen.isPersonalized ? 'var(--border-forest)' : 'var(--border-subtle)',
                    }}
                  >
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <input
                          className="input-field"
                          value={editScenTitle}
                          onChange={(e) => setEditScenTitle(e.target.value)}
                          placeholder="Scenario title"
                        />
                        <textarea
                          className="textarea-field"
                          rows={4}
                          value={editScenBody}
                          onChange={(e) => setEditScenBody(e.target.value)}
                          placeholder="Scenario situation"
                        />
                        <input
                          className="input-field"
                          value={editScenPrompt}
                          onChange={(e) => setEditScenPrompt(e.target.value)}
                          placeholder="Question prompt"
                        />
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button type="button" className="btn-primary" onClick={saveSingleScenarioEdit}>
                            <Save size={14} /> Save Scenario
                          </button>
                          <button type="button" className="btn-ghost" onClick={() => setEditingScenarioIdx(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                          <span className="font-mono" style={{ fontSize: '0.72rem', color: scen.isPersonalized ? 'var(--accent-lime)' : 'var(--text-muted)' }}>
                            {scen.title} {scen.isPersonalized ? '• CUSTOM' : '• DEFAULT'}
                          </span>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => startEditingSingleScenario(idx)}
                            style={{ minHeight: 28, padding: '0.15rem 0.5rem', fontSize: '0.72rem' }}
                          >
                            <Edit3 size={11} /> Edit
                          </button>
                        </div>
                        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{scen.scenario}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
