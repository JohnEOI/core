import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  GraduationCap,
  LogIn,
  Shield,
  Sparkles,
  Target,
  UserCheck,
} from 'lucide-react';
import {
  AcademicItem,
  AiMemoryProfile,
  AppTab,
  CoreAppState,
  DiagnosticResult,
  DiscColor,
  FocusWindowPref,
  PersonalizedScenarioPatch,
  QuizAnswer,
  RescheduleEntry,
  ScheduleBlock,
  SharedIntentPayload,
  TimetableSlot,
  YearlyGoal,
} from './types/core';
import { resolveActiveScenarios } from './data/studentScenarios';
import { ARMOR_PROFILES, CORE_ARCHETYPES } from './data/discProfiles';
import { computeDiagnosticResult } from './lib/scoringEngine';
import {
  loadDrafts,
  loadPersistedState,
  persistState,
  todayIsoDate,
  updateDrafts,
} from './lib/storage';
import {
  buildDailySchedule,
  calculateGoalYearlyProgressPct,
  calculateStreakDays,
  runMidnightRolloverIfNeeded,
  slotTasksIntoToday,
  sortBlocksChronologically,
  studyMinsToTime,
  timeToStudyMins,
} from './lib/scheduleEngine';
import { initShareSheetListener } from './lib/nativeBridge';
import { CloudSyncState, syncFullStateToSupabase } from './lib/supabaseClient';
import { warmupBackendSilently } from './lib/apiClient';
import { isSharedCoreMemoryPayload, parseMemoryAndScenariosBridgeJson } from './lib/aiBridge';
import { CoreLogo } from './components/CoreLogo';
import { LivingRadar } from './components/LivingRadar';
import { LandingView } from './components/LandingView';
import { DiagnosticQuiz } from './components/DiagnosticQuiz';
import { UnmaskingReveal } from './components/UnmaskingReveal';
import { DeepMirrorView } from './components/DeepMirrorView';
import { YearlyGoals10X } from './components/YearlyGoals10X';
import { AcademicOS } from './components/AcademicOS';
import { TodayCockpit } from './components/TodayCockpit';
import { AuthModal } from './components/AuthModal';
import { AiMemoryModal } from './components/AiMemoryModal';

type StageView = 'landing' | 'quiz' | 'reveal' | 'mirror_onboarding' | 'os';

export function App() {
  const initialDrafts = loadDrafts();

  const [state, setState] = useState<CoreAppState>(() => {
    const loaded = loadPersistedState();
    return runMidnightRolloverIfNeeded(loaded, todayIsoDate());
  });

  const [stage, setStage] = useState<StageView>(() => {
    const initial = loadPersistedState();
    if (
      initial.result &&
      (initial.goals.length > 0 || initial.timetable.length > 0 || initial.todayBlocks.length > 0)
    ) {
      return 'os';
    }
    if (initial.inProgressQuiz) return 'quiz';
    if (initial.result) return 'mirror_onboarding';
    return 'landing';
  });

  const [activeTab, setActiveTab] = useState<AppTab>(initialDrafts.activeTab || 'today');
  const [pulseColor, setPulseColor] = useState<DiscColor | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [aiMemoryModalOpen, setAiMemoryModalOpen] = useState(Boolean(initialDrafts.aiMemoryModalOpen));
  const [aiMemoryModalTab, setAiMemoryModalTab] = useState<'import' | 'edit' | 'scenarios' | undefined>(
    initialDrafts.aiMemoryModalTab
  );
  const [pendingShare, setPendingShare] = useState<SharedIntentPayload | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncState>('idle');

  const scenarios = useMemo(
    () => resolveActiveScenarios(state.profile.studentType, state.customScenarios),
    [state.profile.studentType, state.customScenarios]
  );

  // 1. Silently wake up Render free tier on app launch
  useEffect(() => {
    warmupBackendSilently();
  }, []);

  // 2. Persist state locally + debounced full cloud sync when logged in
  useEffect(() => {
    persistState(state);
    if (!state.profile.id || state.profile.id.startsWith('local_')) return;
    const t = window.setTimeout(() => {
      syncFullStateToSupabase(state.profile.id!, state)
        .then(setCloudSyncStatus)
        .catch(() => setCloudSyncStatus('offline_or_paused'));
    }, 1200);
    return () => window.clearTimeout(t);
  }, [state]);

  // 3. Persist active tab across Android app-switching RAM evictions
  useEffect(() => {
    updateDrafts({ activeTab });
  }, [activeTab]);

  // 4. Re-check midnight rollover whenever app returns to foreground
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        const nowDate = todayIsoDate();
        setState((prev) => runMidnightRolloverIfNeeded(prev, nowDate));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const openAiMemoryModal = (tab?: 'import' | 'edit' | 'scenarios') => {
    setAiMemoryModalTab(tab);
    setAiMemoryModalOpen(true);
  };

  // 5. Listen for Android Share Sheet (WhatsApp messages, screenshots, PDFs, OR AI Memory / Custom Scenarios JSON)
  useEffect(() => {
    let cleanup = () => {};
    initShareSheetListener((payload) => {
      if (payload.kind === 'text' && payload.text && isSharedCoreMemoryPayload(payload.text)) {
        try {
          const { memory, customScenarios } = parseMemoryAndScenariosBridgeJson(payload.text, 'other');
          setState((prev) => ({
            ...prev,
            aiMemory: memory || prev.aiMemory,
            customScenarios: customScenarios.length > 0 ? customScenarios : prev.customScenarios,
            profile: {
              ...prev.profile,
              studentType: memory?.studentEntrepreneurDetected ? 'student_entrepreneur' : prev.profile.studentType,
            },
          }));
          openAiMemoryModal(memory ? 'edit' : 'scenarios');
          return;
        } catch {
          // Fall through to AcademicOS if not valid memory JSON
        }
      }

      setPendingShare(payload);
      if (state.result) {
        setStage('os');
        setActiveTab('academics');
      }
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, [state.result]);

  // Conflict-free single-task slotting helper (returns timeRange or overflow!)
  const handleSlotSingleTaskIntoToday = (
    task: Omit<ScheduleBlock, 'start' | 'end'>
  ): { slotted: boolean; timeRange?: string } => {
    const res = slotTasksIntoToday({
      currentBlocks: state.todayBlocks,
      currentOverflow: state.overflowBlocks,
      incomingTasks: [task],
      sleepTime: state.sleepTime,
      preferredWindow: state.preferredFocusWindow,
      respectCurrentTime: false,
    });

    setState((prev) => ({
      ...prev,
      todayDate: todayIsoDate(),
      todayBlocks: res.todayBlocks,
      overflowBlocks: res.overflowBlocks,
    }));

    if (res.slottedCount > 0) {
      const added = res.todayBlocks.find((b) => b.id === task.id || b.title === task.title);
      return {
        slotted: true,
        timeRange: added ? `${added.start}–${added.end}` : undefined,
      };
    }
    return { slotted: false };
  };

  const handleQuizAnswer = (stepIdx: number, answer: QuizAnswer, colorPulse: DiscColor) => {
    setPulseColor(colorPulse);
    setTimeout(() => setPulseColor(null), 600);

    setState((prev) => {
      const nextAnswers = [...prev.answers];
      nextAnswers[stepIdx] = answer;

      if (stepIdx < 7) {
        return {
          ...prev,
          answers: nextAnswers,
          quizStep: stepIdx + 1,
          inProgressQuiz: true,
        };
      }

      const computed = computeDiagnosticResult(nextAnswers, scenarios, prev.profile.mood);
      setStage('reveal');
      return {
        ...prev,
        answers: nextAnswers,
        inProgressQuiz: false,
        result: computed,
      };
    });
  };

  const handleToggleBlockDone = (blockId: string) => {
    setState((prev) => {
      let delta = 0;
      let linkedGoalId: string | undefined;
      const nextBlocks = prev.todayBlocks.map((b) => {
        if (b.id !== blockId) return b;
        delta = b.done ? -1 : 1;
        linkedGoalId = b.linkedGoalId;
        return { ...b, done: !b.done };
      });

      const nextGoals = linkedGoalId
        ? prev.goals.map((g) =>
            g.id === linkedGoalId
              ? { ...g, completedDriversCount: Math.max(0, (g.completedDriversCount || 0) + delta) }
              : g
          )
        : prev.goals;

      return {
        ...prev,
        todayBlocks: nextBlocks,
        goals: nextGoals,
        profile: {
          ...prev.profile,
          actionToPlanScore: Math.max(0, prev.profile.actionToPlanScore + delta * 5),
        },
      };
    });
  };

  const handleEditBlockTime = (blockId: string, newStart: string, newDurationMins: number) => {
    setState((prev) => {
      const startMin = timeToStudyMins(newStart, true);
      const endStr = studyMinsToTime(startMin + Math.max(15, Math.min(180, newDurationMins)));
      const updated = prev.todayBlocks.map((b) =>
        b.id === blockId ? { ...b, start: newStart, end: endStr, durationMins: newDurationMins } : b
      );
      return {
        ...prev,
        todayBlocks: sortBlocksChronologically(updated),
      };
    });
  };

  const handleMoveOverflowToToday = (blockId: string) => {
    setState((prev) => {
      const target = prev.overflowBlocks.find((o) => o.id === blockId);
      if (!target) return prev;
      const remainingOverflow = prev.overflowBlocks.filter((o) => o.id !== blockId);
      const res = slotTasksIntoToday({
        currentBlocks: prev.todayBlocks,
        currentOverflow: remainingOverflow,
        incomingTasks: [
          {
            id: target.id,
            title: target.title,
            category: target.category,
            locked: false,
            done: false,
            durationMins: target.durationMins || 35,
            alarmRecommended: target.alarmRecommended,
            linkedGoalId: target.linkedGoalId,
            twoMinFallback: target.twoMinFallback,
          },
        ],
        sleepTime: prev.sleepTime,
        preferredWindow: prev.preferredFocusWindow,
        respectCurrentTime: false,
      });
      return {
        ...prev,
        todayBlocks: res.todayBlocks,
        overflowBlocks: res.overflowBlocks,
      };
    });
  };

  const handleSaveAiMemory = (
    memory: AiMemoryProfile,
    importedScenarios?: PersonalizedScenarioPatch[]
  ) => {
    setState((prev) => ({
      ...prev,
      aiMemory: memory,
      customScenarios:
        importedScenarios && importedScenarios.length > 0 ? importedScenarios : prev.customScenarios,
      profile: {
        ...prev.profile,
        studentType: memory.studentEntrepreneurDetected ? 'student_entrepreneur' : prev.profile.studentType,
      },
    }));
  };

  const isCockpitWide = stage === 'os';
  const active10xGoalsCount = state.goals.filter((g) => g.status === 'active' && g.is10xFocus).length;
  const avgYearlyPct =
    state.goals.length > 0
      ? Math.round(
          state.goals.reduce((acc, g) => acc + calculateGoalYearlyProgressPct(g), 0) /
            state.goals.length
        )
      : 0;
  const streakDays = calculateStreakDays(state.dailyHistory, state.todayBlocks);

  return (
    <div className={`app-shell ${isCockpitWide ? 'cockpit-wide' : ''}`}>
      {/* Top Bar */}
      <header className="top-header">
        <CoreLogo
          pulseColor={pulseColor}
          onClick={() => {
            if (state.result) setStage('os');
            else setStage('landing');
          }}
        />

        {stage === 'os' && (
          <nav className="desktop-nav-bar" aria-label="Workspace navigation">
            {(
              [
                ['today', 'Today', <CalendarClock key="t" size={15} />],
                ['goals', 'Yearly Goals', <Target key="g" size={15} />],
                ['academics', 'Academics & PDFs', <GraduationCap key="a" size={15} />],
                ['mirror', 'Deep Mirror', <Shield key="m" size={15} />],
              ] as [AppTab, string, React.ReactNode][]
            ).map(([tabKey, label, icon]) => (
              <button
                key={tabKey}
                type="button"
                className={`desktop-nav-btn ${activeTab === tabKey ? 'active' : ''}`}
                onClick={() => setActiveTab(tabKey)}
              >
                {icon} {label}
              </button>
            ))}
          </nav>
        )}

        <div className="header-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => openAiMemoryModal(state.aiMemory ? 'edit' : 'import')}
            style={{
              borderColor: state.aiMemory ? 'var(--border-forest)' : undefined,
              color: state.aiMemory ? 'var(--accent-lime)' : undefined,
            }}
          >
            <Sparkles size={14} /> {state.aiMemory ? 'AI Memory' : 'Connect AI'}
          </button>

          <button type="button" className="btn-ghost" onClick={() => setAuthModalOpen(true)}>
            {state.profile.email ? (
              <>
                <UserCheck size={14} color="#5DD62C" /> {state.profile.name || 'Backup'}
              </>
            ) : (
              <>
                <LogIn size={14} /> Sync / Backup
              </>
            )}
          </button>
        </div>
      </header>

      {/* STAGE 1: LANDING */}
      {stage === 'landing' && (
        <LandingView
          studentType={state.profile.studentType}
          mood={state.profile.mood}
          aiMemory={state.aiMemory}
          customScenarios={state.customScenarios}
          onChangeStudentType={(studentType) =>
            setState((p) => ({ ...p, profile: { ...p.profile, studentType } }))
          }
          onChangeMood={(mood) => setState((p) => ({ ...p, profile: { ...p.profile, mood } }))}
          onStartQuiz={() => {
            setState((p) => ({
              ...p,
              quizStep: 0,
              answers: new Array(8).fill(null),
              inProgressQuiz: true,
            }));
            setStage('quiz');
          }}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenAiMemory={(t) => openAiMemoryModal(t)}
        />
      )}

      {/* STAGE 2: 8-SITUATION DIAGNOSTIC QUIZ */}
      {stage === 'quiz' && (
        <DiagnosticQuiz
          scenarios={scenarios}
          step={state.quizStep}
          answers={state.answers}
          aiMemory={state.aiMemory}
          onAnswer={handleQuizAnswer}
          onBack={() =>
            setState((p) => ({ ...p, quizStep: Math.max(0, p.quizStep - 1) }))
          }
          onOpenScenarioEditor={() => openAiMemoryModal('scenarios')}
        />
      )}

      {/* STAGE 3: UNMASKING REVEAL */}
      {stage === 'reveal' && state.result && (
        <UnmaskingReveal
          result={state.result}
          onComplete={() => setStage('mirror_onboarding')}
        />
      )}

      {/* STAGE 4: POST-QUIZ DEEP MIRROR ONBOARDING */}
      {stage === 'mirror_onboarding' && state.result && (
        <DeepMirrorView
          result={state.result}
          profile={state.profile}
          aiMemory={state.aiMemory}
          isOnboardingPreview
          onConfirmFit={(fitConfirmed) =>
            setState((p) => ({
              ...p,
              result: p.result ? { ...p.result, fitConfirmed } : null,
            }))
          }
          onRecalibrateResult={(updated: DiagnosticResult) =>
            setState((p) => ({ ...p, result: updated }))
          }
          onRetakeQuiz={() => {
            setState((p) => ({
              ...p,
              quizStep: 0,
              answers: new Array(8).fill(null),
              inProgressQuiz: true,
            }));
            setStage('quiz');
          }}
          onOpenAiMemory={() => openAiMemoryModal('edit')}
          onProceedToGoals={() => {
            setStage('os');
            setActiveTab('goals');
          }}
        />
      )}

      {/* STAGE 5: FULL STUDENT EXECUTION OS */}
      {stage === 'os' && state.result && (
        <div className="cockpit-grid">
          <aside className="cockpit-left-sticky">
            <div className="surface-card accent-border">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)' }}>
                  LIVE CORE TELEMETRY
                </span>
                <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {state.result.maskSplitPct}% SPLIT
                </span>
              </div>

              <LivingRadar
                result={state.result}
                size={165}
                label={`${state.result.coreLabel} Core • ${ARMOR_PROFILES[state.result.armorKey].shortLabel}`}
              />

              <div className="inset-panel" style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                  {(CORE_ARCHETYPES[state.result.coreKey] || CORE_ARCHETYPES['G-B']).name}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Yearly Goal Progress</span>
                  <span className="font-mono" style={{ color: 'var(--accent-lime)' }}>{avgYearlyPct}%</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Active 10X Goals</span>
                  <span className="font-mono" style={{ color: 'var(--accent-lime)' }}>{active10xGoalsCount}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Execution Streak</span>
                  <span className="font-mono" style={{ color: 'var(--accent-lime)' }}>{streakDays}d</span>
                </div>
              </div>
            </div>
          </aside>

          <main>
            {activeTab === 'today' && (
              <TodayCockpit
                blocks={state.todayBlocks}
                overflowBlocks={state.overflowBlocks}
                dailyHistory={state.dailyHistory}
                timetable={state.timetable}
                academicItems={state.academicItems}
                result={state.result}
                aiMemory={state.aiMemory}
                sleepTime={state.sleepTime}
                preferredFocusWindow={state.preferredFocusWindow}
                rescheduleLog={state.rescheduleLog}
                onToggleBlockDone={handleToggleBlockDone}
                onUpdateSchedule={(updatedBlocks, logEntry) =>
                  setState((prev) => ({
                    ...prev,
                    todayDate: todayIsoDate(),
                    todayBlocks: sortBlocksChronologically(updatedBlocks),
                    rescheduleLog: logEntry ? [logEntry, ...prev.rescheduleLog] : prev.rescheduleLog,
                  }))
                }
                onEditBlockTime={handleEditBlockTime}
                onDeleteBlock={(blockId) =>
                  setState((prev) => ({
                    ...prev,
                    todayBlocks: prev.todayBlocks.filter((b) => b.id !== blockId),
                  }))
                }
                onMoveOverflowToToday={handleMoveOverflowToToday}
                onDismissOverflow={(blockId) =>
                  setState((prev) => ({
                    ...prev,
                    overflowBlocks: prev.overflowBlocks.filter((o) => o.id !== blockId),
                  }))
                }
                onRebuildFromTimetable={() =>
                  setState((prev) => {
                    const built = buildDailySchedule({
                      timetable: prev.timetable,
                      goals: prev.goals,
                      academicItems: prev.academicItems,
                      sleepTime: prev.sleepTime,
                      preferredWindow: prev.preferredFocusWindow,
                    });
                    return {
                      ...prev,
                      todayDate: todayIsoDate(),
                      todayBlocks: built.todayBlocks,
                      overflowBlocks: built.overflowBlocks,
                    };
                  })
                }
                onChangeSleepTime={(sleepTime) => setState((prev) => ({ ...prev, sleepTime }))}
                onChangePreferredWindow={(preferredFocusWindow: FocusWindowPref) =>
                  setState((prev) => ({ ...prev, preferredFocusWindow }))
                }
              />
            )}

            {activeTab === 'goals' && (
              <YearlyGoals10X
                goals={state.goals}
                todayBlocks={state.todayBlocks}
                dailyHistory={state.dailyHistory}
                result={state.result}
                profile={state.profile}
                aiMemory={state.aiMemory}
                onAddGoals={(newGoals: YearlyGoal[]) =>
                  setState((prev) => ({ ...prev, goals: [...newGoals, ...prev.goals] }))
                }
                onUpdateGoal={(updatedGoal: YearlyGoal) =>
                  setState((prev) => ({
                    ...prev,
                    goals: prev.goals.map((g) => (g.id === updatedGoal.id ? updatedGoal : g)),
                  }))
                }
                onDeleteGoal={(goalId: string) =>
                  setState((prev) => ({
                    ...prev,
                    goals: prev.goals.filter((g) => g.id !== goalId),
                  }))
                }
                onSlotTaskIntoToday={handleSlotSingleTaskIntoToday}
              />
            )}

            {activeTab === 'academics' && (
              <AcademicOS
                timetable={state.timetable}
                academicItems={state.academicItems}
                aiMemory={state.aiMemory}
                pendingShare={pendingShare}
                onClearPendingShare={() => setPendingShare(null)}
                onAddTimetableSlots={(slots: TimetableSlot[]) =>
                  setState((prev) => ({ ...prev, timetable: [...prev.timetable, ...slots] }))
                }
                onDeleteTimetableSlot={(id: string) =>
                  setState((prev) => ({
                    ...prev,
                    timetable: prev.timetable.filter((s) => s.id !== id),
                  }))
                }
                onAddAcademicItem={(
                  item: AcademicItem,
                  autoTasks?: Omit<ScheduleBlock, 'start' | 'end'>[]
                ) =>
                  setState((prev) => {
                    if (!autoTasks || autoTasks.length === 0) {
                      return { ...prev, academicItems: [item, ...prev.academicItems] };
                    }
                    const res = slotTasksIntoToday({
                      currentBlocks: prev.todayBlocks,
                      currentOverflow: prev.overflowBlocks,
                      incomingTasks: autoTasks,
                      sleepTime: prev.sleepTime,
                      preferredWindow: prev.preferredFocusWindow,
                      respectCurrentTime: false,
                    });
                    return {
                      ...prev,
                      academicItems: [item, ...prev.academicItems],
                      todayBlocks: res.todayBlocks,
                      overflowBlocks: res.overflowBlocks,
                    };
                  })
                }
                onUpdateAcademicItem={(updated: AcademicItem) =>
                  setState((prev) => ({
                    ...prev,
                    academicItems: prev.academicItems.map((i) => (i.id === updated.id ? updated : i)),
                  }))
                }
                onSlotTaskIntoToday={handleSlotSingleTaskIntoToday}
              />
            )}

            {activeTab === 'mirror' && (
              <DeepMirrorView
                result={state.result}
                profile={state.profile}
                aiMemory={state.aiMemory}
                onConfirmFit={(fitConfirmed) =>
                  setState((p) => ({
                    ...p,
                    result: p.result ? { ...p.result, fitConfirmed } : null,
                  }))
                }
                onRecalibrateResult={(updated: DiagnosticResult) =>
                  setState((p) => ({ ...p, result: updated }))
                }
                onRetakeQuiz={() => {
                  setState((p) => ({
                    ...p,
                    quizStep: 0,
                    answers: new Array(8).fill(null),
                    inProgressQuiz: true,
                  }));
                  setStage('quiz');
                }}
                onOpenAiMemory={() => openAiMemoryModal('edit')}
              />
            )}
          </main>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      {stage === 'os' && (
        <nav className="bottom-nav" aria-label="Mobile workspace navigation">
          <div className="bottom-nav-inner">
            {(
              [
                ['today', 'Today', <CalendarClock key="mt" size={18} />],
                ['goals', 'Goals', <Target key="mg" size={18} />],
                ['academics', 'Academics', <GraduationCap key="ma" size={18} />],
                ['mirror', 'Mirror', <Shield key="mm" size={18} />],
              ] as [AppTab, string, React.ReactNode][]
            ).map(([tabKey, label, icon]) => (
              <button
                key={tabKey}
                type="button"
                className={`nav-item-btn ${activeTab === tabKey ? 'active' : ''}`}
                onClick={() => setActiveTab(tabKey)}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </div>
        </nav>
      )}

      {/* Cloud Sync & Offline JSON Backup Modal */}
      <AuthModal
        open={authModalOpen}
        state={state}
        cloudSyncStatus={cloudSyncStatus}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(userId, meta) => {
          setState((prev) => {
            const next: CoreAppState = {
              ...prev,
              profile: { ...prev.profile, ...meta, id: userId },
            };
            if (!userId.startsWith('local_')) {
              syncFullStateToSupabase(userId, next)
                .then(setCloudSyncStatus)
                .catch(() => setCloudSyncStatus('offline_or_paused'));
            }
            return next;
          });
        }}
        onRestoreBackup={(restored) => {
          setState(runMidnightRolloverIfNeeded(restored, todayIsoDate()));
          if (restored.result) setStage('os');
        }}
      />

      {/* Deep AI Memory & Custom Scenarios Modal */}
      <AiMemoryModal
        open={aiMemoryModalOpen}
        initialTab={aiMemoryModalTab}
        studentType={state.profile.studentType}
        aiMemory={state.aiMemory}
        customScenarios={state.customScenarios}
        onClose={() => setAiMemoryModalOpen(false)}
        onSaveMemory={handleSaveAiMemory}
        onUpdateCustomScenarios={(customScenarios) =>
          setState((prev) => ({ ...prev, customScenarios }))
        }
        onClearMemory={() =>
          setState((prev) => ({ ...prev, aiMemory: null, customScenarios: [] }))
        }
      />
    </div>
  );
}

export default App;
