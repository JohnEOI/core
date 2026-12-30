import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CoreAppState } from '../types/core';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export type CloudSyncState = 'idle' | 'synced' | 'offline_or_paused';

export async function syncFullStateToSupabase(
  userId: string,
  state: CoreAppState
): Promise<CloudSyncState> {
  if (!supabase || !userId || userId.startsWith('local_')) return 'idle';

  try {
    // 1. Profile (if diagnostic completed)
    if (state.result) {
      const { error } = await supabase.from('profiles').upsert({
        id: userId,
        name: state.profile.name,
        university: state.profile.university || state.aiMemory?.universityAndDept || '',
        department: state.profile.department || state.aiMemory?.academicLevel || '',
        is_student_entrepreneur: state.profile.studentType === 'student_entrepreneur',
        bandwidth_mood: state.profile.mood,
        core_colors: state.result.coreLabel,
        armor_type: state.result.armorLabel,
        mask_split_pct: state.result.maskSplitPct,
        friction_score: state.result.frictionScore,
        core_pct_json: state.result.corePct,
        armor_pct_json: state.result.armorPct,
        fit_confirmed: state.result.fitConfirmed,
        action_to_plan_score: state.profile.actionToPlanScore,
        ref_code: state.profile.refCode,
        referred_by: state.profile.referredBy,
        updated_at: new Date().toISOString(),
      });
      if (error) return 'offline_or_paused';
    }

    // 2. Daily Schedule (also stores full snapshot inside completion_stats_json for zero-loss restore!)
    const doneCount = state.todayBlocks.filter((b) => b.done).length;
    const { error: schedErr } = await supabase.from('daily_schedules').upsert(
      {
        user_id: userId,
        schedule_date: state.todayDate,
        blocks_json: state.todayBlocks,
        reschedule_log_json: state.rescheduleLog,
        completion_stats_json: {
          total: state.todayBlocks.length,
          completed: doneCount,
          overflowBlocks: state.overflowBlocks,
          dailyHistory: state.dailyHistory.slice(0, 45),
          aiMemory: state.aiMemory,
          customScenarios: state.customScenarios,
          preferredFocusWindow: state.preferredFocusWindow,
          sleepTime: state.sleepTime,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,schedule_date' }
    );
    if (schedErr) return 'offline_or_paused';

    // 3. Yearly Goals (replace user's goals cleanly so edits & deletions persist)
    if (state.goals.length > 0) {
      await supabase.from('yearly_goals').delete().eq('user_id', userId);
      await supabase.from('yearly_goals').insert(
        state.goals.map((g) => ({
          user_id: userId,
          pillar: g.pillar,
          title: g.title,
          target_metric: g.targetMetric,
          is_10x_focus: g.is10xFocus,
          input_mode: g.inputMode,
          user_strategy_text: g.userStrategyText,
          ten_x_plan_json: g.plan || {},
          sources_json: g.youtubeSources || [],
          status: g.status,
          updated_at: new Date().toISOString(),
        }))
      );
    }

    // 4. Timetables
    if (state.timetable.length > 0) {
      await supabase.from('timetables').delete().eq('user_id', userId);
      await supabase.from('timetables').insert(
        state.timetable.map((t) => ({
          user_id: userId,
          day_of_week: t.dayOfWeek,
          start_time: t.startTime,
          end_time: t.endTime,
          title: t.title,
          course_code: t.courseCode,
          difficulty: t.difficulty,
          block_type: t.blockType,
        }))
      );
    }

    return 'synced';
  } catch {
    return 'offline_or_paused';
  }
}

export async function syncProfileToSupabase(userId: string, state: CoreAppState): Promise<void> {
  await syncFullStateToSupabase(userId, state);
}

export async function syncTodayScheduleToSupabase(userId: string, state: CoreAppState): Promise<void> {
  await syncFullStateToSupabase(userId, state);
}
