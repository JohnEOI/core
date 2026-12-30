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
  DiscColor,
  GoalPillar,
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
  loadPersistedState,
  persistState,
  todayIsoDate,
} from './lib/storage';
import { initShareSheetListener } from './lib/nativeBridge';
import { syncProfileToSupabase, syncTodayScheduleToSupabase } from './lib/supabaseClient';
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
  const [state, setState] = useState<CoreAppState>(() => loadPersistedState());
  const [stage, setStage] = useState<StageView>(() => {
    const initial = loadPersistedState();
    if (initial.result && (initial.goals.length > 0 || initial.timetable.length > 0 || initial.todayBlocks.length > 0)) {
      return 'os';
    }
    if (initial.inProgressQuiz) return 'quiz';
    if (initial.result) return 'mirror_onboarding';
    return 'landing';
  });

  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [pulseColor, setPulseColor] = useState<DiscColor | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [aiMemoryModalOpen, setAiMemoryModalOpen] = useState(false);
  const [aiMemoryModalTab, setAiMemoryModalTab] = useState<'import' | 'edit' | 'scenarios' | undefined>(undefined);
  const [pendingShare, setPendingShare] = useState<SharedIntentPayload | null>(null);

  const scenarios = useMemo(
    () => resolveActiveScenarios(state.profile.studentType, state.customScenarios),
    [state.profile.studentType, state.customScenarios]
  );

  useEffect(() => {
    persistState(state);
  }, [state]);

  const openAiMemoryModal = (tab?: 'import' | 'edit' | 'scenarios') => {
    setAiMemoryModalTab(tab);
    setAiMemoryModalOpen(true);
  };

  // Listen for Android Share Sheet (WhatsApp messages, screenshots, PDFs, OR AI Memory / Custom Scenarios JSON)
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
          // Fall through to AcademicOS if not valid JSON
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

  const buildTodayFromTimetableAndGoals = (curr: CoreAppState): ScheduleBlock[] => {
    const todayDow = new Date().getDay();
    const lockedLectures: ScheduleBlock[] = curr.timetable
      .filter((t) => t.dayOfWeek === todayDow)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((t) => ({
        id: `blk_tt_${t.id}`,
        start: t.startTime,
        end: t.endTime,
        title: `[${t.courseCode}] ${t.title}`,
        category: 'locked_lecture',
        locked: true,
        done: false,
        alarmRecommended: true,
      }));

    const focusGoalBlocks: ScheduleBlock[] = curr.goals
      .filter((g) => g.status === 'active' && g.plan?.daily_instructions?.length)
      .slice(0, 3)
      .map((g, i) => {
        const is10x = curr.focusPillars.includes(g.pillar);
        const step = g.plan!.daily_instructions[Math.min(g.currentDay - 1, g.plan!.daily_instructions.length - 1)];
        const startHour = 17 + i;
        return {
          id: `blk_g_${g.id}_d${step.day}`,
          start: `${String(startHour).padStart(2, '0')}:00`,
          end: `${String(startHour).padStart(2, '0')}:${String(Math.min(55, step.duration_mins || 40)).padStart(2, '0')}`,
          title: `[${g.pillar.toUpperCase()}${is10x ? ' 10X' : ''}] ${step.action}`,
          category: is10x ? '10x_focus' : 'maintenance',
          locked: false,
          done: false,
          alarmRecommended: is10x,
          linkedGoalId: g.id,
          twoMinFallback: step.two_min_fallback,
        };
      });

    return [...lockedLectures, ...focusGoalBlocks].sort((a, b) => a.start.localeCompare(b.start));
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

  const handleToggleFocusPillar = (pillar: GoalPillar) => {
    setState((prev) => {
      const exists = prev.focusPillars.includes(pillar);
      let next: GoalPillar[];
      if (exists) {
        next = prev.focusPillars.length > 1 ? prev.focusPillars.filter((p) => p !== pillar) : prev.focusPillars;
      } else {
        next = prev.focusPillars.length >= 2 ? [prev.focusPillars[1], pillar] : [...prev.focusPillars, pillar];
      }
      return { ...prev, focusPillars: next };
    });
  };

  const handleToggleBlockDone = (blockId: string) => {
    setState((prev) => {
      let delta = 0;
      const nextBlocks = prev.todayBlocks.map((b) => {
        if (b.id !== blockId) return b;
        delta = b.done ? -1 : 1;
        return { ...b, done: !b.done };
      });
      const updated: CoreAppState = {
        ...prev,
        todayBlocks: nextBlocks,
        profile: {
          ...prev.profile,
          actionToPlanScore: Math.max(0, prev.profile.actionToPlanScore + delta * 5),
        },
      };
      if (updated.profile.id && !updated.profile.id.startsWith('local_')) {
        syncTodayScheduleToSupabase(updated.profile.id, updated).catch(() => {});
      }
      return updated;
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
                ['goals', '4 Pillars (10X)', <Target key="g" size={15} />],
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
                <UserCheck size={14} color="#5DD62C" /> {state.profile.name || 'Synced'}
              </>
            ) : (
              <>
                <LogIn size={14} /> Sync / Log In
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

              <div className="inset-panel" style={{ marginTop: '1rem' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: '0.2rem' }}>
                  {(CORE_ARCHETYPES[state.result.coreKey] || CORE_ARCHETYPES['G-B']).name}
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.6rem' }}>
                  10X Focus Pillars:{' '}
                  <strong style={{ color: 'var(--accent-lime)' }}>
                    {state.focusPillars.map((p) => p.toUpperCase()).join(' + ')}
                  </strong>
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Action-to-Planning Ratio</span>
                  <span className="font-mono" style={{ color: 'var(--accent-lime)' }}>
                    +{state.profile.actionToPlanScore} pts
                  </span>
                </div>
              </div>
            </div>
          </aside>

          <main>
            {activeTab === 'today' && (
              <TodayCockpit
                blocks={state.todayBlocks}
                timetable={state.timetable}
                academicItems={state.academicItems}
                result={state.result}
                aiMemory={state.aiMemory}
                sleepTime={state.sleepTime}
                rescheduleLog={state.rescheduleLog}
                onToggleBlockDone={handleToggleBlockDone}
                onUpdateSchedule={(updatedBlocks, logEntry) =>
                  setState((prev) => ({
                    ...prev,
                    todayDate: todayIsoDate(),
                    todayBlocks: updatedBlocks,
                    rescheduleLog: logEntry ? [logEntry, ...prev.rescheduleLog] : prev.rescheduleLog,
                  }))
                }
                onRebuildFromTimetable={() =>
                  setState((prev) => ({
                    ...prev,
                    todayDate: todayIsoDate(),
                    todayBlocks: buildTodayFromTimetableAndGoals(prev),
                  }))
                }
                onChangeSleepTime={(sleepTime) => setState((prev) => ({ ...prev, sleepTime }))}
              />
            )}

            {activeTab === 'goals' && (
              <YearlyGoals10X
                goals={state.goals}
                focusPillars={state.focusPillars}
                result={state.result}
                profile={state.profile}
                aiMemory={state.aiMemory}
                onToggleFocusPillar={handleToggleFocusPillar}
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
                onPushTaskToToday={(block: ScheduleBlock) =>
                  setState((prev) => ({
                    ...prev,
                    todayBlocks: [...prev.todayBlocks, block].sort((a, b) => a.start.localeCompare(b.start)),
                  }))
                }
              />
            )}

            {activeTab === 'academics' && (
              <AcademicOS
                timetable={state.timetable}
                academicItems={state.academicItems}
                pendingShare={pendingShare}
                onClearPendingShare={() => setPendingShare(null)}
                onAddTimetableSlot={(slot: TimetableSlot) =>
                  setState((prev) => ({ ...prev, timetable: [...prev.timetable, slot] }))
                }
                onDeleteTimetableSlot={(id: string) =>
                  setState((prev) => ({
                    ...prev,
                    timetable: prev.timetable.filter((s) => s.id !== id),
                  }))
                }
                onAddAcademicItem={(item: AcademicItem, autoBlocks?: ScheduleBlock[]) =>
                  setState((prev) => ({
                    ...prev,
                    academicItems: [item, ...prev.academicItems],
                    todayBlocks:
                      autoBlocks && autoBlocks.length > 0
                        ? [...prev.todayBlocks, ...autoBlocks].sort((a, b) => a.start.localeCompare(b.start))
                        : prev.todayBlocks,
                  }))
                }
                onUpdateAcademicItem={(updated: AcademicItem) =>
                  setState((prev) => ({
                    ...prev,
                    academicItems: prev.academicItems.map((i) => (i.id === updated.id ? updated : i)),
                  }))
                }
                onPushBlockToToday={(block: ScheduleBlock) =>
                  setState((prev) => ({
                    ...prev,
                    todayBlocks: [...prev.todayBlocks, block].sort((a, b) => a.start.localeCompare(b.start)),
                  }))
                }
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
                ['goals', '10X Goals', <Target key="mg" size={18} />],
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

      {/* Cross-Device Auth Modal */}
      <AuthModal
        open={authModalOpen}
        profile={state.profile}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(userId, meta) => {
          setState((prev) => {
            const next: CoreAppState = {
              ...prev,
              profile: { ...prev.profile, ...meta, id: userId },
            };
            if (!userId.startsWith('local_') && next.result) {
              syncProfileToSupabase(userId, next).catch(() => {});
            }
            return next;
          });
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
