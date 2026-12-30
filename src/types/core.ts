export type DiscColor = 'R' | 'Y' | 'G' | 'B';

export type StudentTrackType = 'campus' | 'student_entrepreneur';
export type BandwidthMood = 'chilled' | 'normal' | 'stressed';
export type GoalPillar = 'personal' | 'financial' | 'mental' | 'social';
export type GoalInputMode = 'research' | 'user_known';
export type AppTab = 'today' | 'goals' | 'academics' | 'mirror';
export type ExternalAiProvider = 'chatgpt' | 'gemini' | 'claude';
export type FocusWindowPref = 'morning' | 'afternoon' | 'evening' | 'balanced';

export interface AiMemoryProfile {
  sourceAi: ExternalAiProvider | 'other';
  importedAt: string;
  academicLevel?: string;
  universityAndDept?: string;
  summary: string;
  coursesOrMajor: string[];
  sideHustlesOrSkills: string[];
  activeProjects?: string[];
  recurringStruggles: string[];
  activeGoals: string[];
  keyPeopleAndDynamics?: string[];
  extraNotes?: string;
  studentEntrepreneurDetected?: boolean;
}

export interface PersonalizedOptionText {
  headline: string;
  desc: string;
}

export interface PersonalizedScenarioPatch {
  id: number; // 1..8
  title: string;
  scenario: string;
  prompt: string;
  options?: PersonalizedOptionText[];
}

export interface DiscVector {
  R: number;
  Y: number;
  G: number;
  B: number;
}

export interface QuizOption {
  headline: string;
  desc: string;
  core: Partial<DiscVector>;
  armor: Partial<DiscVector>;
  friction: number;
}

export interface StudentScenario {
  id: number;
  title: string;
  scenario: string;
  prompt: string;
  isPersonalized?: boolean;
  options: QuizOption[];
}

export interface QuizAnswer {
  type: 'choice' | 'custom';
  idx?: number;
  text?: string;
  scored?: {
    core: Partial<DiscVector>;
    armor: Partial<DiscVector>;
    friction: number;
    insight?: string;
  };
}

export interface DiagnosticResult {
  coreKey: string;
  coreLabel: string;
  corePrimary: DiscColor;
  coreSecondary: DiscColor | null;
  coreIsSingle: boolean;
  armorKey: DiscColor | 'ADAPTIVE';
  armorLabel: string;
  corePct: DiscVector;
  armorPct: DiscVector;
  maskSplitPct: number;
  frictionScore: number;
  patternMatches: number;
  totalScored: number;
  fitConfirmed: boolean | null;
}

export interface DailyInstruction {
  day: number;
  phase: string;
  duration_mins: number;
  action: string;
  two_min_fallback: string;
  script_or_checklist: string;
}

export interface QuarterlyMilestone {
  id: string;
  quarter: string; // e.g. "Q1 (Months 1-3)"
  title: string;
  target_outcome: string;
  done: boolean;
}

export interface RepeatingDriver {
  id: string;
  action: string;
  days: number[]; // 0=Sun ... 6=Sat
  duration_mins: number;
  two_min_fallback: string;
  script_or_checklist?: string;
}

export interface SprintCheckpoint {
  id: string;
  week: number;
  deliverable: string;
  done: boolean;
}

export interface MonthlySprint {
  month_label: string;
  focus_theme: string;
  checkpoints: SprintCheckpoint[];
}

export interface YouTubeSource {
  title: string;
  channel: string;
  url: string;
}

export interface GoalPlanPayload {
  textbook_trap?: string;
  objective_reality?: string;
  ten_x_target?: string;
  respected_strategy_summary?: string;
  ten_x_multiplier?: string;
  color_challenge: string;
  color_shield: string;
  // v2 Year-Long 3-Tier Roadmap
  quarterly_milestones?: QuarterlyMilestone[];
  repeating_drivers?: RepeatingDriver[];
  current_month_sprint?: MonthlySprint;
  // Backwards-compatible legacy field
  daily_instructions?: DailyInstruction[];
  web_sources?: { title: string; url: string }[];
}

export interface YearlyGoal {
  id: string;
  pillar: GoalPillar;
  title: string;
  targetMetric: string;
  is10xFocus: boolean; // Per-goal 10X toggle!
  inputMode: GoalInputMode;
  userStrategyText: string;
  plan: GoalPlanPayload | null;
  planSource?: 'core_backend' | 'user_ai_bridge';
  youtubeSources: YouTubeSource[];
  status: 'active' | 'completed' | 'paused';
  currentDay: number;
  completedDriversCount?: number;
  createdAt: string;
}

export interface TimetableSlot {
  id: string;
  dayOfWeek: number; // 0=Sun ... 6=Sat
  startTime: string; // "08:00"
  endTime: string;   // "10:00"
  title: string;
  courseCode: string;
  difficulty: number;
  blockType: 'locked_lecture' | 'locked_sleep' | 'locked_other';
}

export interface PdfReadingChunk {
  id: string;
  title: string;
  page_range: string;
  duration_mins: number;
  excerpt: string;
  completed: boolean;
  mastery_score: number;
}

export interface PrepBlock {
  title: string;
  days_before_due: number;
  suggested_start: string;
  duration_mins: number;
  focus: string;
}

export interface AcademicItem {
  id: string;
  sourceType: 'course_rep_text' | 'screenshot' | 'pdf';
  courseCode: string;
  itemType: 'assignment' | 'test' | 'exam' | 'lecture_note';
  title: string;
  dueAtIso: string | null;
  deliverableSummary?: string;
  prepBlocks?: PrepBlock[];
  totalPages?: number;
  chunks?: PdfReadingChunk[];
  masteryScore: number;
  createdAt: string;
}

export interface ScheduleBlock {
  id: string;
  start: string; // "HH:MM" (can be "00:30" if past midnight before sleepTime)
  end: string;
  title: string;
  category: '10x_focus' | 'deadline' | 'reading' | 'locked_lecture' | 'maintenance';
  locked: boolean;
  done: boolean;
  durationMins?: number;
  alarmRecommended?: boolean;
  linkedGoalId?: string;
  dueAtIso?: string;
  twoMinFallback?: string;
}

export interface RescheduleEntry {
  timestamp: string;
  disruption: string;
  recoveryStrategy: string;
  rolledToTomorrow: string[];
}

export interface DailyHistoryEntry {
  date: string; // YYYY-MM-DD
  totalBlocks: number;
  completedBlocks: number;
  completionPct: number;
}

export interface UserProfileMeta {
  id?: string;
  name: string;
  email: string;
  university: string;
  department: string;
  studentType: StudentTrackType;
  mood: BandwidthMood;
  refCode: string;
  referredBy: string;
  actionToPlanScore: number;
}

export interface CoreAppState {
  profile: UserProfileMeta;
  aiMemory: AiMemoryProfile | null;
  customScenarios: PersonalizedScenarioPatch[];
  quizStep: number;
  answers: (QuizAnswer | null)[];
  inProgressQuiz: boolean;
  result: DiagnosticResult | null;
  focusPillars: GoalPillar[]; // Legacy compatibility; per-goal is10xFocus is primary
  goals: YearlyGoal[];
  timetable: TimetableSlot[];
  academicItems: AcademicItem[];
  todayDate: string;
  todayBlocks: ScheduleBlock[];
  overflowBlocks: ScheduleBlock[];
  dailyHistory: DailyHistoryEntry[];
  preferredFocusWindow: FocusWindowPref;
  rescheduleLog: RescheduleEntry[];
  sleepTime: string;
}

export interface SharedIntentPayload {
  kind: 'text' | 'image' | 'pdf' | 'error';
  mimeType?: string;
  text?: string;
  fileName?: string;
  cacheFileName?: string;
  fileSize?: number;
  base64?: string;
  error?: string;
}

export interface AppDraftState {
  activeTab?: AppTab;
  aiMemoryModalOpen?: boolean;
  aiMemoryModalTab?: 'import' | 'edit' | 'scenarios';
  aiMemoryPaste?: string;
  goalDumpText?: string;
  openGoalBridgeId?: string | null;
  goalBridgePaste?: string;
  organizeBridgeOpen?: boolean;
  organizeBridgePaste?: string;
}
