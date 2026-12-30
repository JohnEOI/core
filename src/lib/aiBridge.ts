import {
  AiMemoryProfile,
  DailyInstruction,
  DiagnosticResult,
  ExternalAiProvider,
  GoalPlanPayload,
  PersonalizedScenarioPatch,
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
    if (encoded.length <= 1400) {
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

  try {
    return JSON.parse(cleaned);
  } catch {}

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {}
  }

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
  'Each scenario MUST keep the exact behavioral order of its 4 options (index 0, 1, 2, 3) so Core\'s DISC scoring stays accurate:',
  '  1 (Money/Client Balance Flex): Opt0=Force yourself to show craze/drop hard ultimatum (hate fighting inside), Opt1=Sweet-talk & finesse them to pay half now while cutting them off, Opt2=Swallow it & say no wahala to avoid drama, Opt3=Drop cold screenshots/receipts without shouting.',
  '  2 (Defense / Partner Blame-Shift): Opt0=Expose the lie on the spot, Opt1=Charm authority first & handle teammate outside, Opt2=Stay quiet so the group/deal survives, Opt3=Open laptop & show timestamped commits/files.',
  '  3 (3:50 PM Deadline / Clearance Bottleneck): Opt0=Step to front & push by command, Opt1=Smile warmly & hail gatekeeper to finesse front, Opt2=Triple-check every doc/requirement is 100% watertight, Opt3=Hate chaos inside but force a hard face to beat the deadline.',
  '  4 (11:30 PM Power/Laptop/Deadline Crash): Opt0=Take full command & divide tasks with timers, Opt1=Put on earphones, move to quiet corner & fix solo, Opt2=Calm everyone down while absorbing tension, Opt3=Crack a joke to kill tension & invent a smart shortcut.',
  '  5 (10:00 PM Body Check After Winning a Hard Boundary): Opt0=Normal day, moved on in 5 mins, Opt1=Won outside but heavy & drained inside, Opt2=Still replaying & building a rule/system, Opt3=Calling a friend to gist & laugh it off.',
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
    'DO NOT be brief, generic, or shallow. Pull specific names of my projects, businesses/agencies, courses, tools, clients, target audiences, habits, and exact patterns you have observed. If you have outdated info (e.g., an older school level), still list your best known value—I can edit it inside Core.',
    `My current track in Core: ${studentType === 'student_entrepreneur' ? 'Student-Entrepreneur (Academics + Business/Clients)' : 'Campus Student'}.`,
    '',
    'Return ONLY ONE valid JSON code block (no text outside the ```json fence) with these exact keys:',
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
    '  "key_people_and_dynamics": ["List up to 8 recurring people/roles affecting my schedule or energy (teammates, agency partners, siblings, lecturers, clients)"],',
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

  if (includeCustomScenarios) {
    lines.push('', SCENARIO_RULES_BLOCK);
  }

  return lines.join('\n');
}

// =============================================================================
// 2. DEDICATED 8-SCENARIO REWRITE PROMPT (FROM USER'S EDITED MEMORY)
// =============================================================================
export function buildScenarioRewriteBridgePrompt(
  memory: AiMemoryProfile,
  studentType: StudentTrackType
): string {
  return [
    'Act as Core\'s Behavioral Diagnostic Writer. Below is my UP-TO-DATE, EDITED personal memory profile (trust this 100% over any older info—especially my current academic level, projects, and notes):',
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

export function parseMemoryBridgeJson(
  rawText: string,
  sourceAi: ExternalAiProvider | 'other'
): AiMemoryProfile {
  const { memory } = parseMemoryAndScenariosBridgeJson(rawText, sourceAi);
  if (!memory) {
    throw new Error('No memory profile fields found in pasted JSON.');
  }
  return memory;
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
// 3. GOAL 10X DEEP RESEARCH BRIDGE (USER'S OWN AI -> CORE)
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
    memText ? `Known Personal Context (Up-to-Date): ${memText}` : `Use everything you already remember about me from our past chats to make every daily step hyper-specific to my real life.`,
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
