import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Edit3,
  ExternalLink,
  Flame,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Target,
  Trash2,
  Wrench,
  Youtube,
  Zap,
} from 'lucide-react';
import {
  AiMemoryProfile,
  DailyHistoryEntry,
  DiagnosticResult,
  ExternalAiProvider,
  GoalInputMode,
  GoalPillar,
  ScheduleBlock,
  UserProfileMeta,
  YearlyGoal,
} from '../types/core';
import {
  apiAmplifyGoal10X,
  apiOrganizeGoalsDump,
  apiResearchGoal10X,
  apiTranscribeVoiceOnly,
} from '../lib/apiClient';
import { triggerLightHaptic, VoiceNoteRecorder } from '../lib/nativeBridge';
import {
  buildGoalResearchBridgePrompt,
  buildOrganizeGoalsBridgePrompt,
  copyAndOpenExternalAi,
  copyTextReliable,
  EXTERNAL_AI_META,
  FIX_FORMAT_JSON_PROMPT,
  formatAiMemoryForPrompt,
  parseGoalPlanBridgeJson,
  parseOrganizedGoalsBridgeJson,
  readClipboardText,
} from '../lib/aiBridge';
import { calculateGoalYearlyProgressPct, calculateStreakDays } from '../lib/scheduleEngine';
import { loadDrafts, updateDrafts } from '../lib/storage';

interface YearlyGoals10XProps {
  goals: YearlyGoal[];
  todayBlocks: ScheduleBlock[];
  dailyHistory: DailyHistoryEntry[];
  result: DiagnosticResult;
  profile: UserProfileMeta;
  aiMemory: AiMemoryProfile | null;
  onAddGoals: (newGoals: YearlyGoal[]) => void;
  onUpdateGoal: (goal: YearlyGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onSlotTaskIntoToday: (task: Omit<ScheduleBlock, 'start' | 'end'>) => { slotted: boolean; timeRange?: string };
}

const PILLAR_LABELS: Record<GoalPillar, string> = {
  personal: 'Personal',
  financial: 'Financial',
  mental: 'Mental',
  social: 'Social',
};

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const YearlyGoals10X: React.FC<YearlyGoals10XProps> = ({
  goals,
  todayBlocks,
  dailyHistory,
  result,
  profile,
  aiMemory,
  onAddGoals,
  onUpdateGoal,
  onDeleteGoal,
  onSlotTaskIntoToday,
}) => {
  const initialDrafts = loadDrafts();

  // Unified Editable Goal Dump Box (Text + Voice Note append cleanly here!)
  const [dumpText, setDumpText] = useState(initialDrafts.goalDumpText || '');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [organizeBridgeOpen, setOrganizeBridgeOpen] = useState(Boolean(initialDrafts.organizeBridgeOpen));
  const [organizeBridgePaste, setOrganizeBridgePaste] = useState(initialDrafts.organizeBridgePaste || '');
  const [organizeStatus, setOrganizeStatus] = useState('');
  const recorderRef = useRef<VoiceNoteRecorder | null>(null);

  // Filter & Quick Add Single Goal
  const [filterPillar, setFilterPillar] = useState<'all' | GoalPillar>('all');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [qaPillar, setQaPillar] = useState<GoalPillar>('personal');
  const [qaTitle, setQaTitle] = useState('');
  const [qaMetric, setQaMetric] = useState('');
  const [qa10x, setQa10x] = useState(true);
  const [qaMode, setQaMode] = useState<GoalInputMode>('research');
  const [qaStrategy, setQaStrategy] = useState('');

  // Editing an existing goal inline
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editMetric, setEditMetric] = useState('');
  const [editPillar, setEditPillar] = useState<GoalPillar>('personal');
  const [editStrategy, setEditStrategy] = useState('');

  // Roadmap generation + User AI Bridge Drawer (persisted across Android app switch!)
  const [buildingGoalId, setBuildingGoalId] = useState<string | null>(null);
  const [planError, setPlanError] = useState<{ goalId: string; message: string } | null>(null);
  const [bridgeGoalId, setBridgeGoalId] = useState<string | null>(initialDrafts.openGoalBridgeId || null);
  const [bridgeIsRefresh, setBridgeIsRefresh] = useState(false);
  const [bridgePasteText, setBridgePasteText] = useState(initialDrafts.goalBridgePaste || '');
  const [bridgeStatusNote, setBridgeStatusNote] = useState('');
  const [bridgeError, setBridgeError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Persist drafts on every change so Android RAM eviction while in ChatGPT/Gemini never wipes work
  useEffect(() => {
    updateDrafts({
      goalDumpText: dumpText,
      organizeBridgeOpen,
      organizeBridgePaste,
      openGoalBridgeId: bridgeGoalId,
      goalBridgePaste: bridgePasteText,
    });
  }, [dumpText, organizeBridgeOpen, organizeBridgePaste, bridgeGoalId, bridgePasteText]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3800);
  };

  // 1. Voice Note -> Transcribe Only -> Append to Editable Dump Textbox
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
    setTranscribing(true);
    try {
      const blob = await recorderRef.current!.stop();
      const res = await apiTranscribeVoiceOnly(blob);
      const clean = (res.transcript || '').trim();
      if (clean) {
        setDumpText((prev) => (prev.trim() ? `${prev.trim()}\n${clean}` : clean));
        showToast('Voice note transcribed into the box below! Edit anything you want before organizing.');
      } else {
        setVoiceError('No speech detected in that voice note. Try speaking closer to the mic.');
      }
    } catch (err: any) {
      setVoiceError(err?.message || 'Voice transcription failed (server may be waking up — retry in 20s).');
    } finally {
      setTranscribing(false);
    }
  };

  // 2. Organize Unified Dump in Core Backend
  const handleOrganizeInCore = async () => {
    if (!dumpText.trim()) return;
    setOrganizing(true);
    setVoiceError('');
    try {
      const res = await apiOrganizeGoalsDump({
        raw_text: dumpText.trim(),
        is_student_entrepreneur: profile.studentType === 'student_entrepreneur',
        ai_memory_context: formatAiMemoryForPrompt(aiMemory),
      });
      if (!res.goals || res.goals.length === 0) {
        setVoiceError('Could not detect distinct goals. Add one clear goal per sentence.');
        return;
      }
      const created: YearlyGoal[] = res.goals.map((g, i) => ({
        id: `goal_${Date.now()}_${i}`,
        pillar: g.pillar || 'personal',
        title: g.title,
        targetMetric: g.target_metric || '',
        is10xFocus: Boolean(g.is_10x_focus),
        inputMode: g.input_mode || 'research',
        userStrategyText: g.user_strategy_text || '',
        plan: null,
        youtubeSources: [],
        status: 'active',
        currentDay: 1,
        completedDriversCount: 0,
        createdAt: new Date().toISOString(),
      }));
      onAddGoals(created);
      setDumpText('');
      showToast(`Organized ${created.length} yearly goals across your 4 pillars! Toggle 10X on any goal below.`);
    } catch (err: any) {
      setVoiceError(err?.message || 'Core organizer hit a snag. Tap "Organize in My Own AI" right beside it!');
    } finally {
      setOrganizing(false);
    }
  };

  // 2b. Organize Unified Dump via User's Own AI (Zero Quota!)
  const handleLaunchAiOrganize = async (provider: ExternalAiProvider) => {
    if (!dumpText.trim()) {
      setVoiceError('Type or record your yearly goals in the box first.');
      return;
    }
    setVoiceError('');
    const prompt = buildOrganizeGoalsBridgePrompt(dumpText, aiMemory);
    const note = await copyAndOpenExternalAi(provider, prompt, false);
    setOrganizeBridgeOpen(true);
    setOrganizeStatus(note);
  };

  const handleImportOrganizedJson = () => {
    setVoiceError('');
    try {
      const parsed = parseOrganizedGoalsBridgeJson(organizeBridgePaste);
      const created: YearlyGoal[] = parsed.map((g, i) => ({
        id: `goal_${Date.now()}_${i}`,
        pillar: g.pillar,
        title: g.title,
        targetMetric: g.target_metric,
        is10xFocus: g.is_10x_focus,
        inputMode: g.input_mode,
        userStrategyText: g.user_strategy_text,
        plan: null,
        youtubeSources: [],
        status: 'active',
        currentDay: 1,
        completedDriversCount: 0,
        createdAt: new Date().toISOString(),
      }));
      onAddGoals(created);
      setDumpText('');
      setOrganizeBridgePaste('');
      setOrganizeBridgeOpen(false);
      showToast(`Imported ${created.length} yearly goals from your AI!`);
    } catch (err: any) {
      setVoiceError(err?.message || 'Could not parse organized goals JSON.');
    }
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaTitle.trim()) return;
    onAddGoals([
      {
        id: `goal_${Date.now()}`,
        pillar: qaPillar,
        title: qaTitle.trim(),
        targetMetric: qaMetric.trim(),
        is10xFocus: qa10x,
        inputMode: qaMode,
        userStrategyText: qaMode === 'user_known' ? qaStrategy.trim() : '',
        plan: null,
        youtubeSources: [],
        status: 'active',
        currentDay: 1,
        completedDriversCount: 0,
        createdAt: new Date().toISOString(),
      },
    ]);
    setQaTitle('');
    setQaMetric('');
    setQaStrategy('');
    setQuickAddOpen(false);
    showToast('Goal added!');
  };

  // 3. Build Yearly Roadmap in Core Backend
  const generateGoalPlanBackend = async (goal: YearlyGoal) => {
    setBuildingGoalId(goal.id);
    setPlanError(null);
    const memContext = formatAiMemoryForPrompt(aiMemory);

    try {
      if (goal.inputMode === 'user_known' && goal.userStrategyText.trim()) {
        const res = await apiAmplifyGoal10X({
          pillar: goal.pillar,
          goal_title: goal.title,
          user_strategy_text: goal.userStrategyText,
          is_10x_focus: goal.is10xFocus,
          core_colors: result.coreLabel,
          armor_type: result.armorLabel,
          is_student_entrepreneur: profile.studentType === 'student_entrepreneur',
          ai_memory_context: memContext,
        });
        onUpdateGoal({ ...goal, plan: res.plan, planSource: 'core_backend', youtubeSources: [] });
      } else {
        const res = await apiResearchGoal10X({
          pillar: goal.pillar,
          goal_title: goal.title,
          target_metric: goal.targetMetric,
          is_10x_focus: goal.is10xFocus,
          core_colors: result.coreLabel,
          armor_type: result.armorLabel,
          is_student_entrepreneur: profile.studentType === 'student_entrepreneur',
          daily_free_hours: 3.0,
          ai_memory_context: memContext,
        });
        onUpdateGoal({
          ...goal,
          plan: res.plan,
          planSource: 'core_backend',
          youtubeSources: res.youtube_sources || [],
        });
      }
      showToast(`Built 12-month roadmap for "${goal.title}"! Repeating drivers now auto-feed Today.`);
    } catch (err: any) {
      setPlanError({
        goalId: goal.id,
        message: err?.message || 'Core server hit a limit. Tap "Build in My Own AI" right beside it!',
      });
    } finally {
      setBuildingGoalId(null);
    }
  };

  // 4. Build / Monthly Refresh in User's Own AI (Zero Limits + Web Search)
  const openBridgeForGoal = (goalId: string, isRefresh = false) => {
    setBridgeIsRefresh(isRefresh);
    setBridgeGoalId((curr) => (curr === goalId && bridgeIsRefresh === isRefresh ? null : goalId));
    setBridgeError('');
    setBridgeStatusNote('');
  };

  const handleLaunchUserAiForGoal = async (goal: YearlyGoal, provider: ExternalAiProvider) => {
    setBridgeError('');
    const prompt = buildGoalResearchBridgePrompt({
      goal,
      result,
      studentType: profile.studentType,
      aiMemory,
      isMonthlyRefresh: bridgeIsRefresh,
    });
    const note = await copyAndOpenExternalAi(provider, prompt, goal.inputMode === 'research');
    setBridgeStatusNote(note);
  };

  const handleCopyGoalPrompt = async (goal: YearlyGoal) => {
    setBridgeError('');
    const prompt = buildGoalResearchBridgePrompt({
      goal,
      result,
      studentType: profile.studentType,
      aiMemory,
      isMonthlyRefresh: bridgeIsRefresh,
    });
    const ok = await copyTextReliable(prompt);
    setBridgeStatusNote(
      ok
        ? 'Year-Long 10X Prompt copied! Paste into ChatGPT, Gemini, or Claude, then paste the JSON reply below.'
        : 'Could not auto-copy on this device.'
    );
  };

  const handleCopyFixFormatPrompt = async () => {
    await copyTextReliable(FIX_FORMAT_JSON_PROMPT);
    setBridgeStatusNote('Fix-Format prompt copied! Send it right back to your AI so it converts its reply into strict JSON.');
  };

  const handlePasteTo = async (setter: (v: string) => void) => {
    setBridgeError('');
    setVoiceError('');
    try {
      const txt = await readClipboardText();
      if (txt) setter(txt);
    } catch (err: any) {
      setBridgeError(err?.message || 'Long-press the text box and tap Paste.');
    }
  };

  const handleImportBridgePlan = (goal: YearlyGoal) => {
    setBridgeError('');
    try {
      const { plan, youtubeSources } = parseGoalPlanBridgeJson(bridgePasteText);
      // Preserve completed quarterly milestones when doing a monthly refresh
      let mergedPlan = plan;
      if (bridgeIsRefresh && goal.plan?.quarterly_milestones && plan.quarterly_milestones) {
        mergedPlan = {
          ...plan,
          quarterly_milestones: plan.quarterly_milestones.map((q, idx) => ({
            ...q,
            done: goal.plan?.quarterly_milestones?.[idx]?.done ?? q.done,
          })),
        };
      }
      onUpdateGoal({
        ...goal,
        plan: mergedPlan,
        planSource: 'user_ai_bridge',
        youtubeSources: youtubeSources.length ? youtubeSources : goal.youtubeSources,
      });
      setBridgeGoalId(null);
      setBridgePasteText('');
      setBridgeStatusNote('');
      showToast(`Loaded 12-month roadmap from your AI into "${goal.title}"!`);
    } catch (err: any) {
      setBridgeError(err?.message || 'Could not parse JSON plan from your AI.');
    }
  };

  const toggleQuarterDone = (goal: YearlyGoal, qId: string) => {
    if (!goal.plan?.quarterly_milestones) return;
    triggerLightHaptic();
    const nextQ = goal.plan.quarterly_milestones.map((q) =>
      q.id === qId ? { ...q, done: !q.done } : q
    );
    onUpdateGoal({ ...goal, plan: { ...goal.plan, quarterly_milestones: nextQ } });
  };

  const toggleCheckpointDone = (goal: YearlyGoal, cpId: string) => {
    if (!goal.plan?.current_month_sprint) return;
    triggerLightHaptic();
    const nextCps = goal.plan.current_month_sprint.checkpoints.map((c) =>
      c.id === cpId ? { ...c, done: !c.done } : c
    );
    onUpdateGoal({
      ...goal,
      plan: {
        ...goal.plan,
        current_month_sprint: { ...goal.plan.current_month_sprint, checkpoints: nextCps },
      },
    });
  };

  const startInlineEditGoal = (g: YearlyGoal) => {
    setEditingGoalId(g.id);
    setEditTitle(g.title);
    setEditMetric(g.targetMetric);
    setEditPillar(g.pillar);
    setEditStrategy(g.userStrategyText);
  };

  const saveInlineEditGoal = (g: YearlyGoal) => {
    onUpdateGoal({
      ...g,
      title: editTitle.trim() || g.title,
      targetMetric: editMetric.trim(),
      pillar: editPillar,
      userStrategyText: editStrategy.trim(),
      inputMode: editStrategy.trim() ? 'user_known' : g.inputMode,
    });
    setEditingGoalId(null);
    showToast('Goal updated.');
  };

  // Yearly Progress Tracker Metrics
  const activeGoals = goals.filter((g) => g.status === 'active');
  const tenXCount = activeGoals.filter((g) => g.is10xFocus).length;
  const avgYearlyPct =
    activeGoals.length > 0
      ? Math.round(
          activeGoals.reduce((acc, g) => acc + calculateGoalYearlyProgressPct(g), 0) /
            activeGoals.length
        )
      : 0;
  const streakDays = calculateStreakDays(dailyHistory, todayBlocks);

  const visibleGoals =
    filterPillar === 'all' ? goals : goals.filter((g) => g.pillar === filterPillar);

  return (
    <div className="anim-enter">
      {/* 1. YEARLY PROGRESS TRACKER SUMMARY */}
      <div className="surface-card accent-border">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.5rem' }}>
          <span className="kicker" style={{ marginBottom: 0 }}>
            <Target size={12} /> 12-Month Goal OS & Tracker
          </span>
          <span className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent-lime)' }}>
            {streakDays}d STREAK • {tenXCount} ACTIVE 10X
          </span>
        </div>

        <h2 style={{ marginBottom: '0.45rem' }}>
          Yearly Execution Progress: <em>{avgYearlyPct}%</em>
        </h2>
        <div className="progress-track" style={{ marginBottom: '0.6rem' }}>
          <div className="progress-fill" style={{ width: `${Math.max(4, avgYearlyPct)}%` }} />
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          {activeGoals.length} active yearly {activeGoals.length === 1 ? 'goal' : 'goals'} across Personal, Financial, Mental & Social. Toggle <strong>10X Focus</strong> individually on the 1–3 goals you want to push aggressively right now.
        </p>
      </div>

      {/* 2. UNIFIED YEARLY GOAL DUMP BOX (EDITABLE VOICE NOTE + ALL GOALS AT ONCE) */}
      <div className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.6rem' }}>
          <div>
            <span className="kicker subtle" style={{ marginBottom: '0.3rem' }}>
              <Mic size={12} /> Unified Yearly Goal Input
            </span>
            <h3>Dump All Your Goals At Once (Voice or Text)</h3>
          </div>
          <button
            type="button"
            className={recording ? 'btn-danger' : 'btn-secondary'}
            onClick={handleToggleVoice}
            disabled={transcribing}
          >
            {transcribing ? (
              <>
                <Loader2 size={15} /> Transcribing...
              </>
            ) : recording ? (
              <>
                <Square size={14} /> Stop Recording
              </>
            ) : (
              <>
                <Mic size={15} /> Voice Note
              </>
            )}
          </button>
        </div>

        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.65rem' }}>
          Speak or type everything you want to achieve this year in one go. Voice notes drop straight into the box below so you can edit mistakes or add extra details before Core separates them into Personal, Financial, Mental, and Social.
        </p>

        <textarea
          className="textarea-field"
          rows={4}
          value={dumpText}
          onChange={(e) => setDumpText(e.target.value)}
          placeholder="Example: Hit a 4.65 GPA in 400L Mechatronics, grow my Shopify CRO income to $2,000/month by auditing 15 stores daily, stop late-night scrolling before tests, and build a solid 3-person product team..."
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: '0.75rem' }}>
          <button
            type="button"
            className="btn-primary"
            disabled={organizing || !dumpText.trim()}
            onClick={handleOrganizeInCore}
            style={{ flex: '1 1 190px' }}
          >
            {organizing ? (
              <>
                <Loader2 size={15} /> Separating Into 4 Pillars...
              </>
            ) : (
              <>
                <Zap size={15} /> Organize Into 4 Pillars
              </>
            )}
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => setOrganizeBridgeOpen((v) => !v)}
            style={{ flex: '1 1 190px' }}
          >
            <Sparkles size={14} /> Organize in My Own AI (Free)
          </button>

          <button
            type="button"
            className="btn-ghost"
            onClick={() => setQuickAddOpen((v) => !v)}
          >
            <Plus size={14} /> Add 1 Manually
          </button>
        </div>

        {/* Optional: Organize Dump via User's Own AI */}
        {organizeBridgeOpen && (
          <div className="inset-panel anim-enter" style={{ marginTop: '0.85rem', borderColor: 'var(--accent-lime)' }}>
            <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.4rem' }}>
              SORT YOUR DUMP WITH YOUR OWN AI
            </span>
            <div className="grid-3" style={{ marginBottom: '0.55rem' }}>
              {(['chatgpt', 'gemini', 'claude'] as ExternalAiProvider[]).map((prov) => (
                <button
                  key={prov}
                  type="button"
                  className="btn-secondary"
                  onClick={() => handleLaunchAiOrganize(prov)}
                  style={{ fontSize: '0.8rem', padding: '0.45rem 0.6rem' }}
                >
                  {EXTERNAL_AI_META[prov].name} <ExternalLink size={12} />
                </button>
              ))}
            </div>
            {organizeStatus && (
              <p className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)', marginBottom: '0.5rem' }}>
                {organizeStatus}
              </p>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <span className="field-label" style={{ marginBottom: 0 }}>Paste JSON From Your AI</span>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => handlePasteTo(setOrganizeBridgePaste)}
                style={{ minHeight: 30, padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
              >
                <ClipboardPaste size={12} /> Paste
              </button>
            </div>
            <textarea
              className="textarea-field font-mono"
              rows={3}
              value={organizeBridgePaste}
              onChange={(e) => setOrganizeBridgePaste(e.target.value)}
              placeholder='Paste the {"goals": [...]} JSON block here...'
              style={{ fontSize: '0.76rem' }}
            />
            <button
              type="button"
              className="btn-primary"
              disabled={!organizeBridgePaste.trim()}
              onClick={handleImportOrganizedJson}
              style={{ width: '100%', marginTop: '0.55rem' }}
            >
              Load Organized Goals Into Core
            </button>
          </div>
        )}

        {/* Quick Single Manual Goal Form */}
        {quickAddOpen && (
          <form onSubmit={handleQuickAddSubmit} className="inset-panel anim-enter" style={{ marginTop: '0.85rem' }}>
            <div className="grid-2" style={{ marginBottom: '0.65rem' }}>
              <div>
                <label className="field-label" htmlFor="qa-pillar">Category</label>
                <select
                  id="qa-pillar"
                  className="select-field"
                  value={qaPillar}
                  onChange={(e) => setQaPillar(e.target.value as GoalPillar)}
                >
                  <option value="personal">Personal</option>
                  <option value="financial">Financial</option>
                  <option value="mental">Mental</option>
                  <option value="social">Social</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="qa-metric">Target / Deadline</label>
                <input
                  id="qa-metric"
                  className="input-field"
                  value={qaMetric}
                  onChange={(e) => setQaMetric(e.target.value)}
                  placeholder="e.g., 4.65 GPA / $2k/mo"
                />
              </div>
            </div>
            <div style={{ marginBottom: '0.65rem' }}>
              <label className="field-label" htmlFor="qa-title">Goal</label>
              <input
                id="qa-title"
                className="input-field"
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder="What do you want to achieve this year?"
                required
              />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', marginBottom: '0.65rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={qa10x}
                  onChange={(e) => setQa10x(e.target.checked)}
                  style={{ accentColor: '#5DD62C', width: 16, height: 16 }}
                />
                <strong>10X Focus Goal</strong>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={qaMode === 'user_known'}
                  onChange={(e) => setQaMode(e.target.checked ? 'user_known' : 'research')}
                  style={{ accentColor: '#5DD62C', width: 16, height: 16 }}
                />
                <span>I already know my exact strategy</span>
              </label>
            </div>
            {qaMode === 'user_known' && (
              <textarea
                className="textarea-field"
                rows={2}
                value={qaStrategy}
                onChange={(e) => setQaStrategy(e.target.value)}
                placeholder="Write the strategy you already know works..."
                style={{ marginBottom: '0.65rem' }}
              />
            )}
            <button type="submit" className="btn-primary">
              Add Goal
            </button>
          </form>
        )}

        {voiceError && <div className="error-banner">{voiceError}</div>}
      </div>

      {toastMsg && (
        <div className="inset-panel anim-lime-flash" style={{ borderColor: 'var(--accent-lime)', marginBottom: '1rem', color: 'var(--accent-lime)', fontSize: '0.86rem' }}>
          <CheckCircle2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {toastMsg}
        </div>
      )}

      {/* 3. PILLAR FILTER BAR */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.9rem' }}>
        {(['all', 'personal', 'financial', 'mental', 'social'] as const).map((tab) => {
          const count = tab === 'all' ? goals.length : goals.filter((g) => g.pillar === tab).length;
          return (
            <button
              key={tab}
              type="button"
              className={filterPillar === tab ? 'btn-primary' : 'btn-ghost'}
              onClick={() => setFilterPillar(tab)}
              style={{ minHeight: 36, padding: '0.3rem 0.75rem', fontSize: '0.8rem' }}
            >
              {tab === 'all' ? 'All Pillars' : PILLAR_LABELS[tab]} ({count})
            </button>
          );
        })}
      </div>

      {/* 4. YEARLY GOAL CARDS (WITH PER-GOAL 10X TOGGLE & 12-MONTH 3-TIER ROADMAP) */}
      {visibleGoals.length === 0 ? (
        <div className="surface-card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            No yearly goals here yet. Record a voice note or type all your goals in the unified box above!
          </p>
        </div>
      ) : (
        visibleGoals.map((goal) => {
          const isBuilding = buildingGoalId === goal.id;
          const isBridgeOpen = bridgeGoalId === goal.id;
          const isEditing = editingGoalId === goal.id;
          const pct = calculateGoalYearlyProgressPct(goal);

          return (
            <div key={goal.id} className={`surface-card ${goal.is10xFocus ? 'accent-border' : ''}`}>
              {/* Header Row + Per-Goal 10X Switch */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.55rem' }}>
                <div style={{ flex: '1 1 220px' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span className={`kicker ${goal.is10xFocus ? '' : 'subtle'}`} style={{ marginBottom: 0 }}>
                      {PILLAR_LABELS[goal.pillar]} • {goal.is10xFocus ? '10X FOCUS' : 'STEADY'}
                    </span>
                    <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)' }}>
                      {pct}% YEARLY
                    </span>
                  </div>

                  {!isEditing ? (
                    <>
                      <h3>{goal.title}</h3>
                      {goal.targetMetric && (
                        <span className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent-lime)' }}>
                          Target: {goal.targetMetric}
                        </span>
                      )}
                    </>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.4rem' }}>
                      <input className="input-field" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                      <div className="grid-2">
                        <input
                          className="input-field"
                          value={editMetric}
                          onChange={(e) => setEditMetric(e.target.value)}
                          placeholder="Target metric"
                        />
                        <select
                          className="select-field"
                          value={editPillar}
                          onChange={(e) => setEditPillar(e.target.value as GoalPillar)}
                        >
                          <option value="personal">Personal</option>
                          <option value="financial">Financial</option>
                          <option value="mental">Mental</option>
                          <option value="social">Social</option>
                        </select>
                      </div>
                      <textarea
                        className="textarea-field"
                        rows={2}
                        value={editStrategy}
                        onChange={(e) => setEditStrategy(e.target.value)}
                        placeholder="Optional: your own known strategy for this goal..."
                      />
                      <div style={{ display: 'flex', gap: '0.45rem' }}>
                        <button type="button" className="btn-primary" onClick={() => saveInlineEditGoal(goal)}>
                          <Save size={14} /> Save
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => setEditingGoalId(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Per-Goal 10X Toggle + Edit + Delete */}
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={goal.is10xFocus ? 'btn-primary' : 'btn-ghost'}
                    onClick={() => {
                      triggerLightHaptic();
                      onUpdateGoal({ ...goal, is10xFocus: !goal.is10xFocus });
                    }}
                    style={{ minHeight: 34, padding: '0.25rem 0.65rem', fontSize: '0.74rem' }}
                  >
                    <Flame size={13} /> {goal.is10xFocus ? '10X ON' : '10X OFF'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    aria-label="Edit goal"
                    onClick={() => startInlineEditGoal(goal)}
                    style={{ minHeight: 34, padding: '0.25rem 0.5rem' }}
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    aria-label="Delete goal"
                    onClick={() => onDeleteGoal(goal.id)}
                    style={{ minHeight: 34, padding: '0.25rem 0.5rem' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {/* Per-Goal Yearly Progress Bar */}
              <div className="progress-track" style={{ height: 5, marginBottom: '0.85rem' }}>
                <div className="progress-fill" style={{ width: `${Math.max(3, pct)}%` }} />
              </div>

              {/* Build Yearly Roadmap Controls (when no plan yet) */}
              {!goal.plan && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => openBridgeForGoal(goal.id, false)}
                    style={{ flex: '1 1 220px' }}
                  >
                    <Sparkles size={15} /> Build 12-Month Plan in My Own AI (Recommended)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isBuilding}
                    onClick={() => generateGoalPlanBackend(goal)}
                    style={{ flex: '1 1 190px' }}
                  >
                    {isBuilding ? (
                      <>
                        <Loader2 size={15} /> Building Roadmap...
                      </>
                    ) : (
                      <>
                        <Youtube size={15} /> Auto-Build in Core
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* USER'S OWN AI BRIDGE DRAWER (With Tolerant Parser + 1-Tap Fix-Format Prompt) */}
              {isBridgeOpen && (
                <div className="inset-panel anim-enter" style={{ marginTop: '0.85rem', borderColor: 'var(--accent-lime)' }}>
                  <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.35rem' }}>
                    {bridgeIsRefresh
                      ? 'MONTHLY SPRINT REFRESH VIA YOUR OWN AI'
                      : 'BUILD 12-MONTH ROADMAP VIA YOUR OWN AI (ZERO LIMITS + WEB SEARCH)'}
                  </span>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' }}>
                    1. Tap your AI below (prompt is auto-copied with your {result.coreLabel} profile & memory). 2. Send it, copy the JSON block, and paste it below. One paste powers an entire month of auto-slotted daily drivers.
                  </p>

                  <div className="grid-3" style={{ marginBottom: '0.5rem' }}>
                    {(['chatgpt', 'gemini', 'claude'] as ExternalAiProvider[]).map((prov) => (
                      <button
                        key={prov}
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleLaunchUserAiForGoal(goal, prov)}
                        style={{ fontSize: '0.8rem', padding: '0.45rem 0.6rem' }}
                      >
                        {EXTERNAL_AI_META[prov].name} <ExternalLink size={12} />
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => handleCopyGoalPrompt(goal)}
                    style={{ width: '100%', marginBottom: '0.65rem' }}
                  >
                    <Copy size={13} /> Copy 12-Month Roadmap Prompt
                  </button>

                  {bridgeStatusNote && (
                    <p className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)', marginBottom: '0.55rem' }}>
                      {bridgeStatusNote}
                    </p>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span className="field-label" style={{ marginBottom: 0 }}>
                      Paste Your AI&apos;s JSON Roadmap
                    </span>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => handlePasteTo(setBridgePasteText)}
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
                    placeholder="Paste the full JSON reply from ChatGPT, Gemini, or Claude here..."
                    style={{ fontSize: '0.76rem' }}
                  />

                  {bridgeError && (
                    <div className="error-banner">
                      <span>{bridgeError}</span>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={handleCopyFixFormatPrompt}
                        style={{ alignSelf: 'flex-start', fontSize: '0.76rem' }}
                      >
                        <Wrench size={13} /> Copy Fix-Format Prompt
                      </button>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!bridgePasteText.trim()}
                      onClick={() => handleImportBridgePlan(goal)}
                      style={{ flex: 1 }}
                    >
                      Load 12-Month Plan Into Core
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => setBridgeGoalId(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* RENDERED 12-MONTH 3-TIER ROADMAP */}
              {goal.plan && (
                <div style={{ marginTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  {/* Strategy & Color Shield Summary */}
                  <div className="inset-panel" style={{ borderColor: 'var(--border-forest)' }}>
                    {goal.plan.objective_reality && (
                      <p style={{ fontSize: '0.83rem', color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                        <strong style={{ color: 'var(--accent-lime)' }}>Reality:</strong> {goal.plan.objective_reality}
                      </p>
                    )}
                    {(goal.plan.ten_x_target || goal.plan.ten_x_multiplier) && (
                      <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                        <strong style={{ color: 'var(--accent-lime)' }}>12-Month Scale:</strong>{' '}
                        {goal.plan.ten_x_target || goal.plan.ten_x_multiplier}
                      </p>
                    )}
                    <p style={{ fontSize: '0.8rem', color: 'var(--warn-amber)', marginBottom: '0.2rem' }}>
                      <strong>{result.coreLabel} Trap:</strong> {goal.plan.color_challenge}
                    </p>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--accent-lime)' }}>Shield:</strong> {goal.plan.color_shield}
                    </p>
                  </div>

                  {/* Tier 1: 4 Quarterly Milestones (Q1-Q4) */}
                  {goal.plan.quarterly_milestones && goal.plan.quarterly_milestones.length > 0 && (
                    <div className="inset-panel">
                      <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.5rem' }}>
                        TIER 1 — YEARLY QUARTERLY MILESTONES (Q1–Q4)
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {goal.plan.quarterly_milestones.map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            className={`tile-btn ${q.done ? 'selected' : ''}`}
                            onClick={() => toggleQuarterDone(goal, q.id)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: '0.65rem', padding: '0.65rem 0.8rem' }}
                          >
                            <span
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: 6,
                                border: `1px solid ${q.done ? 'var(--accent-lime)' : 'var(--border-subtle)'}`,
                                background: q.done ? 'var(--accent-lime)' : 'var(--bg-base)',
                                color: '#0F0F0F',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {q.done && <Check size={14} />}
                            </span>
                            <div>
                              <strong style={{ fontSize: '0.84rem', textDecoration: q.done ? 'line-through' : 'none' }}>
                                {q.quarter}: {q.title}
                              </strong>
                              {q.target_outcome && <span>{q.target_outcome}</span>}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tier 2: Repeating Daily/Weekly Drivers (Auto-Feed Today Conflict-Free!) */}
                  {goal.plan.repeating_drivers && goal.plan.repeating_drivers.length > 0 && (
                    <div className="inset-panel">
                      <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.5rem' }}>
                        TIER 2 — REPEATING DAILY DRIVERS (AUTO-SLOTS INTO TODAY)
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {goal.plan.repeating_drivers.map((drv) => (
                          <div key={drv.id} style={{ paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-subtle)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.25rem' }}>
                              <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                {(drv.days || [1, 2, 3, 4, 5]).map((d) => DAY_SHORT[d]).join(', ')} • {drv.duration_mins} min
                              </span>
                              <button
                                type="button"
                                className="btn-ghost"
                                onClick={() => {
                                  const res = onSlotTaskIntoToday({
                                    id: `blk_drv_${goal.id}_${drv.id}_${Date.now()}`,
                                    title: `[${goal.pillar.toUpperCase()}${goal.is10xFocus ? ' 10X' : ''}] ${drv.action}`,
                                    category: goal.is10xFocus ? '10x_focus' : 'maintenance',
                                    locked: false,
                                    done: false,
                                    durationMins: drv.duration_mins,
                                    alarmRecommended: goal.is10xFocus,
                                    linkedGoalId: goal.id,
                                    twoMinFallback: drv.two_min_fallback,
                                  });
                                  showToast(
                                    res.slotted
                                      ? `Auto-slotted into open gap (${res.timeRange}) on Today!`
                                      : 'Today is full — placed cleanly in your "Fits Tomorrow" overflow tray.'
                                  );
                                }}
                                style={{ minHeight: 30, padding: '0.2rem 0.6rem', fontSize: '0.72rem' }}
                              >
                                + Slot Into Today
                              </button>
                            </div>
                            <p style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>{drv.action}</p>
                            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>2-min fallback: {drv.two_min_fallback}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tier 3: Active 30-Day Sprint Weekly Checkpoints */}
                  {goal.plan.current_month_sprint && (
                    <div className="inset-panel">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.45rem' }}>
                        <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)' }}>
                          TIER 3 — {goal.plan.current_month_sprint.month_label.toUpperCase()}
                        </span>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => openBridgeForGoal(goal.id, true)}
                          style={{ minHeight: 30, padding: '0.2rem 0.6rem', fontSize: '0.72rem' }}
                        >
                          <RefreshCw size={11} /> Next Month Refresh
                        </button>
                      </div>
                      <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: '0.55rem' }}>
                        Focus: <strong>{goal.plan.current_month_sprint.focus_theme}</strong>
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {goal.plan.current_month_sprint.checkpoints.map((cp) => (
                          <button
                            key={cp.id}
                            type="button"
                            className={`tile-btn ${cp.done ? 'selected' : ''}`}
                            onClick={() => toggleCheckpointDone(goal, cp.id)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: '0.6rem', padding: '0.55rem 0.75rem' }}
                          >
                            <span
                              style={{
                                width: 20,
                                height: 20,
                                borderRadius: 5,
                                border: `1px solid ${cp.done ? 'var(--accent-lime)' : 'var(--border-subtle)'}`,
                                background: cp.done ? 'var(--accent-lime)' : 'var(--bg-base)',
                                color: '#0F0F0F',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {cp.done && <Check size={12} />}
                            </span>
                            <span style={{ color: 'var(--text-primary)', fontSize: '0.83rem', textDecoration: cp.done ? 'line-through' : 'none' }}>
                              Week {cp.week}: {cp.deliverable}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* YouTube Sources if present */}
                  {goal.youtubeSources && goal.youtubeSources.length > 0 && (
                    <div className="inset-panel">
                      <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.35rem' }}>
                        YOUTUBE PRACTITIONER SOURCES
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {goal.youtubeSources.map((yt, idx) => (
                          <a
                            key={idx}
                            href={yt.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: 'var(--text-primary)', fontSize: '0.8rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                          >
                            <Youtube size={13} color="#5DD62C" />
                            <span>{yt.title}</span>
                            <ExternalLink size={11} color="rgba(248,248,248,0.5)" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn-ghost" onClick={() => openBridgeForGoal(goal.id, false)}>
                      <Sparkles size={13} /> Rebuild With My AI
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={isBuilding}
                      onClick={() => generateGoalPlanBackend(goal)}
                    >
                      <RefreshCw size={13} /> Refresh in Core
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
                    <button type="button" className="btn-secondary" onClick={() => openBridgeForGoal(goal.id, false)}>
                      <Sparkles size={13} /> Build in My Own AI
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
