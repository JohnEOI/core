import { CoreAppState } from '../types/core';

const LOCAL_STATE_KEY = 'core_student_os_state_v1';
const QUIZ_SESSION_KEY = 'core_student_os_quiz_v1';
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
