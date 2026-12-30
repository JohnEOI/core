import {
  AiMemoryProfile,
  DailyInstruction,
  DiagnosticResult,
  ExternalAiProvider,
  GoalPlanPayload,
  StudentTrackType,
  YearlyGoal,
  YouTubeSource,
} from '../types/core';

export const EXTERNAL_AI_META: Record<
  ExternalAiProvider,
  { name: string; launchHint: string; baseUrl: string }
> = {
  chatgpt: {
    name: 'ChatGPT',
    launchHint: 'Opens ChatGPT with Web Search ready (prompt also copied to clipboard).',
    baseUrl: 'https://chatgpt.com/',
  },
  gemini: {
    name: 'Gemini',
    launchHint: 'Prompt copied to clipboard — just paste and send in Gemini.',
    baseUrl: 'https://gemini.google.com/app',
  },
  claude: {
    name: 'Claude',
    launchHint: 'Prompt copied to clipboard — just paste and send in Claude.',
    baseUrl: 'https://claude.ai/new',
  },
};

export async function copyTextReliable(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for Android WebView
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function readClipboardText(): Promise<string> {
  if (navigator.clipboard && navigator.clipboard.readText) {
    return await navigator.clipboard.readText();
  }
  throw new Error('Clipboard paste button is blocked on this WebView — long-press inside the text box and tap Paste.');
}

export async function copyAndOpenExternalAi(
  provider: ExternalAiProvider,
  prompt: string,
  enableWebSearchHint = false
): Promise<string> {
  await copyTextReliable(prompt);

  let targetUrl = EXTERNAL_AI_META[provider].baseUrl;
  if (provider === 'chatgpt') {
    const encoded = encodeURIComponent(prompt);
    if (encoded.length <= 1500) {
      targetUrl = `https://chatgpt.com/?q=${encoded}${enableWebSearchHint ? '&hints=search' : ''}`;
    }
  }

  try {
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  } catch {
    window.location.href = targetUrl;
  }

  return EXTERNAL_AI_META[provider].launchHint;
}

function extractFirstJsonObject(raw: string): any {
  const cleaned = raw.trim();
  if (!cleaned) {
    throw new Error('Paste box is empty. Copy the JSON block from your AI first.');
  }

  // Try direct parse first
  try {
    return JSON.parse(cleaned);
  } catch {}

  // Strip ```json ... ``` fenced block if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {}
  }

  // Extract outermost {...}
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    } catch {}
  }

  throw new Error(
    'Could not find a valid JSON block in what you pasted. Make sure you copied the full {...} JSON output from your AI.'
  );
}

function toStringArray(val: unknown, maxItems = 6): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

// =============================================================================
// 1. AI MEMORY IMPORT BRIDGE
// =============================================================================
export function buildMemoryExtractionPrompt(studentType: StudentTrackType): string {
  return [
    'Using everything you know about me from our past chats and saved memory (do NOT invent facts — leave arrays empty if unknown), generate a compact JSON profile for my student productivity app (Core).',
    `Current self-selected mode: ${studentType === 'student_entrepreneur' ? 'Student-Entrepreneur' : 'Campus Student'}.`,
    'Return ONLY a single valid JSON code block with these exact keys and NO extra commentary:',
    '```json',
    '{',
    '  "core_memory_import": true,',
    '  "summary": "2-sentence direct summary of who I am, what I study, and what I am building",',
    '  "courses_or_major": ["e.g. Mechatronics Engineering", "key tough courses"],',
    '  "side_hustles_or_skills": ["e.g. Shopify CRO", "Python", "video editing"],',
    '  "recurring_struggles": ["e.g. over-preparing before shipping", "balancing clients with tests"],',
    '  "active_goals": ["up to 4 main goals I have mentioned recently"],',
    '  "student_entrepreneur_detected": true',
    '}',
    '```',
  ].join('\n');
}

export function isSharedCoreMemoryPayload(text: string): boolean {
  return text.includes('"core_memory_import"') && text.includes('{');
}

export function parseMemoryBridgeJson(
  rawText: string,
  sourceAi: ExternalAiProvider | 'other'
): AiMemoryProfile {
  const parsed = extractFirstJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON must be an object containing summary and lists.');
  }

  const summary = String(parsed.summary || '').trim();
  const coursesOrMajor = toStringArray(parsed.courses_or_major || parsed.coursesOrMajor);
  const sideHustlesOrSkills = toStringArray(parsed.side_hustles_or_skills || parsed.sideHustlesOrSkills);
  const recurringStruggles = toStringArray(parsed.recurring_struggles || parsed.recurringStruggles);
  const activeGoals = toStringArray(parsed.active_goals || parsed.activeGoals);

  if (!summary && coursesOrMajor.length === 0 && sideHustlesOrSkills.length === 0 && activeGoals.length === 0) {
    throw new Error('The JSON was valid, but it contained no profile fields. Check that you used the Core memory prompt.');
  }

  return {
    sourceAi,
    importedAt: new Date().toISOString(),
    summary: summary || 'Personal context imported from your AI.',
    coursesOrMajor,
    sideHustlesOrSkills,
    recurringStruggles,
    activeGoals,
    studentEntrepreneurDetected:
      typeof parsed.student_entrepreneur_detected === 'boolean'
        ? parsed.student_entrepreneur_detected
        : sideHustlesOrSkills.length > 0,
  };
}

export function formatAiMemoryForPrompt(memory: AiMemoryProfile | null): string {
  if (!memory) return '';
  const parts: string[] = [];
  if (memory.summary) parts.push(`Summary: ${memory.summary}`);
  if (memory.coursesOrMajor.length) parts.push(`Courses/Major: ${memory.coursesOrMajor.join(', ')}`);
  if (memory.sideHustlesOrSkills.length) parts.push(`Hustles/Skills: ${memory.sideHustlesOrSkills.join(', ')}`);
  if (memory.recurringStruggles.length) parts.push(`Known Struggles: ${memory.recurringStruggles.join(', ')}`);
  if (memory.activeGoals.length) parts.push(`Active Goals: ${memory.activeGoals.join(', ')}`);
  return parts.join(' | ').slice(0, 900);
}

export function buildScenarioPersonalizationTip(
  memory: AiMemoryProfile | null,
  scenarioIndex: number
): string | null {
  if (!memory) return null;
  const course = memory.coursesOrMajor[0];
  const hustle = memory.sideHustlesOrSkills[0];
  const struggle = memory.recurringStruggles[0];

  if (scenarioIndex === 0 && hustle) {
    return `Picture this hitting right while you're focused on ${hustle}.`;
  }
  if ((scenarioIndex === 1 || scenarioIndex === 3) && course) {
    return `Imagine this happening during a tight ${course} deadline week.`;
  }
  if ((scenarioIndex === 5 || scenarioIndex === 6) && struggle) {
    return `Keep your known pattern in mind: "${struggle}".`;
  }
  if (scenarioIndex === 7 && (hustle || memory.activeGoals[0])) {
    return `Picture "${hustle || memory.activeGoals[0]}" already scaled and settled.`;
  }
  return null;
}

// =============================================================================
// 2. GOAL 10X DEEP RESEARCH BRIDGE (USER'S OWN AI -> CORE)
// =============================================================================
export function buildGoalResearchBridgePrompt(params: {
  goal: YearlyGoal;
  is10xFocus: boolean;
  result: DiagnosticResult;
  studentType: StudentTrackType;
  aiMemory: AiMemoryProfile | null;
}): string {
  const { goal, is10xFocus, result, studentType, aiMemory } = params;
  const memText = formatAiMemoryForPrompt(aiMemory);

  const modeBlock =
    goal.inputMode === 'user_known' && goal.userStrategyText.trim()
      ? [
          `MODE: USER-KNOWN STRATEGY AMPLIFICATION`,
          `The user ALREADY knows their exact strategy: "${goal.userStrategyText.trim()}"`,
          `DO NOT replace their strategy. Multiply its daily volume/leverage using Grant Cardone's 10X Rule and build friction shields against their ${result.coreLabel} blind spots.`,
        ].join('\n')
      : [
          `MODE: LIVE DEEP RESEARCH (WEB + YOUTUBE PRACTITIONERS)`,
          `Use your web search tool to pull real practitioner case studies, proven methods, and top practical YouTube videos for this goal. Ban generic self-help fluff ("stay consistent", "work in 90-min blocks").`,
        ].join('\n');

  return [
    `Act as Core's Deep Research & 10X Student Execution Architect.`,
    `Student Profile: ${studentType === 'student_entrepreneur' ? 'Student-Entrepreneur' : 'University Student'} | True Core: ${result.coreLabel} | Survival Armor: ${result.armorLabel} (${result.maskSplitPct}% Mask Split).`,
    memText ? `Known Personal Context: ${memText}` : `Use everything you already remember about me from our past chats to make every daily step hyper-specific to my real life.`,
    `Goal Pillar: ${goal.pillar.toUpperCase()} (${is10xFocus ? 'ACTIVE 10X FOCUS PILLAR — apply aggressive 10X daily output' : 'MAINTENANCE PILLAR — lean 15-25 min/day compounding steps so CGPA stays safe'})`,
    `Goal: ${goal.title}${goal.targetMetric ? ` | Target: ${goal.targetMetric}` : ''}`,
    modeBlock,
    ``,
    `Return ONLY a single valid JSON code block (no extra text outside the JSON) matching this exact schema so I can paste it straight into Core:`,
    '```json',
    '{',
    '  "textbook_trap": "What 95% of students waste time doing for this goal",',
    '  "objective_reality": "What documented practitioners actually do instead",',
    '  "ten_x_target": "Concrete 10X weekly output math",',
    '  "color_challenge": "Exact way my Core/Armor wiring will try to sabotage this goal",',
    '  "color_shield": "Concrete guardrail/system that forces completion",',
    '  "youtube_sources": [',
    '    {"title": "Video Title", "channel": "Channel Name", "url": "https://www.youtube.com/watch?v=..."}',
    '  ],',
    '  "daily_instructions": [',
    '    {"day": 1, "phase": "Gate 1: Proof", "duration_mins": 45, "action": "Specific Day 1 move", "two_min_fallback": "Tiny 2-min starter version", "script_or_checklist": "Copyable script or exact checklist"}',
    '  ]',
    '}',
    '```',
    `Include exactly 7 items in daily_instructions (Day 1 through Day 7).`,
  ].join('\n');
}

export function parseGoalPlanBridgeJson(rawText: string): {
  plan: GoalPlanPayload;
  youtubeSources: YouTubeSource[];
} {
  const parsed = extractFirstJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Pasted JSON must be an object.');
  }

  const rawSteps = Array.isArray(parsed.daily_instructions) ? parsed.daily_instructions : [];
  if (rawSteps.length === 0) {
    throw new Error('Missing "daily_instructions" array in the JSON. Make sure you copied the full JSON block.');
  }

  const daily_instructions: DailyInstruction[] = rawSteps.slice(0, 14).map((s: any, idx: number) => ({
    day: Number(s?.day) || idx + 1,
    phase: String(s?.phase || `Day ${idx + 1} Sprint`),
    duration_mins: Math.max(5, Math.min(180, Number(s?.duration_mins) || 35)),
    action: String(s?.action || '').trim() || `Execute milestone step ${idx + 1}`,
    two_min_fallback: String(s?.two_min_fallback || 'Spend 2 minutes opening the file and writing the first bullet.'),
    script_or_checklist: String(s?.script_or_checklist || ''),
  }));

  const youtubeSources: YouTubeSource[] = Array.isArray(parsed.youtube_sources)
    ? parsed.youtube_sources
        .filter((v: any) => v && v.title && v.url)
        .map((v: any) => ({
          title: String(v.title),
          channel: String(v.channel || 'YouTube'),
          url: String(v.url),
        }))
        .slice(0, 5)
    : [];

  const plan: GoalPlanPayload = {
    textbook_trap: parsed.textbook_trap ? String(parsed.textbook_trap) : undefined,
    objective_reality: parsed.objective_reality ? String(parsed.objective_reality) : undefined,
    ten_x_target: parsed.ten_x_target ? String(parsed.ten_x_target) : undefined,
    respected_strategy_summary: parsed.respected_strategy_summary
      ? String(parsed.respected_strategy_summary)
      : undefined,
    ten_x_multiplier: parsed.ten_x_multiplier ? String(parsed.ten_x_multiplier) : undefined,
    color_challenge: String(parsed.color_challenge || 'Overthinking or losing momentum mid-week.'),
    color_shield: String(parsed.color_shield || 'Locked daily sprint block with 2-minute fallback.'),
    daily_instructions,
    web_sources: Array.isArray(parsed.web_sources) ? parsed.web_sources : undefined,
  };

  return { plan, youtubeSources };
}
