import React, { useRef, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  ClipboardPaste,
  Coins,
  Copy,
  ExternalLink,
  Flame,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  User,
  Users,
  Youtube,
  Zap,
} from 'lucide-react';
import {
  AiMemoryProfile,
  DiagnosticResult,
  ExternalAiProvider,
  GoalInputMode,
  GoalPillar,
  ScheduleBlock,
  UserProfileMeta,
  YearlyGoal,
} from '../types/core';
import { apiAmplifyGoal10X, apiParseVoiceGoals, apiResearchGoal10X } from '../lib/apiClient';
import { triggerLightHaptic, VoiceNoteRecorder } from '../lib/nativeBridge';
import {
  buildGoalResearchBridgePrompt,
  copyAndOpenExternalAi,
  copyTextReliable,
  EXTERNAL_AI_META,
  formatAiMemoryForPrompt,
  parseGoalPlanBridgeJson,
  readClipboardText,
} from '../lib/aiBridge';

interface YearlyGoals10XProps {
  goals: YearlyGoal[];
  focusPillars: GoalPillar[];
  result: DiagnosticResult;
  profile: UserProfileMeta;
  aiMemory: AiMemoryProfile | null;
  onToggleFocusPillar: (pillar: GoalPillar) => void;
  onAddGoals: (newGoals: YearlyGoal[]) => void;
  onUpdateGoal: (goal: YearlyGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onPushTaskToToday: (block: ScheduleBlock) => void;
}

const PILLAR_META: Record<
  GoalPillar,
  { label: string; subtitle: string; icon: React.ReactNode; examples: string }
> = {
  personal: {
    label: 'Personal',
    subtitle: 'Academics / CGPA, core skills, physical health & daily standards',
    icon: <User size={16} />,
    examples: 'e.g., Hit 4.65 CGPA this semester, master SolidWorks & Python',
  },
  financial: {
    label: 'Financial',
    subtitle: 'Freelance income, side business revenue, clients & savings',
    icon: <Coins size={16} />,
    examples: 'e.g., Close 5 UK Shopify clients and save ₦1.5M before graduation',
  },
  mental: {
    label: 'Mental',
    subtitle: 'Deep focus, beating procrastination, exam calm & discipline',
    icon: <Brain size={16} />,
    examples: 'e.g., Kill phone scrolling before noon and eliminate exam panic',
  },
  social: {
    label: 'Social',
    subtitle: 'High-value campus network, mentors, communication & team leadership',
    icon: <Users size={16} />,
    examples: 'e.g., Build a 3-person engineering startup squad & speak confidently',
  },
};

export const YearlyGoals10X: React.FC<YearlyGoals10XProps> = ({
  goals,
  focusPillars,
  result,
  profile,
  aiMemory,
  onToggleFocusPillar,
  onAddGoals,
  onUpdateGoal,
  onDeleteGoal,
  onPushTaskToToday,
}) => {
  const [activePillar, setActivePillar] = useState<GoalPillar>('personal');
  const [goalTitle, setGoalTitle] = useState('');
  const [targetMetric, setTargetMetric] = useState('');
  const [inputMode, setInputMode] = useState<GoalInputMode>('research');
  const [userStrategy, setUserStrategy] = useState('');

  // Voice Note Recorder State
  const recorderRef = useRef<VoiceNoteRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const [voiceParsing, setVoiceParsing] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');

  // Backend Plan Generation State
  const [buildingGoalId, setBuildingGoalId] = useState<string | null>(null);
  const [planError, setPlanError] = useState<{ goalId: string; message: string } | null>(null);
  const [pushedToast, setPushedToast] = useState('');

  // User's Own AI Bridge Drawer State (per goal)
  const [bridgeGoalId, setBridgeGoalId] = useState<string | null>(null);
  const [bridgePasteText, setBridgePasteText] = useState('');
  const [bridgeStatusNote, setBridgeStatusNote] = useState('');
  const [bridgeError, setBridgeError] = useState('');

  const handleToggleVoice = async () => {
    setVoiceError('');
    if (!recording) {
      try {
        await triggerLightHaptic();
        recorderRef.current = new VoiceNoteRecorder();
        await recorderRef.current.start();
        setRecording(true);
      } catch (err: any) {
        setVoiceError(err?.message || 'Microphone access denied or unavailable.');
      }
      return;
    }

    setRecording(false);
    setVoiceParsing(true);
    try {
      const blob = await recorderRef.current!.stop();
      const parsed = await apiParseVoiceGoals(blob, profile.studentType === 'student_entrepreneur');
      setVoiceTranscript(parsed.transcript || '');

      if (parsed.goals && parsed.goals.length > 0) {
        const created: YearlyGoal[] = parsed.goals.map((g, i) => ({
          id: `goal_${Date.now()}_${i}`,
          pillar: g.pillar || activePillar,
          title: g.title,
          targetMetric: g.target_metric || '',
          is10xFocus: focusPillars.includes(g.pillar || activePillar),
          inputMode: g.input_mode || 'research',
          userStrategyText: g.user_strategy_text || '',
          plan: null,
          youtubeSources: [],
          status: 'active',
          currentDay: 1,
          createdAt: new Date().toISOString(),
        }));
        onAddGoals(created);
      } else {
        setVoiceError('Could not detect distinct goals in that clip. Try speaking clearly with each goal.');
      }
    } catch (err: any) {
      setVoiceError(err?.message || 'Voice note parsing failed. Verify your internet connection and Render backend.');
    } finally {
      setVoiceParsing(false);
    }
  };

  const handleManualAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const newGoal: YearlyGoal = {
      id: `goal_${Date.now()}`,
      pillar: activePillar,
      title: goalTitle.trim(),
      targetMetric: targetMetric.trim(),
      is10xFocus: focusPillars.includes(activePillar),
      inputMode,
      userStrategyText: inputMode === 'user_known' ? userStrategy.trim() : '',
      plan: null,
      youtubeSources: [],
      status: 'active',
      currentDay: 1,
      createdAt: new Date().toISOString(),
    };
    onAddGoals([newGoal]);
    setGoalTitle('');
    setTargetMetric('');
    setUserStrategy('');
  };

  const generateGoalPlanBackend = async (goal: YearlyGoal) => {
    setBuildingGoalId(goal.id);
    setPlanError(null);
    const is10x = focusPillars.includes(goal.pillar);
    const memContext = formatAiMemoryForPrompt(aiMemory);

    try {
      if (goal.inputMode === 'user_known' && goal.userStrategyText.trim()) {
        const res = await apiAmplifyGoal10X({
          pillar: goal.pillar,
          goal_title: goal.title,
          user_strategy_text: goal.userStrategyText,
          is_10x_focus: is10x,
          core_colors: result.coreLabel,
          armor_type: result.armorLabel,
          is_student_entrepreneur: profile.studentType === 'student_entrepreneur',
          ai_memory_context: memContext,
        });
        onUpdateGoal({
          ...goal,
          is10xFocus: is10x,
          plan: res.plan,
          planSource: 'core_backend',
          youtubeSources: [],
        });
      } else {
        const res = await apiResearchGoal10X({
          pillar: goal.pillar,
          goal_title: goal.title,
          target_metric: goal.targetMetric,
          is_10x_focus: is10x,
          core_colors: result.coreLabel,
          armor_type: result.armorLabel,
          is_student_entrepreneur: profile.studentType === 'student_entrepreneur',
          daily_free_hours: 3.0,
          ai_memory_context: memContext,
        });
        onUpdateGoal({
          ...goal,
          is10xFocus: is10x,
          plan: res.plan,
          planSource: 'core_backend',
          youtubeSources: res.youtube_sources || [],
        });
      }
    } catch (err: any) {
      setPlanError({
        goalId: goal.id,
        message: err?.message || 'Core backend could not run right now. Use "Run in My Own AI" below for unlimited free research.',
      });
    } finally {
      setBuildingGoalId(null);
    }
  };

  const openBridgeForGoal = (goalId: string) => {
    setBridgeGoalId((curr) => (curr === goalId ? null : goalId));
    setBridgePasteText('');
    setBridgeStatusNote('');
    setBridgeError('');
  };

  const handleLaunchUserAiForGoal = async (goal: YearlyGoal, provider: ExternalAiProvider) => {
    setBridgeError('');
    const prompt = buildGoalResearchBridgePrompt({
      goal,
      is10xFocus: focusPillars.includes(goal.pillar),
      result,
      studentType: profile.studentType,
      aiMemory,
    });
    const note = await copyAndOpenExternalAi(provider, prompt, goal.inputMode === 'research');
    setBridgeStatusNote(note);
  };

  const handleCopyGoalPrompt = async (goal: YearlyGoal) => {
    setBridgeError('');
    const prompt = buildGoalResearchBridgePrompt({
      goal,
      is10xFocus: focusPillars.includes(goal.pillar),
      result,
      studentType: profile.studentType,
      aiMemory,
    });
    const ok = await copyTextReliable(prompt);
    setBridgeStatusNote(
      ok
        ? '10X Research Prompt copied! Paste it into ChatGPT, Gemini, or Claude, then paste the JSON reply below.'
        : 'Could not auto-copy on this device.'
    );
  };

  const handlePasteBridgeJson = async () => {
    setBridgeError('');
    try {
      const txt = await readClipboardText();
      if (txt) setBridgePasteText(txt);
    } catch (err: any) {
      setBridgeError(err?.message || 'Long-press the text box and tap Paste.');
    }
  };

  const handleImportBridgePlan = (goal: YearlyGoal) => {
    setBridgeError('');
    try {
      const { plan, youtubeSources } = parseGoalPlanBridgeJson(bridgePasteText);
      onUpdateGoal({
        ...goal,
        is10xFocus: focusPillars.includes(goal.pillar),
        plan,
        planSource: 'user_ai_bridge',
        youtubeSources,
      });
      setBridgeGoalId(null);
      setBridgePasteText('');
      setBridgeStatusNote('');
      setPushedToast(`Loaded 7-day 10X plan from your AI into "${goal.title}"!`);
      setTimeout(() => setPushedToast(''), 3500);
    } catch (err: any) {
      setBridgeError(err?.message || 'Could not parse JSON plan from your AI.');
    }
  };

  const pushDailyStepToToday = (goal: YearlyGoal, stepIdx: number) => {
    const step = goal.plan?.daily_instructions?.[stepIdx];
    if (!step) return;
    const is10x = focusPillars.includes(goal.pillar);
    onPushTaskToToday({
      id: `blk_goal_${goal.id}_d${step.day}_${Date.now()}`,
      start: is10x ? '17:00' : '20:30',
      end: is10x ? '17:45' : '21:00',
      title: `[${goal.pillar.toUpperCase()}${is10x ? ' 10X' : ''}] ${step.action}`,
      category: is10x ? '10x_focus' : 'maintenance',
      locked: false,
      done: false,
      alarmRecommended: is10x,
      linkedGoalId: goal.id,
      twoMinFallback: step.two_min_fallback,
    });
    setPushedToast(`Added Day ${step.day} of "${goal.title}" to Today's Schedule.`);
    setTimeout(() => setPushedToast(''), 3000);
  };

  const pillarGoals = goals.filter((g) => g.pillar === activePillar);

  return (
    <div className="anim-enter">
      {/* 1. Active 10X Focus Pillar Selector (Pick 1-2 Pillars) */}
      <div className="surface-card accent-border">
        <span className="kicker">
          <Flame size={12} /> Yearly 4-Pillar Goal OS • 10X Focus Lock
        </span>
        <h2 style={{ marginBottom: '0.4rem' }}>Pick 1 or 2 Pillars for <em>10X Execution</em></h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '1rem' }}>
          Trying to 10X all four pillars simultaneously during exam semester causes burnout. Lock <strong>1–2 primary 10X pillars</strong> now—Core runs your other pillars on lean 20-minute maintenance blocks so your CGPA stays protected.
        </p>

        <div className="grid-2">
          {(['personal', 'financial', 'mental', 'social'] as GoalPillar[]).map((pillar) => {
            const meta = PILLAR_META[pillar];
            const isFocus = focusPillars.includes(pillar);
            const count = goals.filter((g) => g.pillar === pillar).length;
            return (
              <div
                key={pillar}
                className="inset-panel"
                style={{
                  borderColor: isFocus ? 'var(--accent-lime)' : 'var(--border-subtle)',
                  background: isFocus ? 'rgba(93, 214, 44, 0.06)' : 'var(--bg-base)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => setActivePillar(pillar)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      minHeight: 'auto',
                      color: 'var(--text-primary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      fontWeight: 700,
                      fontSize: '0.96rem',
                    }}
                  >
                    <span style={{ color: 'var(--accent-lime)' }}>{meta.icon}</span>
                    {meta.label}
                  </button>
                  <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {count} {count === 1 ? 'goal' : 'goals'}
                  </span>
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{meta.subtitle}</p>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <button
                    type="button"
                    className={isFocus ? 'btn-primary' : 'btn-ghost'}
                    onClick={() => onToggleFocusPillar(pillar)}
                    style={{ flex: 1, minHeight: 36, fontSize: '0.76rem', padding: '0.35rem 0.6rem' }}
                  >
                    {isFocus ? '10X Focus Active' : 'Set as 10X Focus'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setActivePillar(pillar)}
                    style={{
                      minHeight: 36,
                      fontSize: '0.76rem',
                      borderColor: activePillar === pillar ? 'var(--text-primary)' : undefined,
                    }}
                  >
                    Open
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Voice Note Multi-Goal Capture */}
      <div className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <span className="kicker subtle" style={{ marginBottom: '0.4rem' }}>
              <Mic size={12} /> Prefer Voice Notes?
            </span>
            <h3>Speak all your New Year goals at once</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
              Ramble naturally in English or Pidgin—Core transcribes and sorts every goal into Personal, Financial, Mental, and Social automatically.
            </p>
          </div>
          <button
            type="button"
            className={recording ? 'btn-danger' : 'btn-primary'}
            onClick={handleToggleVoice}
            disabled={voiceParsing}
          >
            {voiceParsing ? (
              <>
                <Loader2 size={16} /> Sorting Voice Goals...
              </>
            ) : recording ? (
              <>
                <Square size={15} /> Stop & Sort Goals
              </>
            ) : (
              <>
                <Mic size={16} /> Record Voice Note
              </>
            )}
          </button>
        </div>

        {voiceTranscript && (
          <div className="inset-panel" style={{ marginTop: '0.85rem' }}>
            <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.2rem' }}>
              TRANSCRIBED VOICE NOTE
            </span>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>“{voiceTranscript}”</p>
          </div>
        )}

        {voiceError && (
          <div className="error-banner">
            <span>{voiceError}</span>
          </div>
        )}
      </div>

      {/* 3. Add Goal Form for Selected Pillar */}
      <div className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3>Add Goal Under: {PILLAR_META[activePillar].label}</h3>
          <span className={`kicker ${focusPillars.includes(activePillar) ? '' : 'subtle'}`} style={{ marginBottom: 0 }}>
            {focusPillars.includes(activePillar) ? '10X Focus Pillar' : 'Maintenance Mode'}
          </span>
        </div>

        <form onSubmit={handleManualAddGoal}>
          <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
            <div>
              <label className="field-label" htmlFor="new-goal-title">
                What do you want to achieve this year?
              </label>
              <input
                id="new-goal-title"
                className="input-field"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder={PILLAR_META[activePillar].examples}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="new-goal-metric">
                Target Number / Deadline (Optional)
              </label>
              <input
                id="new-goal-metric"
                className="input-field"
                value={targetMetric}
                onChange={(e) => setTargetMetric(e.target.value)}
                placeholder="e.g., 4.6 CGPA by August / $2,000 per month"
              />
            </div>
          </div>

          <div className="inset-panel" style={{ marginBottom: '0.85rem' }}>
            <span className="field-label">How should Core build the execution engine for this goal?</span>
            <div className="grid-2" style={{ marginTop: '0.45rem' }}>
              <button
                type="button"
                className={`tile-btn ${inputMode === 'research' ? 'selected' : ''}`}
                onClick={() => setInputMode('research')}
              >
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Search size={14} /> Research It For Me (YouTube + Web)
                </strong>
                <span>Pull proven practitioner videos & frameworks, then scale them 10X.</span>
              </button>
              <button
                type="button"
                className={`tile-btn ${inputMode === 'user_known' ? 'selected' : ''}`}
                onClick={() => setInputMode('user_known')}
              >
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Zap size={14} /> I Already Know What To Do
                </strong>
                <span>Tell Core your exact strategy—Core 10Xs your output & shields your color blind spots.</span>
              </button>
            </div>

            {inputMode === 'user_known' && (
              <div style={{ marginTop: '0.75rem' }}>
                <label className="field-label" htmlFor="user-known-strategy">
                  Describe the exact method you already know works:
                </label>
                <textarea
                  id="user-known-strategy"
                  className="textarea-field"
                  rows={2}
                  value={userStrategy}
                  onChange={(e) => setUserStrategy(e.target.value)}
                  placeholder="e.g., Audit 15 UK Shopify stores daily, send casual pattern-interrupt DMs, and deliver side-by-side mobile hero fixes..."
                />
              </div>
            )}
          </div>

          <button type="submit" className="btn-primary">
            <Plus size={16} /> Add to {PILLAR_META[activePillar].label} Pillar
          </button>
        </form>
      </div>

      {pushedToast && (
        <div className="inset-panel anim-lime-flash" style={{ borderColor: 'var(--accent-lime)', marginBottom: '1rem', color: 'var(--accent-lime)', fontSize: '0.86rem' }}>
          <CheckCircle2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {pushedToast}
        </div>
      )}

      {/* 4. List of Goals in Active Pillar */}
      {pillarGoals.length === 0 ? (
        <div className="surface-card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            No yearly goals added under <strong>{PILLAR_META[activePillar].label}</strong> yet. Record a voice note or add one above.
          </p>
        </div>
      ) : (
        pillarGoals.map((goal) => {
          const isBuilding = buildingGoalId === goal.id;
          const isFocus = focusPillars.includes(goal.pillar);
          const isBridgeOpen = bridgeGoalId === goal.id;

          return (
            <div key={goal.id} className={`surface-card ${isFocus ? 'accent-border' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.6rem' }}>
                <div>
                  <span className={`kicker ${isFocus ? '' : 'subtle'}`} style={{ marginBottom: '0.35rem' }}>
                    {PILLAR_META[goal.pillar].label} • {isFocus ? '10X FOCUS' : 'MAINTENANCE'} •{' '}
                    {goal.planSource === 'user_ai_bridge'
                      ? 'BUILT BY YOUR AI'
                      : goal.inputMode === 'user_known'
                        ? 'USER STRATEGY 10X'
                        : 'DEEP RESEARCH 10X'}
                  </span>
                  <h3>{goal.title}</h3>
                  {goal.targetMetric && (
                    <span className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent-lime)' }}>
                      Target: {goal.targetMetric}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label="Delete goal"
                  onClick={() => onDeleteGoal(goal.id)}
                  style={{ minHeight: 36, padding: '0.35rem 0.6rem' }}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {/* HYBRID EXECUTION BUTTONS (Always available to generate or refresh) */}
              {!goal.plan && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.85rem' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isBuilding}
                    onClick={() => generateGoalPlanBackend(goal)}
                    style={{ flex: '1 1 220px' }}
                  >
                    {isBuilding ? (
                      <>
                        <Loader2 size={16} /> Building 10X Plan...
                      </>
                    ) : goal.inputMode === 'user_known' ? (
                      <>
                        <Zap size={16} /> Auto-Run in Core (Fast)
                      </>
                    ) : (
                      <>
                        <Youtube size={16} /> Auto-Run in Core (YouTube 10X)
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openBridgeForGoal(goal.id)}
                    style={{ flex: '1 1 220px', borderColor: isBridgeOpen ? 'var(--accent-lime)' : undefined }}
                  >
                    <Sparkles size={15} /> Run in My Own AI (Free Web Search)
                  </button>
                </div>
              )}

              {/* INLINE HYBRID BRIDGE DRAWER ("Run in ChatGPT / Gemini / Claude") */}
              {isBridgeOpen && (
                <div className="inset-panel anim-enter" style={{ marginTop: '0.9rem', borderColor: 'var(--accent-lime)' }}>
                  <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.35rem' }}>
                    YOUR AI DEEP RESEARCH BRIDGE (UNLIMITED + USES YOUR AI&apos;S MEMORY)
                  </span>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.65rem' }}>
                    1. Tap your favorite AI below (Core copies a master 10X prompt packed with your {result.coreLabel} profile). 2. Send it, copy the JSON reply, and paste it below.
                  </p>

                  <div className="grid-3" style={{ marginBottom: '0.55rem' }}>
                    {(['chatgpt', 'gemini', 'claude'] as ExternalAiProvider[]).map((prov) => (
                      <button
                        key={prov}
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleLaunchUserAiForGoal(goal, prov)}
                        style={{ fontSize: '0.8rem', padding: '0.5rem 0.6rem' }}
                      >
                        {EXTERNAL_AI_META[prov].name} <ExternalLink size={12} />
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => handleCopyGoalPrompt(goal)}
                    style={{ width: '100%', marginBottom: '0.75rem' }}
                  >
                    <Copy size={13} /> Copy 10X Research Prompt
                  </button>

                  {bridgeStatusNote && (
                    <p className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)', marginBottom: '0.6rem' }}>
                      {bridgeStatusNote}
                    </p>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span className="field-label" style={{ marginBottom: 0 }}>
                      Paste Your AI&apos;s JSON Plan Here
                    </span>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={handlePasteBridgeJson}
                      style={{ minHeight: 30, padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
                    >
                      <ClipboardPaste size={12} /> Paste
                    </button>
                  </div>

                  <textarea
                    className="textarea-field font-mono"
                    rows={4}
                    value={bridgePasteText}
                    onChange={(e) => setBridgePasteText(e.target.value)}
                    placeholder='Paste the full JSON reply from ChatGPT, Gemini, or Claude here...'
                    style={{ fontSize: '0.78rem' }}
                  />

                  {bridgeError && <div className="error-banner">{bridgeError}</div>}

                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.65rem' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!bridgePasteText.trim()}
                      onClick={() => handleImportBridgePlan(goal)}
                      style={{ flex: 1 }}
                    >
                      Load 10X Plan Into Core
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => setBridgeGoalId(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* RENDERED 10X PLAN */}
              {goal.plan && (
                <div style={{ marginTop: '0.9rem' }}>
                  <div className="inset-panel" style={{ marginBottom: '0.85rem', borderColor: 'var(--border-forest)' }}>
                    {goal.plan.textbook_trap && (
                      <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                        <strong style={{ color: '#ff8a86' }}>Textbook Trap:</strong> {goal.plan.textbook_trap}
                      </p>
                    )}
                    {goal.plan.objective_reality && (
                      <p style={{ fontSize: '0.84rem', color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                        <strong style={{ color: 'var(--accent-lime)' }}>Objective Reality:</strong> {goal.plan.objective_reality}
                      </p>
                    )}
                    {goal.plan.respected_strategy_summary && (
                      <p style={{ fontSize: '0.84rem', color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                        <strong style={{ color: 'var(--accent-lime)' }}>Your Method:</strong> {goal.plan.respected_strategy_summary}
                      </p>
                    )}
                    {(goal.plan.ten_x_target || goal.plan.ten_x_multiplier) && (
                      <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                        <strong style={{ color: 'var(--accent-lime)' }}>10X Scale:</strong>{' '}
                        {goal.plan.ten_x_target || goal.plan.ten_x_multiplier}
                      </p>
                    )}
                    <p style={{ fontSize: '0.82rem', color: 'var(--warn-amber)', marginBottom: '0.25rem' }}>
                      <strong>Your {result.coreLabel} Challenge:</strong> {goal.plan.color_challenge}
                    </p>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--accent-lime)' }}>Core Friction Shield:</strong> {goal.plan.color_shield}
                    </p>
                  </div>

                  {goal.youtubeSources && goal.youtubeSources.length > 0 && (
                    <div className="inset-panel" style={{ marginBottom: '0.85rem' }}>
                      <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.45rem' }}>
                        YOUTUBE PRACTITIONER SOURCES RESEARCHED
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {goal.youtubeSources.map((yt, idx) => (
                          <a
                            key={idx}
                            href={yt.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              color: 'var(--text-primary)',
                              fontSize: '0.83rem',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                            }}
                          >
                            <Youtube size={14} color="#5DD62C" />
                            <span>
                              {yt.title} <span style={{ color: 'var(--text-muted)' }}>({yt.channel})</span>
                            </span>
                            <ExternalLink size={12} color="rgba(248,248,248,0.5)" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    {(goal.plan.daily_instructions || []).map((step, idx) => (
                      <div key={idx} className="inset-panel">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.35rem' }}>
                          <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)' }}>
                            DAY {step.day} • {step.phase} ({step.duration_mins} min)
                          </span>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => pushDailyStepToToday(goal, idx)}
                            style={{ minHeight: 32, padding: '0.25rem 0.65rem', fontSize: '0.74rem' }}
                          >
                            + Add to Today
                          </button>
                        </div>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)', fontWeight: 500, marginBottom: '0.35rem' }}>
                          {step.action}
                        </p>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          2-min fallback: {step.two_min_fallback}
                        </p>
                        {step.script_or_checklist && (
                          <div className="script-quote" style={{ fontSize: '0.82rem' }}>
                            {step.script_or_checklist}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => generateGoalPlanBackend(goal)}
                      disabled={isBuilding}
                    >
                      <RefreshCw size={13} /> Refresh in Core
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => openBridgeForGoal(goal.id)}
                    >
                      <Sparkles size={13} /> Rebuild With My Own AI
                    </button>
                  </div>
                </div>
              )}

              {planError && planError.goalId === goal.id && (
                <div className="error-banner">
                  <span>{planError.message}</span>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn-ghost" onClick={() => generateGoalPlanBackend(goal)}>
                      <RefreshCw size={13} /> Retry Core
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => openBridgeForGoal(goal.id)}>
                      <Sparkles size={13} /> Use My Own AI Instead
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
