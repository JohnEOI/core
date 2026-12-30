import {
  PersonalizedScenarioPatch,
  StudentScenario,
  StudentTrackType,
} from '../types/core';

const SHARED_OPTIONS: StudentScenario['options'][] = [
  // Q1 Options
  [
    {
      headline: 'Force yourself to show craze / drop a hard 24-hour ultimatum',
      desc: 'You honestly hate fighting over money and wish people had conscience, but you drop a hard ultimatum because acting soft means your money is gone forever.',
      core: { G: 2 },
      armor: { R: 3 },
      friction: 2,
    },
    {
      headline: 'Sweet-talk & finesse them to transfer at least half right now',
      desc: 'You match their friendly energy on the chat, hype them small, and smoothly maneuver them into sending half immediately—while silently cutting them off.',
      core: { B: 2 },
      armor: { Y: 3 },
      friction: 1,
    },
    {
      headline: "Swallow it and say 'no wahala' to avoid messy drama",
      desc: 'Dragging somebody feels too heavy on your chest before exams, so you let it slide on the chat even though it is paining you inside.',
      core: { G: 3 },
      armor: { G: 2 },
      friction: 3,
    },
    {
      headline: 'Drop cold screenshots and receipts without shouting',
      desc: 'No shouting or insults. You screenshot their status, forward the exact chat where they promised Friday, and lock down a cold, calculated payment demand.',
      core: { B: 3 },
      armor: { B: 3 },
      friction: 0,
    },
  ],
  // Q2 Options
  [
    {
      headline: 'Scatter the table and expose the lie on the spot',
      desc: 'Your blood gets hot immediately. You cut them off right there in front of the lecturer and expose the truth—nobody is using your sweat to buy marks.',
      core: { R: 2 },
      armor: { R: 3 },
      friction: 0,
    },
    {
      headline: 'Smoothly charm the lecturer first, deal with them outside',
      desc: 'You smile calmly, reframe the mistake into a smart point so the group passes the defense first, then handle that teammate privately outside the hall.',
      core: { R: 2 },
      armor: { Y: 3 },
      friction: 1,
    },
    {
      headline: "Keep quiet so the wicked lecturer doesn't fail the whole group",
      desc: 'You hold your peace and nod along so the defense stays calm—even though your stomach is burning at the betrayal.',
      core: { G: 2 },
      armor: { G: 3 },
      friction: 3,
    },
    {
      headline: 'Open your laptop and let timestamped commits & drafts talk',
      desc: 'You wait calmly for them to finish lying, then open your file history and show the exact dates and edits until the lecturer sees who actually did the work.',
      core: { B: 2 },
      armor: { B: 3 },
      friction: 1,
    },
  ],
  // Q3 Options
  [
    {
      headline: 'Step to the front and push through by command',
      desc: "You refuse to stand there looking gentle. You step straight to the front, speak firmly, or find the fastest backchannel—if you wait for 'normal queue', you will sleep there.",
      core: { R: 3 },
      armor: { R: 3 },
      friction: 0,
    },
    {
      headline: 'Smile and hail the gatekeeper warmly to speed up your file',
      desc: 'You put on your warmest smile, greet them with respect, crack a light joke, and finesse your way to the front—even though begging rude people drains you.',
      core: { G: 2 },
      armor: { Y: 3 },
      friction: 2,
    },
    {
      headline: 'Make sure every receipt, copy, and requirement is 100% watertight',
      desc: 'You refuse to beg or cut corners. You triple-check that every document and requirement is airtight so nobody has an excuse to turn you back.',
      core: { B: 3 },
      armor: { B: 3 },
      friction: 0,
    },
    {
      headline: 'Hate the roughness inside, but force a hard face to get it done',
      desc: 'You naturally love orderly, fair systems and hate pushing people—but you snap on a hard face and fight to the front anyway because the deadline hears no story.',
      core: { B: 3 },
      armor: { R: 2 },
      friction: 3,
    },
  ],
  // Q4 Options
  [
    {
      headline: 'Take full command of the room and set a 25-minute timer',
      desc: 'You tell everybody to stop shouting, divide the missing work cleanly with hard timers, and take total control of the crisis.',
      core: { R: 2 },
      armor: { R: 3 },
      friction: 1,
    },
    {
      headline: 'Plug in earphones, move to a quiet corner & fix it solo',
      desc: 'You block out the noise, carry the laptop to a quiet corner, and rebuild the critical pieces yourself because talking to panicking people wastes battery.',
      core: { B: 2 },
      armor: { B: 3 },
      friction: 1,
    },
    {
      headline: 'Calm everybody down and steady the room',
      desc: 'You speak softly to calm the person panicking, coordinate hotspots and power banks, and keep peace—while quietly soaking up the tension in your chest.',
      core: { G: 3 },
      armor: { G: 3 },
      friction: 2,
    },
    {
      headline: 'Crack a joke to kill tension and cook up a smart shortcut',
      desc: 'High pressure actually wakes your brain up. You lighten the mood and improvise a clever shortcut to deliver clean work by morning.',
      core: { Y: 3 },
      armor: { Y: 3 },
      friction: 0,
    },
  ],
  // Q5 Options
  [
    {
      headline: 'Normal day — my mind moved on in 5 minutes',
      desc: 'Once I stood my ground and settled it, my heart rate returned to normal and I went straight back to my work.',
      core: { R: 3 },
      armor: { R: 1 },
      friction: 0,
    },
    {
      headline: 'Won the argument outside, but heavy and drained inside',
      desc: "Even though I formed 'hard guy' outside and won, my head is pounding and I'm lying on my bed wishing I lived somewhere you don't have to shout for respect.",
      core: { G: 3 },
      armor: { R: 1 },
      friction: 3,
    },
    {
      headline: 'Still replaying and analyzing every detail in my head',
      desc: 'I am replaying the confrontation step-by-step and designing a rule so that kind of rubbish never catches me off guard again.',
      core: { B: 3 },
      armor: { B: 1 },
      friction: 2,
    },
    {
      headline: 'Calling my guy or walking into my roommate’s corner to gist',
      desc: 'I turn the whole drama into gist and laugh it off with my people—I hate lying in heavy silence after stress.',
      core: { Y: 3 },
      armor: { Y: 1 },
      friction: 1,
    },
  ],
  // Q6 Options
  [
    {
      headline: 'Fake social packaging and small talk for hours',
      desc: 'Being forced to smile for hours at campus events or networking mixers and laugh at dry jokes with people you do not trust.',
      core: { B: 2, G: 2 },
      armor: {},
      friction: 2,
    },
    {
      headline: "Having to be the 'wicked enforcer' every single day",
      desc: 'Constantly chasing lazy coursemates, debtors, or unreliable vendors and acting tough just so people do what they promised.',
      core: { G: 3, B: 1 },
      armor: {},
      friction: 3,
    },
    {
      headline: 'Locked alone in a silent room with dry, repetitive handouts',
      desc: 'Sitting alone from morning till night auditing tiny formulas or bulky notes with zero human energy or movement.',
      core: { Y: 3, R: 1 },
      armor: {},
      friction: 1,
    },
    {
      headline: 'Slow, emotional group meetings where nobody decides anything',
      desc: 'Stuck in a group where everyone tiptoes around feelings and a 10-minute decision drags into three hours.',
      core: { R: 3, Y: 1 },
      armor: {},
      friction: 2,
    },
  ],
  // Q7 Options
  [
    {
      headline: 'The Small-Power Oppressor / Bully',
      desc: 'Course reps, loud seniors, or clients who love intimidating quiet people and flexing tiny power.',
      core: { G: 3, B: 1 },
      armor: {},
      friction: 1,
    },
    {
      headline: "'Audio' Gurus (All Mouth, Zero Real Execution)",
      desc: 'People who make the most noise in class or online, but when it is time to actually build or deliver, their brain is empty.',
      core: { B: 3, R: 1 },
      armor: {},
      friction: 1,
    },
    {
      headline: 'The Non-Stop Excuse Maker',
      desc: 'People who blame lecturers, light, network, or the country every single day instead of finding a way to move.',
      core: { R: 3, Y: 1 },
      armor: {},
      friction: 0,
    },
    {
      headline: 'The Cold, Rigid Killjoy',
      desc: 'People who hoard past questions/info like gold, act like smiling is a crime, and carry zero human warmth.',
      core: { Y: 3, G: 1 },
      armor: {},
      friction: 1,
    },
  ],
  // Q8 Options
  [
    {
      headline: "I drop the 'hard guy' face forever",
      desc: 'I stop frowning, arguing, or proving nobody can ride me. I keep a tight peaceful circle and live calmly with zero drama.',
      core: { G: 4 },
      armor: {},
      friction: 2,
    },
    {
      headline: 'I mute the crowd and build deep systems in peace',
      desc: 'I leave noisy WhatsApp groups, stop forcing small talk, and lock into a clean setup with steady power—studying and building deep craft in peace.',
      core: { B: 4 },
      armor: {},
      friction: 2,
    },
    {
      headline: 'I go full boss mode on massive ambitions',
      desc: 'Now that survival is handled, I stop holding back—launching bigger ventures, leading serious teams, and winning on my own terms.',
      core: { R: 4 },
      armor: {},
      friction: 0,
    },
    {
      headline: 'I enjoy life, travel, and connect freely without paranoia',
      desc: 'I drop the constant calculation, host my circle, spark big creative projects, and connect openly without worrying who wants to use me.',
      core: { Y: 4 },
      armor: {},
      friction: 1,
    },
  ],
];

const CAMPUS_PROMPTS = [
  {
    title: "Scenario 01 — The 'Urgent 10k' & The Shawarma Status",
    scenario:
      "A coursemate begged you for ₦10,000 two weeks ago, swearing 'My allowance will drop on Friday, abeg help my life.' Two Fridays have passed. Today, you see them posting shawarma and chill videos on their WhatsApp status. When you text them, they send a long voice note: 'Omo, things tight everywhere, you know say na my guy you be, abeg gimme till month end.'",
    prompt: 'What do you actually do, and how does it feel inside?',
  },
  {
    title: 'Scenario 02 — The Wicked Lecturer Defense Betrayal',
    scenario:
      "You are standing in front of a wicked lecturer for a group project defense. You did 80% of the actual work while one group member barely showed up. Suddenly, the lecturer spots a mistake, and that lazy group member speaks up fast to blame your part of the work so they won't lose marks.",
    prompt: 'What is your immediate reflex in that room?',
  },
  {
    title: 'Scenario 03 — The 3:50 PM Faculty Clearance Queue',
    scenario:
      'Course registration or project signing closes at 4:00 PM today. The faculty staff is moving slow and shouting at students, while bold students around you are already pushing through the backdoor or jumping the queue by force.',
    prompt: 'What happens inside you?',
  },
  {
    title: 'Scenario 04 — 11:30 PM Night Before Exam Crash',
    scenario:
      "It is 11:30 PM the night before a major presentation or exam. NEPA just took light, laptops are at 12%, half the group's work vanished, and three coursemates in the room are shouting and panicking.",
    prompt: 'How do you react to the chaos?',
  },
  {
    title: 'Scenario 05 — After the Lodge Caretaker or Keke Wahala',
    scenario:
      "Earlier today, a lodge neighbor, caretaker, or keke rider tried to cheat or disrespect you, and you had to show them small craze so they wouldn't take you for a fool. You won the argument. Now it is 10:00 PM and you are lying on your bed alone.",
    prompt: 'How is your body honestly feeling right now?',
  },
  {
    title: 'Scenario 06 — What Drains Your Campus Battery Fastest?',
    scenario:
      'As a student, you can force yourself to survive almost anything. But which of these four situations drains your mental battery so fast you feel like locking your room door for three days?',
    prompt: 'Pick the one that exhausts your soul the fastest:',
  },
  {
    title: 'Scenario 07 — Who Irritates You the Most on Campus?',
    scenario:
      'Even when campus survival makes you wear a mask, the kind of people who irritate you the fastest always expose what your true Core values underneath.',
    prompt: 'Which of these campus characters annoys you the fastest?',
  },
  {
    title: "Scenario 08 — The 'Dollar Scholarship / Soft Life' Reset",
    scenario:
      'Imagine you wake up tomorrow with a massive remote dollar income or full scholarship where school billing, power issues, and survival pressure are 100% settled forever. Nobody can oppress you or owe you again.',
    prompt: 'Which survival habit do you throw in the dustbin immediately?',
  },
];

const STUDENT_ENTREPRENEUR_PROMPTS = [
  {
    title: "Scenario 01 — The Overdue Client Balance Before Exam Week",
    scenario:
      "You pulled all-nighters between lectures to deliver a client project two weeks ago. They still owe your 50% balance. Today they post fresh inventory and flex videos on their status, then send a warm voice note: 'Omo, market slow small, you know say na my guy you be, gimme till month end.' Meanwhile, your test week starts Monday.",
    prompt: 'What do you actually do, and how does it feel inside?',
  },
  {
    title: 'Scenario 02 — Group Defense & Partner Blame-Shift',
    scenario:
      "You are juggling a high-stakes group project defense (or client handover call) after doing 80% of the heavy lifting while a partner barely showed up. A flaw gets spotted, and they speak up fast to blame your section so their own grade or reputation stays clean.",
    prompt: 'What is your immediate reflex in that room?',
  },
  {
    title: 'Scenario 03 — The 3:50 PM Faculty Clearance vs. Client Payout Hold-Up',
    scenario:
      'Faculty clearance closes at 4:00 PM today AND you have a client delivery waiting by 5:00 PM. The admin desk is moving slowly and shouting at students while louder people push through the backdoor.',
    prompt: 'What happens inside you?',
  },
  {
    title: 'Scenario 04 — 11:30 PM Exam + Client Handover Crash',
    scenario:
      'It is 11:30 PM. You have an 8 AM test tomorrow AND a client site/deliverable just broke. NEPA takes light, your laptop is at 14%, and both your group mates and the client are blowing up your WhatsApp in panic.',
    prompt: 'How do you react to the chaos?',
  },
  {
    title: 'Scenario 05 — 10:00 PM After Checking a Disrespectful Client or Caretaker',
    scenario:
      'Earlier today, a client tried to price you like a beggar (or a lodge caretaker tried to cheat you), and you had to stand your ground firmly so they knew you were not soft. You won the boundary. Now it is 10:00 PM and you are lying on your bed alone.',
    prompt: 'How is your body honestly feeling right now?',
  },
  {
    title: 'Scenario 06 — What Drains Your Student-Founder Battery Fastest?',
    scenario:
      'Running classes and a business at the same time takes serious stamina. Which of these four situations drains your mental battery so fast you want to switch off your phone for three days?',
    prompt: 'Pick the one that exhausts your soul the fastest:',
  },
  {
    title: 'Scenario 07 — Who Irritates You Most in School & Business?',
    scenario:
      'The people who disgust you the fastest across campus and business always reveal your true internal standard.',
    prompt: 'Which character annoys you the fastest?',
  },
  {
    title: "Scenario 08 — The '$10,000/Month Automated Business + First-Class' Reset",
    scenario:
      'Imagine your business systems run smoothly in USD, power/internet are 24/7, and your academics are fully handled. You never have to chase a bad client or fight campus friction again.',
    prompt: 'Which survival habit do you throw in the dustbin immediately?',
  },
];

export function getStudentScenarios(studentType: StudentTrackType): StudentScenario[] {
  const source = studentType === 'student_entrepreneur' ? STUDENT_ENTREPRENEUR_PROMPTS : CAMPUS_PROMPTS;
  return source.map((item, idx) => ({
    id: idx + 1,
    title: item.title,
    scenario: item.scenario,
    prompt: item.prompt,
    isPersonalized: false,
    options: SHARED_OPTIONS[idx],
  }));
}

/**
 * Merges personalized scenarios (from user's own AI, Core backend, or manual edits)
 * onto the base scenarios while strictly preserving the mathematically calibrated
 * DISC Core/Armor/Friction scoring weights for options A–D.
 */
export function resolveActiveScenarios(
  studentType: StudentTrackType,
  customScenarios: PersonalizedScenarioPatch[] = []
): StudentScenario[] {
  const base = getStudentScenarios(studentType);
  if (!Array.isArray(customScenarios) || customScenarios.length === 0) {
    return base;
  }

  return base.map((baseItem, idx) => {
    const patch = customScenarios.find((c) => Number(c.id) === idx + 1) || customScenarios[idx];
    if (!patch || !patch.scenario || !patch.scenario.trim()) {
      return baseItem;
    }

    const mergedOptions = baseItem.options.map((baseOpt, oIdx) => {
      const customOpt = patch.options?.[oIdx];
      if (!customOpt || (!customOpt.headline?.trim() && !customOpt.desc?.trim())) {
        return baseOpt;
      }
      return {
        ...baseOpt,
        headline: customOpt.headline?.trim() || baseOpt.headline,
        desc: customOpt.desc?.trim() || baseOpt.desc,
      };
    });

    return {
      ...baseItem,
      title: patch.title?.trim() || baseItem.title,
      scenario: patch.scenario.trim(),
      prompt: patch.prompt?.trim() || baseItem.prompt,
      isPersonalized: true,
      options: mergedOptions,
    };
  });
}
