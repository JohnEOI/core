import {
  GoalPillar,
  GoalPlanPayload,
  PersonalizedScenarioPatch,
  ScheduleBlock,
  TimetableSlot,
  YouTubeSource,
} from '../types/core';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').trim().replace(/\/$/, '');

export function getApiBaseUrl(): string {
  return API_BASE;
}

async function parseJsonOrThrow(resp: Response) {
  let body: any = null;
  try {
    body = await resp.json();
  } catch {
    body = null;
  }
  if (!resp.ok) {
    const detail = body?.detail || body?.message || `Server responded with HTTP ${resp.status}`;
    throw new Error(detail);
  }
  return body;
}

export async function apiCheckHealth(): Promise<{
  status: string;
  gemini_configured: boolean;
  youtube_configured: boolean;
  search_grounding_enabled?: boolean;
}> {
  const resp = await fetch(`${API_BASE}/api/health`);
  return parseJsonOrThrow(resp);
}

export async function apiPersonalizeScenarios(params: {
  ai_memory_context: string;
  student_type: string;
  academic_level?: string;
  university_and_dept?: string;
}): Promise<{ custom_scenarios: PersonalizedScenarioPatch[] }> {
  const resp = await fetch(`${API_BASE}/api/diagnostic/personalize-scenarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}

export async function apiScoreWriteIn(params: {
  scenario_index: number;
  scenario_text: string;
  user_response: string;
  ai_memory_context?: string;
}) {
  const resp = await fetch(`${API_BASE}/api/diagnostic/score-writein`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}

export async function apiCommunicatorReply(params: {
  target_type: 'lecturer' | 'debtor' | 'peer' | 'client';
  situation: string;
  core_colors: string;
  armor_type: string;
  is_student_entrepreneur: boolean;
  ai_memory_context?: string;
}): Promise<{ tactical_read: string; exact_script: string; do_not_do: string }> {
  const resp = await fetch(`${API_BASE}/api/communicator/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}

export async function apiParseVoiceGoals(audioBlob: Blob, isStudentEntrepreneur: boolean): Promise<{
  transcript: string;
  goals: {
    pillar: GoalPillar;
    title: string;
    target_metric: string;
    input_mode: 'research' | 'user_known';
    user_strategy_text: string;
  }[];
}> {
  const form = new FormData();
  form.append('audio', audioBlob, 'voice-note.webm');
  form.append('is_student_entrepreneur', String(isStudentEntrepreneur));
  const resp = await fetch(`${API_BASE}/api/voice/parse-goals`, {
    method: 'POST',
    body: form,
  });
  return parseJsonOrThrow(resp);
}

export async function apiResearchGoal10X(params: {
  pillar: GoalPillar;
  goal_title: string;
  target_metric: string;
  is_10x_focus: boolean;
  core_colors: string;
  armor_type: string;
  is_student_entrepreneur: boolean;
  daily_free_hours: number;
  ai_memory_context?: string;
}): Promise<{ plan: GoalPlanPayload; youtube_sources: YouTubeSource[]; cached: boolean }> {
  const resp = await fetch(`${API_BASE}/api/goals/research-10x`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}

export async function apiAmplifyGoal10X(params: {
  pillar: GoalPillar;
  goal_title: string;
  user_strategy_text: string;
  is_10x_focus: boolean;
  core_colors: string;
  armor_type: string;
  is_student_entrepreneur: boolean;
  ai_memory_context?: string;
}): Promise<{ plan: GoalPlanPayload; youtube_sources: YouTubeSource[] }> {
  const resp = await fetch(`${API_BASE}/api/goals/amplify-10x`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}

export async function apiIngestCourseRep(params: {
  text: string;
  image_base64?: string;
  image_mime_type?: string;
  timetable: TimetableSlot[];
}) {
  const resp = await fetch(`${API_BASE}/api/ingest/course-rep`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      current_date_iso: new Date().toISOString(),
    }),
  });
  return parseJsonOrThrow(resp);
}

export async function apiIngestLecturePdf(file: File, courseCode: string, examDate: string) {
  const form = new FormData();
  form.append('pdf_file', file);
  form.append('course_code', courseCode);
  form.append('exam_date', examDate);
  const resp = await fetch(`${API_BASE}/api/ingest/pdf`, {
    method: 'POST',
    body: form,
  });
  return parseJsonOrThrow(resp);
}

export async function apiGenerateStudyQuiz(params: {
  course_code: string;
  chunk_title: string;
  chunk_text: string;
}) {
  const resp = await fetch(`${API_BASE}/api/study/generate-quiz`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}

export async function apiGradeStudyQuiz(params: {
  course_code: string;
  chunk_title: string;
  chunk_text: string;
  questions: any[];
  user_answers: any[];
}) {
  const resp = await fetch(`${API_BASE}/api/study/grade-answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(resp);
}

export async function apiRescheduleDay(params: {
  disruptionText: string;
  audioBlob?: Blob | null;
  currentTimeHhmm: string;
  sleepTimeHhmm: string;
  coreColors: string;
  armorType: string;
  aiMemoryContext?: string;
  currentBlocks: ScheduleBlock[];
  upcomingDeadlines: any[];
}): Promise<{
  understood_disruption: string;
  recovery_strategy: string;
  updated_blocks: ScheduleBlock[];
  rolled_to_tomorrow: string[];
}> {
  const form = new FormData();
  form.append('disruption_text', params.disruptionText);
  form.append('current_time_hhmm', params.currentTimeHhmm);
  form.append('sleep_time_hhmm', params.sleepTimeHhmm);
  form.append('core_colors', params.coreColors);
  form.append('armor_type', params.armorType);
  form.append('ai_memory_context', params.aiMemoryContext || '');
  form.append('current_blocks_json', JSON.stringify(params.currentBlocks));
  form.append('upcoming_deadlines_json', JSON.stringify(params.upcomingDeadlines));
  if (params.audioBlob) {
    form.append('audio', params.audioBlob, 'disruption.webm');
  }
  const resp = await fetch(`${API_BASE}/api/schedule/reschedule`, {
    method: 'POST',
    body: form,
  });
  return parseJsonOrThrow(resp);
}
