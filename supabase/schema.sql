-- ============================================================================
-- CORE STUDENT EXECUTION OS — COMPLETE SUPABASE SCHEMA + RLS + STORAGE
-- Paste this into Supabase SQL Editor and click RUN.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  university text default '',
  department text default '',
  is_student_entrepreneur boolean not null default false,
  bandwidth_mood text not null default 'normal',
  core_colors text not null default '',
  armor_type text not null default '',
  mask_split_pct integer not null default 0,
  friction_score integer not null default 0,
  core_pct_json jsonb not null default '{}'::jsonb,
  armor_pct_json jsonb not null default '{}'::jsonb,
  fit_confirmed boolean,
  action_to_plan_score integer not null default 0,
  ref_code text unique,
  referred_by text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. YEARLY GOALS (4 PILLARS: personal, financial, mental, social)
create table if not exists public.yearly_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pillar text not null check (pillar in ('personal', 'financial', 'mental', 'social')),
  title text not null,
  target_metric text default '',
  is_10x_focus boolean not null default false,
  input_mode text not null default 'research' check (input_mode in ('research', 'user_known')),
  user_strategy_text text default '',
  ten_x_plan_json jsonb not null default '{}'::jsonb,
  sources_json jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active', 'completed', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. TIMETABLES (LOCKED LECTURES, LABS, SLEEP)
create table if not exists public.timetables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_of_week integer not null check (day_of_week between 0 and 6),
  start_time text not null,
  end_time text not null,
  title text not null,
  course_code text default '',
  difficulty integer not null default 3 check (difficulty between 1 and 5),
  block_type text not null default 'locked_lecture' check (block_type in ('locked_lecture', 'locked_sleep', 'locked_other')),
  created_at timestamptz not null default now()
);

-- 4. ACADEMIC ITEMS (COURSE-REP DEADLINES & LECTURE PDFs)
create table if not exists public.academic_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null check (source_type in ('course_rep_text', 'screenshot', 'pdf')),
  course_code text default '',
  item_type text not null check (item_type in ('assignment', 'test', 'exam', 'lecture_note')),
  title text not null,
  due_at timestamptz,
  pdf_storage_path text default '',
  total_pages integer default 0,
  chunks_json jsonb not null default '[]'::jsonb,
  mastery_score integer not null default 0,
  created_at timestamptz not null default now()
);

-- 5. DAILY SCHEDULES & RESCHEDULE TELEMETRY
create table if not exists public.daily_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  schedule_date date not null,
  blocks_json jsonb not null default '[]'::jsonb,
  reschedule_log_json jsonb not null default '[]'::jsonb,
  completion_stats_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(user_id, schedule_date)
);

-- 6. SHARED RESEARCH CACHE (SERVER-MANAGED)
create table if not exists public.research_cache (
  cache_key text primary key,
  goal_summary text not null,
  youtube_sources_json jsonb not null default '[]'::jsonb,
  synthesized_plan_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ENABLE ROW LEVEL SECURITY
alter table public.profiles enable row level security;
alter table public.yearly_goals enable row level security;
alter table public.timetables enable row level security;
alter table public.academic_items enable row level security;
alter table public.daily_schedules enable row level security;
alter table public.research_cache enable row level security;

-- POLICIES: USERS CAN ONLY ACCESS THEIR OWN DATA
create policy "profiles_own_all" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "yearly_goals_own_all" on public.yearly_goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "timetables_own_all" on public.timetables
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "academic_items_own_all" on public.academic_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "daily_schedules_own_all" on public.daily_schedules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Research cache is readable by authenticated users, written by backend service key
create policy "research_cache_read" on public.research_cache
  for select to authenticated using (true);

-- STORAGE BUCKET FOR LECTURE PDFs
insert into storage.buckets (id, name, public)
values ('lecture-pdfs', 'lecture-pdfs', false)
on conflict (id) do nothing;

create policy "lecture_pdfs_own_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'lecture-pdfs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "lecture_pdfs_own_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'lecture-pdfs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "lecture_pdfs_own_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'lecture-pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
