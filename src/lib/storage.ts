import { AppDraftState, CoreAppState } from '../types/core';

const LOCAL_STATE_KEY = 'core_student_os_state_v1';
const QUIZ_SESSION_KEY = 'core_student_os_quiz_v1';
const DRAFTS_KEY = 'core_student_os_drafts_v2';
const REF_CODE_KEY = 'core_student_os_ref_v1';
const INBOUND_REF_KEY = 'core_student_os_inbound_ref_v1';

const memFallback: Record<string, string> = {};

export function safeGetLocal(key: string): string | null {
  try {
    const v = window.localStorage.getItem(key);
    return v !== null ? v : (memFallback[`L:${key}`] ?? null);
  } catch {
    return memFallback[`L:${key}`] ?? null;
  }
}

export function safeSetLocal(key: string, val: string): void {
  memFallback[`L:${key}`] = val;
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // Fallback already stored in memory
  }
}

export function safeGetSession(key: string): string | null {
  try {
    const v = window.sessionStorage.getItem(key);
    return v !== null ? v : (memFallback[`S:${key}`] ?? null);
  } catch {
    return memFallback[`S:${key}`] ?? null;
  }
}

export function safeSetSession(key: string, val: string): void {
  memFallback[`S:${key}`] = val;
  try {
    window.sessionStorage.setItem(key, val);
  } catch {
    // Fallback already stored in memory
  }
}

export function safeClearAll(): void {
  Object.keys(memFallback).forEach((k) => delete memFallback[k]);
  try { window.localStorage.clear(); } catch {}
  try { window.sessionStorage.clear(); } catch {}
}

export function generateRandomCode(len = 6): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return out;
}

export function getOrCreateRefCode(): string {
  let code = safeGetLocal(REF_CODE_KEY);
  if (!code) {
    code = generateRandomCode(6);
    safeSetLocal(REF_CODE_KEY, code);
  }
  return code;
}

export function captureInboundRef(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const r = params.get('ref');
    if (r && r.trim()) {
      const clean = r.trim().slice(0, 32);
      safeSetLocal(INBOUND_REF_KEY, clean);
      safeSetSession(INBOUND_REF_KEY, clean);
      return clean;
    }
  } catch {}
  return safeGetSession(INBOUND_REF_KEY) || safeGetLocal(INBOUND_REF_KEY) || '';
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultState(): CoreAppState {
  return {
    profile: {
      name: '',
      email: '',
      university: '',
      department: '',
      studentType: 'campus',
      mood: 'normal',
      refCode: getOrCreateRefCode(),
      referredBy: captureInboundRef(),
      actionToPlanScore: 0,
    },
    aiMemory: null,
    customScenarios: [],
    quizStep: 0,
    answers: new Array(8).fill(null),
    inProgressQuiz: false,
    result: null,
    focusPillars: ['personal'],
    goals: [],
    timetable: [],
    academicItems: [],
    todayDate: todayIsoDate(),
    todayBlocks: [],
    overflowBlocks: [],
    dailyHistory: [],
    preferredFocusWindow: 'evening',
    rescheduleLog: [],
    sleepTime: '23:00',
  };
}

export function loadPersistedState(): CoreAppState {
  const defaults = createDefaultState();
  let state = defaults;

  const rawLocal = safeGetLocal(LOCAL_STATE_KEY);
  if (rawLocal) {
    try {
      const parsed = JSON.parse(rawLocal);
      state = {
        ...defaults,
        ...parsed,
        profile: { ...defaults.profile, ...(parsed.profile || {}) },
        aiMemory: parsed.aiMemory ?? null,
        customScenarios: Array.isArray(parsed.customScenarios) ? parsed.customScenarios : [],
        overflowBlocks: Array.isArray(parsed.overflowBlocks) ? parsed.overflowBlocks : [],
        dailyHistory: Array.isArray(parsed.dailyHistory) ? parsed.dailyHistory : [],
        preferredFocusWindow: parsed.preferredFocusWindow || 'evening',
      };
    } catch {}
  }

  const rawQuiz = safeGetSession(QUIZ_SESSION_KEY);
  if (rawQuiz && !state.result) {
    try {
      const q = JSON.parse(rawQuiz);
      if (q && Array.isArray(q.answers) && q.answers.length === 8) {
        state.quizStep = typeof q.quizStep === 'number' ? q.quizStep : state.quizStep;
        state.answers = q.answers;
        state.inProgressQuiz = Boolean(q.inProgressQuiz);
      }
    } catch {}
  }

  return state;
}

export function persistState(state: CoreAppState): void {
  try {
    safeSetLocal(LOCAL_STATE_KEY, JSON.stringify(state));
    safeSetSession(
      QUIZ_SESSION_KEY,
      JSON.stringify({
        quizStep: state.quizStep,
        answers: state.answers,
        inProgressQuiz: state.inProgressQuiz,
      })
    );
  } catch {}
}

// =============================================================================
// ANDROID RAM-EVICTION DRAFT PERSISTENCE (Survives switching to ChatGPT/Gemini)
// =============================================================================
export function loadDrafts(): AppDraftState {
  const raw = safeGetLocal(DRAFTS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function updateDrafts(patch: Partial<AppDraftState>): void {
  const current = loadDrafts();
  safeSetLocal(DRAFTS_KEY, JSON.stringify({ ...current, ...patch }));
}

// =============================================================================
// FULL OFFLINE JSON BACKUP & RESTORE (Survives APK uninstall/reinstall)
// =============================================================================
export function exportStateBackupJson(state: CoreAppState): string {
  return JSON.stringify(
    {
      core_backup_version: 2,
      exported_at: new Date().toISOString(),
      state,
    },
    null,
    2
  );
}

export function parseStateBackupJson(rawText: string): CoreAppState {
  const parsed = JSON.parse(rawText.trim());
  const candidate = parsed?.state || parsed;
  if (!candidate || typeof candidate !== 'object' || !candidate.profile) {
    throw new Error('This file is not a valid Core backup JSON.');
  }
  const defaults = createDefaultState();
  return {
    ...defaults,
    ...candidate,
    profile: { ...defaults.profile, ...(candidate.profile || {}) },
    customScenarios: Array.isArray(candidate.customScenarios) ? candidate.customScenarios : [],
    goals: Array.isArray(candidate.goals) ? candidate.goals : [],
    timetable: Array.isArray(candidate.timetable) ? candidate.timetable : [],
    academicItems: Array.isArray(candidate.academicItems) ? candidate.academicItems : [],
    todayBlocks: Array.isArray(candidate.todayBlocks) ? candidate.todayBlocks : [],
    overflowBlocks: Array.isArray(candidate.overflowBlocks) ? candidate.overflowBlocks : [],
    dailyHistory: Array.isArray(candidate.dailyHistory) ? candidate.dailyHistory : [],
  };
}
