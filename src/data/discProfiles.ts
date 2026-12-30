import { DiagnosticResult, DiscColor, DiscVector } from '../types/core';

export interface CoreArchetypeProfile {
  key: string;
  name: string;
  tagline: string;
  coreNarrative: string;
  trapTitle: string;
  trapDesc: string;
  lieQuote: string;
  rules: [string, string, string];
  tenXChallenge: string;
  tenXShield: string;
}

export interface ArmorProfile {
  key: DiscColor | 'ADAPTIVE';
  name: string;
  shortLabel: string;
  description: string;
  triggerWarning: string;
}

export const DISC_COLOR_META: Record<
  DiscColor,
  { name: string; hex: string; label: string; shortDesc: string }
> = {
  R: {
    name: 'Red',
    hex: '#B5483B',
    label: 'Red (Direct Force, Command & Speed)',
    shortDesc: 'Blunt, decisive, driven by speed, control, and measurable results.',
  },
  Y: {
    name: 'Yellow',
    hex: '#D9A21B',
    label: 'Yellow (Influence, Charm & Momentum)',
    shortDesc: 'Expressive, persuasive, energized by people, fresh angles, and momentum.',
  },
  G: {
    name: 'Green',
    hex: '#4C8A5B',
    label: 'Green (Peace, Loyalty & Steady Rhythm)',
    shortDesc: 'Calm, loyal, drama-averse, thrives in safe harmony and steady routines.',
  },
  B: {
    name: 'Blue',
    hex: '#2C3E8F',
    label: 'Blue (Logic, Proof & Deep Precision)',
    shortDesc: 'Analytical, private, methodical, driven by proof, systems, and mastery.',
  },
};

export const ARMOR_PROFILES: Record<DiscColor | 'ADAPTIVE', ArmorProfile> = {
  R: {
    key: 'R',
    name: "Red Armor — The 'No-Nonsense' Enforcer Shield",
    shortLabel: 'Red Enforcer Shield',
    description:
      'When campus chaos, shady debtors, or disrespectful people test you, you snap on a hard, uncompromising front. You speak firmly, drop strict ultimatums, and show people early that you cannot be taken for a fool.',
    triggerWarning: 'Watch out for picking unnecessary wars with lecturers or gatekeepers who hold your grade or clearance.',
  },
  Y: {
    key: 'Y',
    name: 'Yellow Armor — The Tactical Finesse & Charm Shield',
    shortLabel: 'Yellow Finesse Shield',
    description:
      'Instead of fighting openly, your defense mechanism is social agility, cruise, and persuasion. You laugh off tension, hail gatekeepers warmly, and maneuver out of tight corners while keeping your true calculation guarded.',
    triggerWarning: 'Watch out for over-promising deadlines or smiling through disrespect until resentment builds up.',
  },
  G: {
    key: 'G',
    name: "Green Armor — The Peacekeeper's Wall",
    shortLabel: "Green Peacekeeper's Wall",
    description:
      "To survive noisy environments, you absorb the shock. You often say 'no wahala' on the outside so a minor clash does not turn into a loud, draining war—even when your chest is tight inside.",
    triggerWarning: 'Watch out for swallowing unpaid debts or carrying lazy group mates until exam week breaks your back.',
  },
  B: {
    key: 'B',
    name: 'Blue Armor — The Cold Receipt Bunker',
    shortLabel: 'Blue Receipt Bunker',
    description:
      'When people play games with you, you cut off emotion and retreat behind timestamps, screenshots, and airtight files. You protect yourself by making sure nobody can argue with your proof.',
    triggerWarning: 'Watch out for isolating completely and refusing to ask for help when a 2-minute conversation would unlock the problem.',
  },
  ADAPTIVE: {
    key: 'ADAPTIVE',
    name: 'Adaptive Armor — The Tactical Chameleon',
    shortLabel: 'Adaptive (Chameleon)',
    description:
      "You don't rely on a single defense mask—you scan the room in 5 seconds and shape-shift automatically. You can form 'hard guy' for a debtor at 2 PM, sweet-talk faculty staff at 3 PM, and pull cold screenshots in a defense at 4 PM.",
    triggerWarning: 'Constant shape-shifting burns double the nervous-system energy. You need strict quiet decompression hours every night.',
  },
};

export const CORE_ARCHETYPES: Record<string, CoreArchetypeProfile> = {
  R: {
    key: 'R',
    name: 'Red (The Pure Driver)',
    tagline: 'Speed, command, and measurable outcomes above all noise.',
    coreNarrative:
      'When nobody is playing games with you, your mind is naturally locked on winning, building leverage, and removing slow obstacles. You respect competence and speed over polite small talk.',
    trapTitle: 'Brute-Forcing Systems That Require Strategy',
    trapDesc:
      'Behind closed doors, you rely on sheer willpower and aggression to crush goals—skipping the boring preparation, reading details, or relationship nuances that actually lock in long-term wins.',
    lieQuote: '“If I just push harder and sleep less, I can force this result to happen.”',
    rules: [
      'Audit the exact bottleneck before attacking—speed in the wrong direction is still wasted energy.',
      'Protect a 20-minute pre-exam or pre-launch detail check so tiny careless mistakes never cost you marks or clients.',
      'Turn your ambition into repeatable daily checklists instead of last-minute heroic fights.',
    ],
    tenXChallenge: 'Impatience with slow foundational steps and skipping boring follow-up details.',
    tenXShield: 'Short 25-minute competitive sprints with hard numeric scoreboards.',
  },
  Y: {
    key: 'Y',
    name: 'Yellow (The Pure Catalyst)',
    tagline: 'Magnetic energy, fresh angles, and human momentum.',
    coreNarrative:
      'At peace, you thrive on conversation, creative breakthroughs, and turning dry situations into electric opportunities. You spot human angles other students completely miss.',
    trapTitle: 'Dopamine Chasing & The Unfinished Stack',
    trapDesc:
      'Behind closed doors when nobody is watching or cheering, silent solo studying or repetitive execution feels like torture. Your brain invents exciting new side-quests to escape the boring middle.',
    lieQuote: '“Let me quickly test this fresh idea first—I will finish the old one tonight.”',
    rules: [
      'Never study or build in complete isolation for 5 hours—use 30-minute sprints with a check-in partner.',
      'Freeze new ideas in a parking lot note until today’s #1 10X block is checked off.',
      'Convert dry lecture notes into teach-back voice notes so your verbal brain stays awake.',
    ],
    tenXChallenge: 'Abandoning goals at 65% when novelty wears off.',
    tenXShield: 'Daily public or partner proof check-ins + strict per-goal 10X prioritization.',
  },
  G: {
    key: 'G',
    name: 'Green (The Pure Anchor)',
    tagline: 'Calm loyalty, steady rhythm, and zero-drama consistency.',
    coreNarrative:
      'Left in a safe environment, you value peace of mind, deep trust, and steady daily progress. You dislike loud chaos and do your finest work when expectations are clear and calm.',
    trapTitle: 'Comfort Inertia & Putting Everyone Else First',
    trapDesc:
      'Behind closed doors, you wait to "feel settled" before tackling uncomfortable tasks—and you routinely pause your own studies or business to solve friends’ emergencies first.',
    lieQuote: '“Let me help them quickly and rest a bit so my mind is calm enough to start.”',
    rules: [
      'Use the 5-minute ugly start before touching WhatsApp in the morning.',
      'Protect your #1 10X focus block as non-negotiable—friends can wait 45 minutes.',
      'Let written policies and calendar blocks say "No" so you never feel guilty enforcing boundaries.',
    ],
    tenXChallenge: 'Avoiding uncomfortable outreach, confrontation, or high-stakes deadlines until late.',
    tenXShield: 'Pre-written calm systems + small daily non-negotiable blocks that compound quietly.',
  },
  B: {
    key: 'B',
    name: 'Blue (The Pure Architect)',
    tagline: 'Clinical logic, deep craft, and airtight mastery.',
    coreNarrative:
      'At baseline, your mind craves precision, truth, and clean structure. You despise shallow hype and take genuine pride in understanding how systems actually work from first principles.',
    trapTitle: 'Analysis Paralysis Dressed Up as Preparation',
    trapDesc:
      'Behind closed doors, you hide inside endless notes, tutorials, and restructuring because shipping an imperfect draft or taking a closed-book test exposes gaps you hate seeing.',
    lieQuote: '“I am not stalling—I just need to understand the entire framework before I start.”',
    rules: [
      'Enforce the 30/30 Rule: 30 minutes of study MUST be followed by 30 minutes of closed-book recall or real output.',
      'Ship Version 1 of projects and pitches at 70% readiness—real-world feedback beats private perfection.',
      'Cap aesthetic and formatting edits with a hard timer.',
    ],
    tenXChallenge: 'Over-researching and delaying real-world action until everything looks flawless.',
    tenXShield: 'Hard timed output blocks + mandatory 2-minute rough starts.',
  },
  'G-B': {
    key: 'G-B',
    name: 'Green-Blue (The Quiet System Architect)',
    tagline: 'Peaceful depth, loyal execution, and high-craft competence.',
    coreNarrative:
      'Left in a safe world, you hate loud conflict and fake packaging. You want calm spaces, genuine loyalty, and deep mastery where your work speaks louder than noise.',
    trapTitle: "High-IQ Procrastination ('Over-Preparing in Safe Comfort')",
    trapDesc:
      'Because both Green and Blue are cautious, introverted traits, your brain uses organizing notes, watching one more tutorial, and tweaking layouts as a safe bunker to avoid putting rough work into the real world.',
    lieQuote: '“I’m not procrastinating—I just want to be 100% prepared before I launch or test myself.”',
    rules: [
      'The 30/30 Research Tax: Every 30 minutes of reading or videos must be paid for with 30 minutes of raw output or closed-book questions.',
      'Use the 5-Minute Ugly Start to break inertia without negotiating with your mood.',
      'Ship at 65% readiness—louder people with half your skill win simply because they hit send early.',
    ],
    tenXChallenge: 'Hiding in silent preparation instead of shipping output or sending pitches.',
    tenXShield: 'Pre-built checklists + timed closed-book sprints that force execution before perfection.',
  },
  'B-G': {
    key: 'B-G',
    name: 'Blue-Green (The Analytical Stabilizer)',
    tagline: 'Precision first, calm rhythm second—zero tolerance for sloppy chaos.',
    coreNarrative:
      'Your baseline leads with sharp structural logic (Blue) anchored by a deep desire for peace and reliability (Green). You build things meant to last without needing applause.',
    trapTitle: 'The Perfectionist Fortress',
    trapDesc:
      'You catch every flaw before anyone else sees it—which makes you quietly delay submitting drafts, taking mock tests, or reaching out to clients until every edge case feels bulletproof.',
    lieQuote: '“One more pass through the notes and then I’ll test myself or send it.”',
    rules: [
      'Set a hard stop on planning—move to live problem solving or outreach within 15 minutes.',
      'Treat early drafts and mock tests as diagnostic data, not personal judgment.',
      'Guard quiet solo blocks early in the day before campus noise eats your focus.',
    ],
    tenXChallenge: 'Polishing low-leverage details while high-leverage deadlines or outreach wait.',
    tenXShield: 'Strict priority gating: deadlines & 10X outputs locked before polishing.',
  },
  'R-G': {
    key: 'R-G',
    name: 'Red-Green (The Driven Protector)',
    tagline: 'Fierce ambition wrapped around a fiercely loyal, peace-loving heart.',
    coreNarrative:
      'Red and Green are opposite speeds living in one mind: fierce drive that refuses to lose (Red) paired with a calm heart that hates senseless drama (Green).',
    trapTitle: 'The 3-Day Hustle Sprint / 4-Day Nervous System Crash',
    trapDesc:
      'You get frustrated moving slow, whip yourself into an extreme 72-hour adrenaline sprint across school and hustle, and then your Green nervous system pulls the plug—crashing you into 4 days of exhaustion.',
    lieQuote: '“I need to suffer nonstop for the next 3 days to catch up on everything.”',
    rules: [
      'Ban heroic all-nighters forever—steady 2-hour daily 10X blocks beat a 14-hour crash sprint.',
      'Stop waiting for anger or deadline panic to fuel your focus; anchor work to fixed daily slots.',
      'Let written terms and calendar blocks enforce boundaries so you save emotional energy.',
    ],
    tenXChallenge: 'Boom-and-bust adrenaline cycles followed by sudden multi-day shutdowns.',
    tenXShield: 'Paced daily time-blocks + automatic "Something Came Up" recovery without guilt.',
  },
  'G-R': {
    key: 'G-R',
    name: 'Green-Red (The Calm-Until-Pushed Enforcer)',
    tagline: 'Peaceful by default, unstoppable once your boundary or target is crossed.',
    coreNarrative:
      'Your heart naturally prefers harmony, loyalty, and steady ground (Green), but underneath sits a steel backbone (Red) that refuses to be oppressed or stay broke.',
    trapTitle: 'Waiting for Pressure to Trigger Your Drive',
    trapDesc:
      'Because Green leads, you stay comfortable and patient until a deadline, low balance, or disrespect wakes up your Red side—forcing you to operate in high-stress emergency mode.',
    lieQuote: '“Things are fine for now—when it gets serious I’ll lock in and finish it fast.”',
    rules: [
      'Trigger your Red drive voluntarily with small daily timed challenges instead of waiting for crisis.',
      'Start every morning with one bold uncomfortable move (hardest topic or client outreach).',
      'Protect your peace at night by closing open loops before 9 PM.',
    ],
    tenXChallenge: 'Coasting in comfort until crisis forces frantic last-minute execution.',
    tenXShield: 'Daily alarm-backed 10X sprints that create artificial urgency before exams or bills hit.',
  },
  'R-B': {
    key: 'R-B',
    name: 'Red-Blue (The Precision Executor)',
    tagline: 'High velocity backed by clinical standards and zero fluff.',
    coreNarrative:
      'You combine fierce ambition and speed (Red) with strict logic and standards (Blue). You despise empty hype and want fast, measurable wins backed by watertight execution.',
    trapTitle: "The 'Gas & Brake at the Same Time' Internal War",
    trapDesc:
      'Your Red side demands massive results today while your Blue side demands 100% flawlessness before you allow yourself to ship. Even an 85% win makes you angry about the missing 15%.',
    lieQuote: '“If it is not both fast and 100% flawless, I am falling behind.”',
    rules: [
      'Split Red Draft Mode (fast, ugly, zero editing) from Blue Audit Mode (cold review after Version 1 exists).',
      'Define "80% done and shipped" before starting any task so perfectionism cannot move the goalpost.',
      'Schedule mandatory nervous-system off-hours so burnout does not force a shutdown.',
    ],
    tenXChallenge: 'Self-inflicted burnout from demanding maximum speed AND maximum perfection simultaneously.',
    tenXShield: 'Time-capped execution blocks separating raw output from review.',
  },
  'B-R': {
    key: 'B-R',
    name: 'Blue-Red (The Strategic Commander)',
    tagline: 'Deep technical proof weaponized for decisive results.',
    coreNarrative:
      'You lead with ruthless analytical clarity (Blue) and back it with decisive command (Red). You spot the exact structural lever in a course or business and cut straight through nonsense.',
    trapTitle: 'Refusing to Delegate & Policing Every Detail',
    trapDesc:
      'Because nobody meets your precision standard fast enough, you try to carry entire group projects, client workflows, and complex systems completely alone until bandwidth breaks.',
    lieQuote: '“It’s faster if I just do the whole thing myself than fix their sloppy work.”',
    rules: [
      'Isolate the highest-leverage 20% of the work and let checklists/templates handle the rest.',
      'Wrap blunt technical feedback in 1 warm sentence when dealing with lecturers or clients.',
      'Review active 10X metrics weekly instead of micromanaging every hour.',
    ],
    tenXChallenge: 'Bottlenecking yourself by carrying 100% of every project alone.',
    tenXShield: 'Strict per-goal 10X toggles + structured checklists for delegatable tasks.',
  },
  'R-Y': {
    key: 'R-Y',
    name: 'Red-Yellow (The High-Velocity Catalyst)',
    tagline: 'Bold vision, persuasive speed, and massive Day-1 momentum.',
    coreNarrative:
      'At baseline, you are wired for rapid action, big ambition, and magnetic persuasion. You open doors fast, rally people effortlessly, and thrive on visible wins.',
    trapTitle: 'The Graveyard of 70%-Finished Projects',
    trapDesc:
      'Both Red and Yellow crave speed and fresh dopamine. You dominate Week 1 of a new semester or hustle—until daily routine kicks in and your brain invents a shinier goal to abandon the grind.',
    lieQuote: '“This new opportunity is 10x bigger—I’ll circle back and finish the old one later.”',
    rules: [
      'Kill One Before You Birth One: Zero new projects until an active milestone ships 100%.',
      'Chop yearly goals into weekly scoreboard checkpoints so your brain gets frequent wins.',
      'Never rely on solitary 4-hour dry reading blocks—use active timed recall tests.',
    ],
    tenXChallenge: 'Novelty fatigue and abandoning the unglamorous final 20% of execution.',
    tenXShield: 'Short timed sprints + monthly checkpoints + immediate completion scoreboards.',
  },
  'Y-R': {
    key: 'Y-R',
    name: 'Yellow-Red (The Magnetic Rainmaker)',
    tagline: 'Storytelling, high energy, and fearless frontline movement.',
    coreNarrative:
      'You lead with infectious optimism and persuasion (Yellow) backed by the nerve to close deals and make bold moves (Red). You turn casual conversations into real opportunities.',
    trapTitle: 'Over-Committing & Under-Structuring',
    trapDesc:
      'You say yes to too many campus roles, friends, and side hustles in a burst of excitement—then get buried when tests and deliverables collide in the same week.',
    lieQuote: '“I’ll figure out the details when we get there—I can always improvise.”',
    rules: [
      'Put every lecture, test, and commitment on your Core timetable before saying yes to anything new.',
      'Use 25-minute closed-book study quizzes to keep your brain engaged on dry courses.',
      'Follow up systematically on every warm lead you spark instead of only chasing new ones.',
    ],
    tenXChallenge: 'Spreading energy across 6 goals at once and skipping systematic follow-up.',
    tenXShield: 'Selective per-goal 10X focus + automated calendar/alarm nudges.',
  },
  'G-Y': {
    key: 'G-Y',
    name: 'Green-Yellow (The Trusted Connector)',
    tagline: 'Genuine warmth, human empathy, and loyal community power.',
    coreNarrative:
      'Your core runs on harmony, kindness, and real human trust. People open up to you effortlessly because you make rooms feel safe, seen, and collaborative.',
    trapTitle: 'Comfort Negotiation & Rescuing Everyone Except Yourself',
    trapDesc:
      'When a solo study session or business task feels lonely, you negotiate with yourself ("I’ll start fresh tonight") and escape into gist or helping friends fix their problems.',
    lieQuote: '“Let me help my friend out first so I feel good enough to start my own work.”',
    rules: [
      'Protect your first 60 minutes of focus before opening group chats.',
      'Use body-doubling (studying or working beside a focused peer) instead of isolated willpower.',
      'Reward-lock rest and gist strictly behind finishing today’s #1 10X block.',
    ],
    tenXChallenge: 'Solo procrastination and undercharging/over-giving out of kindness.',
    tenXShield: 'Partner accountability + clear non-negotiable morning priority blocks.',
  },
  'Y-G': {
    key: 'Y-G',
    name: 'Yellow-Green (The Warm Motivator)',
    tagline: 'Playful creativity anchored by deep loyalty to your circle.',
    coreNarrative:
      'You bring light, humor, and fresh creative perspective (Yellow) paired with genuine loyalty and care (Green). People love building and studying around your energy.',
    trapTitle: 'Drifting Without External Deadlines',
    trapDesc:
      'When nobody is actively waiting on you, days slide by in warm distraction—until exam week or rent forces a stressful scramble.',
    lieQuote: '“I’ve still got plenty of time—I’ll knock it out properly this weekend.”',
    rules: [
      'Attach every major reading chunk and 10X task to an exact alarm time.',
      'Turn boring courses into spoken explanations or quick quiz challenges.',
      'Keep your workspace clear of distractions during 30-minute focus sprints.',
    ],
    tenXChallenge: 'Time blindness and drifting when deadlines feel distant.',
    tenXShield: 'Backward-scheduled prep blocks + native phone alarms for key sprints.',
  },
  'B-Y': {
    key: 'B-Y',
    name: 'Blue-Yellow (The Creative Scientist)',
    tagline: 'Where sharp analytical precision meets fresh creative taste.',
    coreNarrative:
      'You hold rare opposite gifts: deep structural logic (Blue) blended with creative spark and curiosity (Yellow). You can both design compelling ideas and engineer the logic underneath.',
    trapTitle: 'Killing Your Own Ideas in the Cradle',
    trapDesc:
      'Your Yellow side sparks a brilliant angle at noon, and by 2 PM your Blue inner critic has listed 17 reasons why it is flawed or saturated—talking you out of acting before Step 1.',
    lieQuote: '“Let me rethink the whole strategy from scratch—this angle has too many holes.”',
    rules: [
      'Put a 72-hour gag order on your Blue critic—test the idea in reality before dissecting it.',
      'Channel Blue strictly into 3-bullet daily checklists, never into self-doubt.',
      'Timebox aesthetic tweaks so you ship projects and study chunks on schedule.',
    ],
    tenXChallenge: 'Over-critiquing your own ideas and restarting plans halfway through.',
    tenXShield: 'Locked monthly sprint checkpoints + experiment-framed daily actions.',
  },
  'Y-B': {
    key: 'Y-B',
    name: 'Yellow-Blue (The Tactical Innovator)',
    tagline: 'Clever positioning backed by sharp analytical breakdowns.',
    coreNarrative:
      'You lead with expressive curiosity and unconventional angles (Yellow), then sharpen them with logical systems (Blue). You love spotting smart shortcuts that outperform brute force.',
    trapTitle: 'Strategy-Hopping Mid-Execution',
    trapDesc:
      'Once you figure out how a system works mentally, executing it repeatedly feels dull—so you redesign the method three times instead of letting one proven routine compound.',
    lieQuote: '“Wait, I just thought of an even smarter framework—let me rebuild the plan.”',
    rules: [
      'Lock one proven method for 30 full days before optimizing the framework.',
      'Measure real daily output (questions solved, clients messaged) rather than plan elegance.',
      'Use active closed-book quizzes to turn study time into a fast game.',
    ],
    tenXChallenge: 'Redesigning systems endlessly instead of executing repetitive daily volume.',
    tenXShield: 'Locked repeating daily drivers + distraction-free sprint timers.',
  },
};

// =============================================================================
// "DOESN'T FIT" CALIBRATION — 2 TIE-BREAKER QUESTIONS + MANUAL BUILDER
// =============================================================================
export const CALIBRATION_TIE_BREAKERS = [
  {
    id: 'tb_core',
    title: 'Tie-Breaker 1 — Pure Unwatched Core',
    prompt:
      'Zero exams, zero bills, zero people watching for a full Saturday. What naturally gives you the deepest sense of satisfaction?',
    options: [
      { color: 'R' as DiscColor, label: 'Crushing a massive target & seeing fast scoreboard progress' },
      { color: 'Y' as DiscColor, label: 'Spontaneous energy, great conversation, or sparking a fresh creative idea' },
      { color: 'G' as DiscColor, label: 'Deep quiet peace, zero tension, and unhurried time with trusted people' },
      { color: 'B' as DiscColor, label: 'Going deep solo into a complex system, craft, or problem until it clicks' },
    ],
  },
  {
    id: 'tb_armor',
    title: 'Tie-Breaker 2 — Instant Defense Reflex Under Chaos',
    prompt:
      'When someone tries to corner, cheat, or publicly embarrass you on campus, what defense mask snaps on in under 2 seconds?',
    options: [
      { color: 'R' as const, label: 'Red Shield — Hard voice, direct pushback, zero softness' },
      { color: 'Y' as const, label: 'Yellow Shield — Smooth smile, quick wit, social maneuver out' },
      { color: 'G' as const, label: 'Green Shield — Stay calm, absorb tension, keep the peace' },
      { color: 'B' as const, label: 'Blue Shield — Go ice cold, pull receipts/facts, lock emotion out' },
      { color: 'ADAPTIVE' as const, label: 'Adaptive Chameleon — I read the person and switch masks instantly' },
    ],
  },
];

export function buildRecalibratedResult(
  prev: DiagnosticResult,
  corePrimary: DiscColor,
  coreSecondary: DiscColor | null,
  armorKey: DiscColor | 'ADAPTIVE'
): DiagnosticResult {
  const coreIsSingle = !coreSecondary || coreSecondary === corePrimary;
  const coreKey = coreIsSingle ? corePrimary : `${corePrimary}-${coreSecondary}`;
  const coreLabel = coreIsSingle
    ? DISC_COLOR_META[corePrimary].name
    : `${DISC_COLOR_META[corePrimary].name}-${DISC_COLOR_META[coreSecondary!].name}`;

  const corePct: DiscVector = { R: 10, Y: 10, G: 10, B: 10 };
  if (coreIsSingle) {
    corePct[corePrimary] = 64;
    (['R', 'Y', 'G', 'B'] as DiscColor[]).forEach((c) => {
      if (c !== corePrimary) corePct[c] = 12;
    });
  } else {
    corePct[corePrimary] = 46;
    corePct[coreSecondary!] = 34;
    (['R', 'Y', 'G', 'B'] as DiscColor[]).forEach((c) => {
      if (c !== corePrimary && c !== coreSecondary) corePct[c] = 10;
    });
  }

  const armorPct: DiscVector = { R: 25, Y: 25, G: 25, B: 25 };
  if (armorKey !== 'ADAPTIVE') {
    armorPct.R = 14;
    armorPct.Y = 14;
    armorPct.G = 14;
    armorPct.B = 14;
    armorPct[armorKey] = 58;
  }

  const maskSplitPct = Math.round(
    0.5 *
      (Math.abs(corePct.R - armorPct.R) +
        Math.abs(corePct.Y - armorPct.Y) +
        Math.abs(corePct.G - armorPct.G) +
        Math.abs(corePct.B - armorPct.B))
  );

  const armorLabel =
    armorKey === 'ADAPTIVE' ? ARMOR_PROFILES.ADAPTIVE.shortLabel : DISC_COLOR_META[armorKey].name;

  return {
    ...prev,
    coreKey,
    coreLabel,
    corePrimary,
    coreSecondary: coreIsSingle ? null : coreSecondary,
    coreIsSingle,
    armorKey,
    armorLabel,
    corePct,
    armorPct,
    maskSplitPct,
    fitConfirmed: true,
  };
}
