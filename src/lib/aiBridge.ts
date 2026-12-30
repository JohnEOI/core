import {
  AiMemoryProfile,
  DailyInstruction,
  DiagnosticResult,
  ExternalAiProvider,
  GoalInputMode,
  GoalPillar,
  GoalPlanPayload,
  MonthlySprint,
  PersonalizedScenarioPatch,
  QuarterlyMilestone,
  RepeatingDriver,
  StudentTrackType,
  YearlyGoal,
  YouTubeSource,
} from '../types/core';
import { nativeCopyText, nativeReadClipboard } from './nativeBridge';

export const EXTERNAL_AI_META: Record<
  ExternalAiProvider,
  { name: string; launchHint: string; baseUrl: string }
> = {
  chatgpt: {
    name: 'ChatGPT',
    launchHint: 'Prompt copied! Paste & send in ChatGPT, then copy the JSON block back into Core.',
    baseUrl: 'https://chatgpt.com/',
  },
  gemini: {
    name: 'Gemini',
    launchHint: 'Prompt copied! Paste & send in Gemini, then copy the JSON block back into Core.',
    baseUrl: 'https://gemini.google.com/app',
  },
  claude: {
    name: 'Claude',
    launchHint: 'Prompt copied! Paste & send in Claude, then copy the JSON block back into Core.',
    baseUrl: 'https://claude.ai/new',
  },
};

export const FIX_FORMAT_JSON_PROMPT =
  'Convert your previous reply into ONE single strict, valid JSON code block with double-quoted keys, zero comments, zero trailing commas, and NO extra text outside the ```json fence.';

export async function copyTextReliable(text: string): Promise<boolean> {
  return await nativeCopyText(text);
}

export async function readClipboardText(): Promise<string> {
  return await nativeReadClipboard();
}

export async function copyAndOpenExternalAi(
  provider: ExternalAiProvider,
  prompt: string,
  enableWebSearchHint = false
): Promise<string> {
  await nativeCopyText(prompt);

  let targetUrl = EXTERNAL_AI_META[provider].baseUrl;
  if (provider === 'chatgpt') {
    const encoded = encodeURIComponent(prompt);
    if (encoded.length <= 1350) {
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

/**
 * Tolerant JSON repair parser:
 * Handles markdown fences, smart quotes (“ ” ‘ ’), single-line // comments,
 * block /* * / comments, and trailing commas commonly emitted by mobile AI apps.
 */
function repairJsonString(input: string): string {
  let s = input
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");
  // Remove /* ... */ block comments
  s = s.replace(/\/\*[\s\S]*?\*\//g, '');
  // Remove // line comments outside of https:// URLs
  s = s.replace(/(^|[^:])\/\/[^\n\r]*/g, '$1');
  // Remove trailing commas before } or ]
  s = s.replace(/,\s*([}\]])/g, '$1');
  return s.trim();
}

export function extractFirstJsonObject(raw: string): any {
  const cleaned = raw.trim();
  if (!cleaned) {
    throw new Error('Paste box is empty. Copy the JSON block from your AI first.');
  }

  const candidates: string[] = [cleaned];

  const fenceMatches = cleaned.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi);
  for (const m of fenceMatches) {
    if (m[1]) candidates.push(m[1].trim());
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const cand of candidates) {
    try {
      return JSON.parse(cand);
    } catch {}
    try {
      return JSON.parse(repairJsonString(cand));
    } catch {}
  }

  throw new Error(
    'Your AI did not return clean JSON (it may have been cut off or formatted as plain text). Tap "Copy Fix-Format Prompt", send it to your AI, and paste the fixed JSON here.'
  );
}

function toStringArray(val: unknown, maxItems = 15): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeCustomScenarios(rawList: unknown): PersonalizedScenarioPatch[] {
  if (!Array.isArray(rawList)) return [];
  const out: PersonalizedScenarioPatch[] = [];
  rawList.forEach((item: any, idx: number) => {
    if (!item || typeof item !== 'object') return;
    const scenarioText = String(item.scenario || '').trim();
    if (!scenarioText) return;
    const id = Number(item.id) >= 1 && Number(item.id) <= 8 ? Number(item.id) : idx + 1;
    const options = Array.isArray(item.options)
      ? item.options.slice(0, 4).map((o: any) => ({
          headline: String(o?.headline || '').trim(),
          desc: String(o?.desc || '').trim(),
        }))
      : undefined;
    out.push({
      id,
      title: String(item.title || `Scenario 0${id}`).trim(),
      scenario: scenarioText,
      prompt: String(item.prompt || 'What do you actually do here?').trim(),
      options: options && options.length === 4 ? options : undefined,
    });
  });
  return out.slice(0, 8);
}

const SCENARIO_RULES_BLOCK = [
  'CRITICAL RULES FOR "custom_scenarios" (EXACTLY 8 ITEMS, id 1 through 8):',
  'Rewrite ALL 8 scenarios deeply using my REAL academic level, real courses, real side businesses/agency/clients, real projects, and real struggles. Do NOT give shallow or generic textbook situations.',
  'STRICT RULE FOR SCENARIO 5 (id 5): Scenario 5 MUST be about a PERSONAL, LODGE/HOSTEL, ROOMMATE, CLOSE FRIEND, OR FAMILY boundary at 10 PM — NEVER a client or business deal (business is compartmentalized and does not test nervous-system hangover).',
  'Each scenario MUST keep the exact behavioral order of its 4 options (index 0, 1, 2, 3) so Core\'s DISC scoring stays accurate:',
  '  1 (Money/Balance Flex): Opt0=Force yourself to show craze/drop hard ultimatum (hate fighting inside), Opt1=Sweet-talk & finesse them to pay half now while cutting them off, Opt2=Swallow it & say no wahala to avoid drama, Opt3=Drop cold screenshots/receipts without shouting.',
  '  2 (Defense / Partner Blame-Shift): Opt0=Expose the lie on the spot, Opt1=Charm authority first & handle teammate outside, Opt2=Stay quiet so the group/deal survives, Opt3=Open laptop & show timestamped commits/files.',
  '  3 (3:50 PM Deadline / Clearance Bottleneck): Opt0=Step to front & push by command, Opt1=Smile warmly & hail gatekeeper to finesse front, Opt2=Triple-check every doc/requirement is 100% watertight, Opt3=Hate chaos inside but force a hard face to beat the deadline.',
  '  4 (11:30 PM Power/Laptop/Deadline Crash): Opt0=Take full command & divide tasks with timers, Opt1=Put on earphones, move to quiet corner & fix solo, Opt2=Calm everyone down while absorbing tension, Opt3=Crack a joke to kill tension & invent a smart shortcut.',
  '  5 (10:00 PM Body Check After Winning a PERSONAL/LODGE/FRIEND/FAMILY Boundary — NO CLIENTS): Opt0=Normal day, moved on in 5 mins, Opt1=Won outside but heavy & drained inside, Opt2=Still replaying & building a personal rule/system, Opt3=Calling a friend to gist & laugh it off.',
  '  6 (What Drains Your Battery Fastest): Opt0=Fake social packaging & small talk for hours, Opt1=Having to act as the wicked enforcer daily, Opt2=Locked alone in a silent room on dry repetitive work, Opt3=Slow emotional meetings where nobody decides.',
  '  7 (Who Irritates You Fastest): Opt0=Small-power bully/oppressor, Opt1=All-mouth zero-execution "audio" guru, Opt2=Non-stop excuse maker, Opt3=Cold rigid killjoy hoarding info.',
  '  8 (Pressure-Free Dream / Soft-Life Reset): Opt0=Drop the hard-guy face forever & live calm, Opt1=Mute the crowd & build deep systems in peace, Opt2=Go full boss mode on massive ambitions, Opt3=Enjoy life, travel & connect freely without paranoia.',
].join('\n');

// =============================================================================
// 1. DEEP FORENSIC AI MEMORY + 8 CUSTOM SCENARIOS PROMPT
// =============================================================================
export function buildMemoryExtractionPrompt(
  studentType: StudentTrackType,
  includeCustomScenarios = true
): string {
  const lines = [
    'Perform a DEEP, FORENSIC memory extraction across EVERYTHING you know about me from ALL our past conversations, saved memories, projects, business ventures, campus life, technical stack, goals, communication style, and recurring struggles.',
    'DO NOT be brief, generic, or shallow. Pull specific names of my projects, businesses/agencies, courses, tools, clients, target audiences, habits, and exact patterns you have observed.',
    `My current track in Core: ${studentType === 'student_entrepreneur' ? 'Student-Entrepreneur (Academics + Business/Clients)' : 'Campus Student'}.`,
    '',
    'Return ONLY ONE valid JSON code block (no text outside the ```json fence, no comments, no trailing commas):',
    '```json',
    '{',
    '  "core_memory_import": true,',
    '  "academic_level": "e.g. 400 Level (most recent known)",',
    '  "university_and_dept": "e.g. FUTMinna — Mechatronics Engineering",',
    '  "summary": "A rich 4-6 sentence psychological & practical portrait of who I am, what I study, what I build/sell, my work ethic, and my current life chapter.",',
    '  "courses_or_major": ["List up to 12 specific courses, engineering/major subjects, projects, or academic obligations"],',
    '  "side_hustles_or_skills": ["List up to 12 specific businesses, freelance services, agencies, niches, clients, and technical/creative tools I use"],',
    '  "active_projects": ["List up to 10 concrete apps, websites, builds, prototypes, or active campaigns I am working on"],',
    '  "recurring_struggles": ["List up to 10 honest behavioral traps, time leaks, outreach/execution friction points, or burnout triggers you have seen in me"],',
    '  "active_goals": ["List up to 10 specific goals, revenue/academic targets, or milestones I have mentioned"],',
    '  "key_people_and_dynamics": ["List up to 8 recurring people/roles affecting my schedule or energy"],',
    '  "extra_notes": "Any other sharp insight about how I think, prefer to be spoken to, or what motivates me",',
    '  "student_entrepreneur_detected": true' + (includeCustomScenarios ? ',' : ''),
  ];

  if (includeCustomScenarios) {
    lines.push(
      '  "custom_scenarios": [',
      '    {',
      '      "id": 1,',
      '      "title": "Scenario 01 — Specific relatable title from my real life",',
      '      "scenario": "Vivid 3-4 sentence situation built from my actual courses, projects, clients, or campus life.",',
      '      "prompt": "Direct question",',
      '      "options": [',
      '        {"headline": "Option A headline", "desc": "Tailored 1-2 sentence description matching Rule 1 Opt0"},',
      '        {"headline": "Option B headline", "desc": "Tailored 1-2 sentence description matching Rule 1 Opt1"},',
      '        {"headline": "Option C headline", "desc": "Tailored 1-2 sentence description matching Rule 1 Opt2"},',
      '        {"headline": "Option D headline", "desc": "Tailored 1-2 sentence description matching Rule 1 Opt3"}',
      '      ]',
      '    }',
      '  ]'
    );
  }

  lines.push('}', '```');
  if (includeCustomScenarios) lines.push('', SCENARIO_RULES_BLOCK);
  return lines.join('\n');
}

export function buildScenarioRewriteBridgePrompt(
  memory: AiMemoryProfile,
  studentType: StudentTrackType
): string {
  return [
    'Act as Core\'s Behavioral Diagnostic Writer. Below is my UP-TO-DATE, EDITED personal memory profile (trust this 100% over any older info):',
    '```json',
    JSON.stringify(
      {
        student_type: studentType,
        academic_level: memory.academicLevel || '',
        university_and_dept: memory.universityAndDept || '',
        summary: memory.summary,
        courses_or_major: memory.coursesOrMajor,
        side_hustles_or_skills: memory.sideHustlesOrSkills,
        active_projects: memory.activeProjects || [],
        recurring_struggles: memory.recurringStruggles,
        active_goals: memory.activeGoals,
        key_people_and_dynamics: memory.keyPeopleAndDynamics || [],
        extra_notes: memory.extraNotes || '',
      },
      null,
      2
    ),
    '```',
    '',
    SCENARIO_RULES_BLOCK,
    '',
    'Return ONLY ONE valid JSON code block containing `{"core_scenarios_import": true, "custom_scenarios": [ ...8 objects... ]}` with no extra text outside the JSON fence.',
  ].join('\n');
}

export function isSharedCoreMemoryPayload(text: string): boolean {
  return (
    (text.includes('"core_memory_import"') || text.includes('"core_scenarios_import"')) &&
    text.includes('{')
  );
}

export function parseMemoryAndScenariosBridgeJson(
  rawText: string,
  sourceAi: ExternalAiProvider | 'other'
): {
  memory: AiMemoryProfile | null;
  customScenarios: PersonalizedScenarioPatch[];
} {
  const parsed = extractFirstJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON must be an object.');
  }

  const customScenarios = sanitizeCustomScenarios(parsed.custom_scenarios || parsed.customScenarios);

  const summary = String(parsed.summary || '').trim();
  const academicLevel = String(parsed.academic_level || parsed.academicLevel || '').trim();
  const universityAndDept = String(parsed.university_and_dept || parsed.universityAndDept || '').trim();
  const coursesOrMajor = toStringArray(parsed.courses_or_major || parsed.coursesOrMajor, 15);
  const sideHustlesOrSkills = toStringArray(parsed.side_hustles_or_skills || parsed.sideHustlesOrSkills, 15);
  const activeProjects = toStringArray(parsed.active_projects || parsed.activeProjects, 12);
  const recurringStruggles = toStringArray(parsed.recurring_struggles || parsed.recurringStruggles, 12);
  const activeGoals = toStringArray(parsed.active_goals || parsed.activeGoals, 12);
  const keyPeopleAndDynamics = toStringArray(
    parsed.key_people_and_dynamics || parsed.keyPeopleAndDynamics,
    10
  );
  const extraNotes = String(parsed.extra_notes || parsed.extraNotes || '').trim();

  const hasMemoryFields = Boolean(
    summary ||
      academicLevel ||
      universityAndDept ||
      coursesOrMajor.length ||
      sideHustlesOrSkills.length ||
      activeProjects.length ||
      recurringStruggles.length ||
      activeGoals.length ||
      keyPeopleAndDynamics.length ||
      extraNotes
  );

  if (!hasMemoryFields && customScenarios.length === 0) {
    throw new Error(
      'The JSON parsed cleanly, but contained no memory fields or custom_scenarios. Make sure you used Core\'s prompt.'
    );
  }

  const memory: AiMemoryProfile | null = hasMemoryFields
    ? {
        sourceAi,
        importedAt: new Date().toISOString(),
        academicLevel,
        universityAndDept,
        summary: summary || 'Personal profile imported from your AI.',
        coursesOrMajor,
        sideHustlesOrSkills,
        activeProjects,
        recurringStruggles,
        activeGoals,
        keyPeopleAndDynamics,
        extraNotes,
        studentEntrepreneurDetected:
          typeof parsed.student_entrepreneur_detected === 'boolean'
            ? parsed.student_entrepreneur_detected
            : sideHustlesOrSkills.length > 0 || activeProjects.length > 0,
      }
    : null;

  return { memory, customScenarios };
}

export function parseScenariosBridgeJson(rawText: string): PersonalizedScenarioPatch[] {
  const parsed = extractFirstJsonObject(rawText);
  const list = Array.isArray(parsed)
    ? parsed
    : parsed?.custom_scenarios || parsed?.customScenarios || parsed?.scenarios;
  const cleaned = sanitizeCustomScenarios(list);
  if (cleaned.length === 0) {
    throw new Error('Could not find any valid scenarios in "custom_scenarios". Copy the full JSON block from your AI.');
  }
  return cleaned;
}

export function formatAiMemoryForPrompt(memory: AiMemoryProfile | null): string {
  if (!memory) return '';
  const parts: string[] = [];
  if (memory.academicLevel) parts.push(`Academic Level: ${memory.academicLevel}`);
  if (memory.universityAndDept) parts.push(`School/Dept: ${memory.universityAndDept}`);
  if (memory.summary) parts.push(`Summary: ${memory.summary}`);
  if (memory.coursesOrMajor.length) parts.push(`Courses/Major: ${memory.coursesOrMajor.join(', ')}`);
  if (memory.sideHustlesOrSkills.length) parts.push(`Hustles/Skills: ${memory.sideHustlesOrSkills.join(', ')}`);
  if (memory.activeProjects?.length) parts.push(`Active Projects: ${memory.activeProjects.join(', ')}`);
  if (memory.recurringStruggles.length) parts.push(`Known Struggles: ${memory.recurringStruggles.join(', ')}`);
  if (memory.activeGoals.length) parts.push(`Active Goals: ${memory.activeGoals.join(', ')}`);
  if (memory.keyPeopleAndDynamics?.length) parts.push(`Key People/Dynamics: ${memory.keyPeopleAndDynamics.join(', ')}`);
  if (memory.extraNotes) parts.push(`User Notes & Corrections: ${memory.extraNotes}`);
  return parts.join(' | ').slice(0, 2400);
}

// =============================================================================
// 2. UNIFIED GOAL DUMP ORGANIZER BRIDGE (USER'S OWN AI)
// =============================================================================
export function buildOrganizeGoalsBridgePrompt(rawDump: string, aiMemory: AiMemoryProfile | null): string {
  const mem = formatAiMemoryForPrompt(aiMemory);
  return [
    'Organize my raw New Year goal dump into clean, distinct yearly goals sorted across the 4 Core pillars: "personal", "financial", "mental", and "social".',
    mem ? `My Context: ${mem}` : '',
    `My Raw Goal Dump:\n"""\n${rawDump.trim()}\n"""`,
    '',
    'Return ONLY ONE valid JSON code block (no text outside the fence):',
    '```json',
    '{',
    '  "goals": [',
    '    {',
    '      "pillar": "personal|financial|mental|social",',
    '      "title": "Concise yearly goal",',
    '      "target_metric": "Number or deadline if stated",',
    '      "is_10x_focus": true,',
    '      "input_mode": "research|user_known",',
    '      "user_strategy_text": "Only if I stated my own method"',
    '    }',
    '  ]',
    '}',
    '```',
  ]
    .filter(Boolean)
    .join('\n');
}

export function parseOrganizedGoalsBridgeJson(rawText: string): {
  pillar: GoalPillar;
  title: string;
  target_metric: string;
  is_10x_focus: boolean;
  input_mode: GoalInputMode;
  user_strategy_text: string;
}[] {
  const parsed = extractFirstJsonObject(rawText);
  const arr = Array.isArray(parsed) ? parsed : parsed?.goals;
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error('Could not find a "goals" array in the JSON.');
  }
  const validPillars: GoalPillar[] = ['personal', 'financial', 'mental', 'social'];
  return arr
    .filter((g: any) => g && g.title)
    .map((g: any) => {
      const p = String(g.pillar || 'personal').toLowerCase() as GoalPillar;
      return {
        pillar: validPillars.includes(p) ? p : 'personal',
        title: String(g.title).trim(),
        target_metric: String(g.target_metric || g.targetMetric || '').trim(),
        is_10x_focus: Boolean(g.is_10x_focus ?? g.is10xFocus ?? false),
        input_mode: g.input_mode === 'user_known' ? 'user_known' : 'research',
        user_strategy_text: String(g.user_strategy_text || g.userStrategyText || '').trim(),
      };
    });
}

// =============================================================================
// 3. YEAR-LONG 3-TIER GOAL ROADMAP BRIDGE + MONTHLY REFRESH BRIDGE
// =============================================================================
export function buildGoalResearchBridgePrompt(params: {
  goal: YearlyGoal;
  result: DiagnosticResult;
  studentType: StudentTrackType;
  aiMemory: AiMemoryProfile | null;
  isMonthlyRefresh?: boolean;
}): string {
  const { goal, result, studentType, aiMemory, isMonthlyRefresh = false } = params;
  const memText = formatAiMemoryForPrompt(aiMemory);

  const modeBlock = isMonthlyRefresh
    ? `MODE: MONTHLY SPRINT REFRESH — Keep the 12-month trajectory moving forward. Build the NEXT 30-day sprint focus, updated repeating daily drivers, and 4 fresh weekly deliverables based on my progress so far.`
    : goal.inputMode === 'user_known' && goal.userStrategyText.trim()
      ? `MODE: USER-KNOWN STRATEGY AMPLIFICATION — Respect my exact strategy: "${goal.userStrategyText.trim()}". Scale it across 12 months using ${goal.is10xFocus ? 'the 10X Rule' : 'steady sustainable compounding'} and shield against my ${result.coreLabel} failure traps.`
      : `MODE: LIVE DEEP RESEARCH (WEB + YOUTUBE) — Use your web search tool to pull real practitioner frameworks and top YouTube breakdowns for this goal. Ban generic self-help fluff.`;

  return [
    `Act as Core's Year-Long Student Execution Architect. Build a TRUE 12-MONTH 3-TIER ROADMAP (4 Quarterly Milestones + Repeating Daily/Weekly Drivers + Active 30-Day Sprint).`,
    `Student Profile: ${studentType === 'student_entrepreneur' ? 'Student-Entrepreneur' : 'University Student'} | True Core: ${result.coreLabel} | Survival Armor: ${result.armorLabel} (${result.maskSplitPct}% Mask Split).`,
    memText ? `Known Personal Context (Up-to-Date): ${memText}` : `Use everything you already remember about me from our past chats.`,
    `Goal Pillar: ${goal.pillar.toUpperCase()} | Intensity: ${goal.is10xFocus ? '10X FOCUS GOAL (aggressive daily/weekly output volume)' : 'STEADY GOAL (lean 15-25 min compounding steps)'}`,
    `Yearly Goal: ${goal.title}${goal.targetMetric ? ` | Target: ${goal.targetMetric}` : ''}`,
    modeBlock,
    ``,
    `Return ONLY ONE strict valid JSON code block (no comments, no trailing commas, no text outside the fence):`,
    '```json',
    '{',
    '  "textbook_trap": "What 95% of students waste time doing",',
    '  "objective_reality": "What documented top performers actually do",',
    '  "ten_x_target": "Concrete 12-month target and weekly volume math",',
    '  "color_challenge": "Exact way my Core/Armor wiring will try to sabotage this goal",',
    '  "color_shield": "Concrete guardrail/system that beats that sabotage",',
    '  "youtube_sources": [',
    '    {"title": "Video Title", "channel": "Channel Name", "url": "https://www.youtube.com/watch?v=..."}',
    '  ],',
    '  "quarterly_milestones": [',
    '    {"id": "q1", "quarter": "Q1 (Months 1-3)", "title": "Foundation milestone", "target_outcome": "Measurable proof", "done": false},',
    '    {"id": "q2", "quarter": "Q2 (Months 4-6)", "title": "Traction milestone", "target_outcome": "Measurable proof", "done": false},',
    '    {"id": "q3", "quarter": "Q3 (Months 7-9)", "title": "Scale milestone", "target_outcome": "Measurable proof", "done": false},',
    '    {"id": "q4", "quarter": "Q4 (Months 10-12)", "title": "Lock-in milestone", "target_outcome": "Measurable proof", "done": false}',
    '  ],',
    '  "repeating_drivers": [',
    '    {"id": "drv_1", "action": "Concrete recurring task Core auto-slots into Today", "days": [1, 2, 3, 4, 5], "duration_mins": 45, "two_min_fallback": "Tiny 2-min starter", "script_or_checklist": "Working script or checklist"}',
    '  ],',
    '  "current_month_sprint": {',
    '    "month_label": "Month 1 Sprint",',
    '    "focus_theme": "Primary 30-day objective",',
    '    "checkpoints": [',
    '      {"id": "w1", "week": 1, "deliverable": "Concrete Week 1 deliverable", "done": false},',
    '      {"id": "w2", "week": 2, "deliverable": "Concrete Week 2 deliverable", "done": false},',
    '      {"id": "w3", "week": 3, "deliverable": "Concrete Week 3 deliverable", "done": false},',
    '      {"id": "w4", "week": 4, "deliverable": "Concrete Week 4 deliverable", "done": false}',
    '    ]',
    '  }',
    '}',
    '```',
    `Note: days uses 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat. Provide 2-3 repeating_drivers.`,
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

  const quarterly_milestones: QuarterlyMilestone[] = Array.isArray(parsed.quarterly_milestones)
    ? parsed.quarterly_milestones.slice(0, 4).map((q: any, i: number) => ({
        id: String(q?.id || `q${i + 1}`),
        quarter: String(q?.quarter || `Q${i + 1}`),
        title: String(q?.title || `Quarter ${i + 1} Milestone`),
        target_outcome: String(q?.target_outcome || ''),
        done: Boolean(q?.done),
      }))
    : [];

  const repeating_drivers: RepeatingDriver[] = Array.isArray(parsed.repeating_drivers)
    ? parsed.repeating_drivers.slice(0, 5).map((d: any, i: number) => ({
        id: String(d?.id || `drv_${i + 1}`),
        action: String(d?.action || '').trim() || `Execute daily driver ${i + 1}`,
        days: Array.isArray(d?.days)
          ? d.days.map(Number).filter((n: number) => n >= 0 && n <= 6)
          : [1, 2, 3, 4, 5],
        duration_mins: Math.max(10, Math.min(180, Number(d?.duration_mins) || 35)),
        two_min_fallback: String(d?.two_min_fallback || 'Spend 2 minutes opening the workspace and starting.'),
        script_or_checklist: d?.script_or_checklist ? String(d.script_or_checklist) : '',
      }))
    : [];

  let current_month_sprint: MonthlySprint | undefined;
  if (parsed.current_month_sprint && typeof parsed.current_month_sprint === 'object') {
    const rawCps = Array.isArray(parsed.current_month_sprint.checkpoints)
      ? parsed.current_month_sprint.checkpoints
      : [];
    current_month_sprint = {
      month_label: String(parsed.current_month_sprint.month_label || 'Active 30-Day Sprint'),
      focus_theme: String(parsed.current_month_sprint.focus_theme || 'Monthly milestone execution'),
      checkpoints: rawCps.slice(0, 6).map((c: any, idx: number) => ({
        id: String(c?.id || `w${idx + 1}`),
        week: Number(c?.week) || idx + 1,
        deliverable: String(c?.deliverable || `Week ${idx + 1} milestone`),
        done: Boolean(c?.done),
      })),
    };
  }

  // Legacy daily_instructions support if an older JSON is pasted
  const daily_instructions: DailyInstruction[] = Array.isArray(parsed.daily_instructions)
    ? parsed.daily_instructions.slice(0, 14).map((s: any, idx: number) => ({
        day: Number(s?.day) || idx + 1,
        phase: String(s?.phase || `Step ${idx + 1}`),
        duration_mins: Math.max(5, Math.min(180, Number(s?.duration_mins) || 35)),
        action: String(s?.action || '').trim() || `Execute step ${idx + 1}`,
        two_min_fallback: String(s?.two_min_fallback || 'Spend 2 minutes starting.'),
        script_or_checklist: String(s?.script_or_checklist || ''),
      }))
    : [];

  if (
    quarterly_milestones.length === 0 &&
    repeating_drivers.length === 0 &&
    daily_instructions.length === 0
  ) {
    throw new Error(
      'JSON is missing quarterly_milestones / repeating_drivers. Tap "Copy Fix-Format Prompt" and resend to your AI.'
    );
  }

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
    color_challenge: String(parsed.color_challenge || 'Overthinking or losing consistency mid-month.'),
    color_shield: String(parsed.color_shield || 'Locked repeating daily drivers with 2-minute fallback.'),
    quarterly_milestones: quarterly_milestones.length ? quarterly_milestones : undefined,
    repeating_drivers: repeating_drivers.length ? repeating_drivers : undefined,
    current_month_sprint,
    daily_instructions: daily_instructions.length ? daily_instructions : undefined,
    web_sources: Array.isArray(parsed.web_sources) ? parsed.web_sources : undefined,
  };

  return { plan, youtubeSources };
}
