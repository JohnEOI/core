import {
  AcademicItem,
  CoreAppState,
  DailyHistoryEntry,
  FocusWindowPref,
  ScheduleBlock,
  TimetableSlot,
  YearlyGoal,
} from '../types/core';

/**
 * Converts "HH:MM" into minutes from 00:00 of the current study day.
 * Post-midnight hours (00:00 - 04:59) are treated as 24:00 - 28:59 (1440 - 1739 mins)
 * when `treatEarlyAsPostMidnight` is true (e.g., sleep cutoffs like 01:00 AM).
 */
export function timeToStudyMins(hhmm: string, treatEarlyAsPostMidnight = false): number {
  const parts = String(hhmm || '08:00').split(':');
  const h = Math.max(0, Math.min(23, Number(parts[0]) || 0));
  const m = Math.max(0, Math.min(59, Number(parts[1]) || 0));
  const mins = h * 60 + m;
  if (treatEarlyAsPostMidnight && h < 5) {
    return mins + 1440;
  }
  return mins;
}

export function studyMinsToTime(totalMins: number): string {
  const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sortBlocksChronologically(blocks: ScheduleBlock[]): ScheduleBlock[] {
  return blocks
    .slice()
    .sort((a, b) => timeToStudyMins(a.start, true) - timeToStudyMins(b.start, true));
}

export function blockDurationMins(block: ScheduleBlock): number {
  if (block.durationMins && block.durationMins > 0) return block.durationMins;
  const s = timeToStudyMins(block.start, true);
  let e = timeToStudyMins(block.end, true);
  if (e <= s) e = s + 40;
  return Math.max(15, Math.min(240, e - s));
}

export function hasOverlapWithAny(
  startMin: number,
  endMin: number,
  blocks: ScheduleBlock[],
  ignoreId?: string
): boolean {
  return blocks.some((b) => {
    if (ignoreId && b.id === ignoreId) return false;
    const bs = timeToStudyMins(b.start, true);
    let be = timeToStudyMins(b.end, true);
    if (be <= bs) be = bs + 30;
    return startMin < be && endMin > bs;
  });
}

function getPreferredSearchRanges(
  pref: FocusWindowPref,
  dayStartMin: number,
  sleepMin: number
): [number, number][] {
  const clamp = (v: number) => Math.max(dayStartMin, Math.min(sleepMin, v));
  const morning: [number, number] = [clamp(360), clamp(720)];    // 06:00 - 12:00
  const afternoon: [number, number] = [clamp(720), clamp(1020)]; // 12:00 - 17:00
  const evening: [number, number] = [clamp(1020), sleepMin];     // 17:00 - sleep

  if (pref === 'morning') return [morning, afternoon, evening];
  if (pref === 'afternoon') return [afternoon, evening, morning];
  if (pref === 'evening') return [evening, afternoon, morning];
  return [
    [dayStartMin, sleepMin],
  ];
}

/**
 * Finds the next conflict-free gap for a task of `durationMins`.
 * Respects preferred focus window, locked lectures, existing blocks, and post-midnight sleep cutoffs.
 * Returns null if the day is completely full (so caller can place task in overflow tray instead of stacking).
 */
export function findOpenSlotForTask(params: {
  existingBlocks: ScheduleBlock[];
  durationMins: number;
  sleepTime: string;
  preferredWindow: FocusWindowPref;
  minStartMin?: number;
  bufferMins?: number;
}): { start: string; end: string } | null {
  const {
    existingBlocks,
    durationMins,
    sleepTime,
    preferredWindow,
    minStartMin = 390, // 06:30 default earliest study slot
    bufferMins = 10,
  } = params;

  const sleepMin = Math.max(1260, timeToStudyMins(sleepTime || '23:00', true)); // at least 21:00
  const dur = Math.max(15, Math.min(180, durationMins || 40));

  const occupied = existingBlocks
    .map((b) => {
      const s = timeToStudyMins(b.start, true);
      let e = timeToStudyMins(b.end, true);
      if (e <= s) e = s + 30;
      return { start: s, end: e };
    })
    .sort((a, b) => a.start - b.start);

  const ranges = getPreferredSearchRanges(preferredWindow, minStartMin, sleepMin);

  // Try first with breathing buffer, then tight fit (0 buffer) before giving up
  for (const buf of [bufferMins, 0]) {
    for (const [winStart, winEnd] of ranges) {
      if (winEnd - winStart < dur) continue;
      let cursor = Math.ceil(winStart / 5) * 5;

      for (const occ of occupied) {
        if (occ.end <= cursor) continue;
        if (occ.start >= winEnd) break;
        const availableEnd = Math.min(occ.start - buf, winEnd);
        if (availableEnd - cursor >= dur) {
          return {
            start: studyMinsToTime(cursor),
            end: studyMinsToTime(cursor + dur),
          };
        }
        cursor = Math.max(cursor, Math.ceil((occ.end + buf) / 5) * 5);
      }

      if (winEnd - cursor >= dur) {
        return {
          start: studyMinsToTime(cursor),
          end: studyMinsToTime(cursor + dur),
        };
      }
    }
  }

  return null;
}

/**
 * Safely slots one or more new flexible tasks into Today without EVER producing duplicate or overlapping times.
 * Tasks that genuinely don't fit before sleepTime are returned in `overflow` ("Fits Tomorrow / Unscheduled").
 */
export function slotTasksIntoToday(params: {
  currentBlocks: ScheduleBlock[];
  currentOverflow: ScheduleBlock[];
  incomingTasks: Omit<ScheduleBlock, 'start' | 'end'>[];
  sleepTime: string;
  preferredWindow: FocusWindowPref;
  respectCurrentTime?: boolean;
}): {
  todayBlocks: ScheduleBlock[];
  overflowBlocks: ScheduleBlock[];
  slottedCount: number;
  overflowCount: number;
} {
  const {
    currentBlocks,
    currentOverflow,
    incomingTasks,
    sleepTime,
    preferredWindow,
    respectCurrentTime = false,
  } = params;

  const nextToday = currentBlocks.slice();
  const nextOverflow = currentOverflow.slice();
  let slottedCount = 0;
  let overflowCount = 0;

  let minStart = 390; // 06:30
  if (respectCurrentTime) {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    minStart = Math.max(390, Math.ceil((nowMins + 10) / 5) * 5);
  }

  for (const task of incomingTasks) {
    // Avoid duplicating exact same title already on today
    const alreadyExists =
      nextToday.some((b) => b.title === task.title) ||
      nextOverflow.some((b) => b.title === task.title);
    if (alreadyExists) continue;

    const dur = Math.max(15, Math.min(180, task.durationMins || 40));
    const slot = findOpenSlotForTask({
      existingBlocks: nextToday,
      durationMins: dur,
      sleepTime,
      preferredWindow,
      minStartMin: minStart,
    });

    if (slot) {
      nextToday.push({
        ...task,
        start: slot.start,
        end: slot.end,
        durationMins: dur,
      });
      slottedCount += 1;
    } else {
      nextOverflow.push({
        ...task,
        start: '--:--',
        end: '--:--',
        durationMins: dur,
      });
      overflowCount += 1;
    }
  }

  return {
    todayBlocks: sortBlocksChronologically(nextToday),
    overflowBlocks: nextOverflow,
    slottedCount,
    overflowCount,
  };
}

/**
 * Builds a fresh conflict-free Today timeline from:
 * 1) Today's locked lectures from `timetable`
 * 2) Imminent academic deadlines (within 72h)
 * 3) Repeating drivers scheduled for today's dayOfWeek across active yearly goals (10X goals prioritized first!)
 */
export function buildDailySchedule(params: {
  timetable: TimetableSlot[];
  goals: YearlyGoal[];
  academicItems: AcademicItem[];
  sleepTime: string;
  preferredWindow: FocusWindowPref;
  dayOfWeek?: number;
  carryOverBlocks?: ScheduleBlock[];
}): { todayBlocks: ScheduleBlock[]; overflowBlocks: ScheduleBlock[] } {
  const {
    timetable,
    goals,
    academicItems,
    sleepTime,
    preferredWindow,
    dayOfWeek = new Date().getDay(),
    carryOverBlocks = [],
  } = params;

  // 1. Locked Lectures for today
  const lockedLectures: ScheduleBlock[] = timetable
    .filter((t) => t.dayOfWeek === dayOfWeek)
    .sort((a, b) => timeToStudyMins(a.startTime) - timeToStudyMins(b.startTime))
    .map((t) => ({
      id: `blk_tt_${t.id}_${dayOfWeek}`,
      start: t.startTime,
      end: t.endTime,
      title: `[${t.courseCode}] ${t.title}`,
      category: 'locked_lecture',
      locked: true,
      done: false,
      alarmRecommended: true,
    }));

  const incoming: Omit<ScheduleBlock, 'start' | 'end'>[] = [];

  // 2. Carried-over imminent deadline blocks
  carryOverBlocks.forEach((b) => {
    incoming.push({
      ...b,
      id: `blk_carry_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      done: false,
      locked: false,
    });
  });

  // 3. Imminent Academic Deadlines (within 72h)
  const nowMs = Date.now();
  const in72hMs = nowMs + 72 * 3600_000;
  academicItems
    .filter((item) => item.itemType !== 'lecture_note' && item.dueAtIso)
    .forEach((item) => {
      const dueMs = new Date(item.dueAtIso!).getTime();
      if (!Number.isNaN(dueMs) && dueMs >= nowMs && dueMs <= in72hMs) {
        incoming.push({
          id: `blk_due_${item.id}`,
          title: `[DUE SOON • ${item.courseCode}] Prep: ${item.title}`,
          category: 'deadline',
          locked: false,
          done: false,
          durationMins: 45,
          alarmRecommended: true,
          dueAtIso: item.dueAtIso || undefined,
          twoMinFallback: `Open requirements for ${item.title} and finish the first bullet.`,
        });
      }
    });

  // 4. Active Yearly Goals — 10X goals prioritized before Steady goals
  const sortedGoals = goals
    .filter((g) => g.status === 'active' && g.plan)
    .slice()
    .sort((a, b) => Number(b.is10xFocus) - Number(a.is10xFocus));

  sortedGoals.forEach((g) => {
    const plan = g.plan!;
    if (plan.repeating_drivers && plan.repeating_drivers.length > 0) {
      const todaysDrivers = plan.repeating_drivers.filter(
        (d) => !Array.isArray(d.days) || d.days.length === 0 || d.days.includes(dayOfWeek)
      );
      todaysDrivers.slice(0, g.is10xFocus ? 2 : 1).forEach((drv) => {
        incoming.push({
          id: `blk_drv_${g.id}_${drv.id}_${dayOfWeek}`,
          title: `[${g.pillar.toUpperCase()}${g.is10xFocus ? ' 10X' : ''}] ${drv.action}`,
          category: g.is10xFocus ? '10x_focus' : 'maintenance',
          locked: false,
          done: false,
          durationMins: drv.duration_mins || (g.is10xFocus ? 45 : 25),
          alarmRecommended: g.is10xFocus,
          linkedGoalId: g.id,
          twoMinFallback: drv.two_min_fallback,
        });
      });
    } else if (plan.daily_instructions && plan.daily_instructions.length > 0) {
      const step =
        plan.daily_instructions[
          Math.min(Math.max(0, (g.currentDay || 1) - 1), plan.daily_instructions.length - 1)
        ];
      incoming.push({
        id: `blk_leg_${g.id}_d${step.day}`,
        title: `[${g.pillar.toUpperCase()}${g.is10xFocus ? ' 10X' : ''}] ${step.action}`,
        category: g.is10xFocus ? '10x_focus' : 'maintenance',
        locked: false,
        done: false,
        durationMins: step.duration_mins || 40,
        alarmRecommended: g.is10xFocus,
        linkedGoalId: g.id,
        twoMinFallback: step.two_min_fallback,
      });
    }
  });

  const result = slotTasksIntoToday({
    currentBlocks: lockedLectures,
    currentOverflow: [],
    incomingTasks: incoming,
    sleepTime,
    preferredWindow,
    respectCurrentTime: false,
  });

  return {
    todayBlocks: result.todayBlocks,
    overflowBlocks: result.overflowBlocks,
  };
}

/**
 * Automatic Midnight Day Rollover:
 * When the local calendar date changes, archives yesterday's completion rate into `dailyHistory`,
 * carries over unfinished deadlines, and generates a fresh conflict-free schedule for today.
 */
export function runMidnightRolloverIfNeeded(
  state: CoreAppState,
  currentLocalDate: string
): CoreAppState {
  if (!state.todayDate || state.todayDate === currentLocalDate) {
    return state;
  }

  const nextHistory: DailyHistoryEntry[] = [...(state.dailyHistory || [])];
  if (state.todayBlocks.length > 0) {
    const completed = state.todayBlocks.filter((b) => b.done).length;
    const pct = Math.round((completed / state.todayBlocks.length) * 100);
    const existsIdx = nextHistory.findIndex((h) => h.date === state.todayDate);
    const entry: DailyHistoryEntry = {
      date: state.todayDate,
      totalBlocks: state.todayBlocks.length,
      completedBlocks: completed,
      completionPct: pct,
    };
    if (existsIdx >= 0) nextHistory[existsIdx] = entry;
    else nextHistory.unshift(entry);
  }

  const unfinishedDeadlines = state.todayBlocks.filter(
    (b) => !b.done && b.category === 'deadline'
  );

  const built = buildDailySchedule({
    timetable: state.timetable,
    goals: state.goals,
    academicItems: state.academicItems,
    sleepTime: state.sleepTime,
    preferredWindow: state.preferredFocusWindow || 'evening',
    carryOverBlocks: unfinishedDeadlines,
  });

  return {
    ...state,
    todayDate: currentLocalDate,
    todayBlocks: built.todayBlocks,
    overflowBlocks: built.overflowBlocks,
    dailyHistory: nextHistory.slice(0, 90),
    rescheduleLog: [],
  };
}

export function calculateStreakDays(history: DailyHistoryEntry[], todayBlocks: ScheduleBlock[]): number {
  let streak = 0;
  const todayDone = todayBlocks.filter((b) => b.done).length;
  if (todayDone > 0) streak += 1;

  const sorted = (history || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  for (const h of sorted) {
    if (h.completedBlocks > 0) streak += 1;
    else break;
  }
  return streak;
}

export function calculateGoalYearlyProgressPct(goal: YearlyGoal): number {
  if (goal.status === 'completed') return 100;
  if (!goal.plan) return 0;

  const qList = goal.plan.quarterly_milestones || [];
  const sprintList = goal.plan.current_month_sprint?.checkpoints || [];
  const qDone = qList.filter((q) => q.done).length;
  const sDone = sprintList.filter((s) => s.done).length;

  let pct = 0;
  if (qList.length > 0) {
    pct += (qDone / qList.length) * 65;
  }
  if (sprintList.length > 0) {
    pct += (sDone / sprintList.length) * 20;
  }
  const driverBonus = Math.min(15, (goal.completedDriversCount || 0) * 1.5);
  pct += driverBonus;

  return Math.min(100, Math.round(pct));
}
