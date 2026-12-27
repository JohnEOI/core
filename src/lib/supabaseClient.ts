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

export async function syncProfileToSupabase(userId: string, state: CoreAppState): Promise<void> {
  if (!supabase || !state.result) return;
  const { error } = await supabase.from('profiles').upsert({
    id: userId,
    name: state.profile.name,
    university: state.profile.university,
    department: state.profile.department,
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
  if (error) {
    throw new Error(`Profile sync failed: ${error.message}`);
  }
}

export async function syncTodayScheduleToSupabase(userId: string, state: CoreAppState): Promise<void> {
  if (!supabase) return;
  const doneCount = state.todayBlocks.filter((b) => b.done).length;
  const { error } = await supabase.from('daily_schedules').upsert(
    {
      user_id: userId,
      schedule_date: state.todayDate,
      blocks_json: state.todayBlocks,
      reschedule_log_json: state.rescheduleLog,
      completion_stats_json: {
        total: state.todayBlocks.length,
        completed: doneCount,
      },
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,schedule_date' }
  );
  if (error) {
    throw new Error(`Daily schedule sync failed: ${error.message}`);
  }
}
