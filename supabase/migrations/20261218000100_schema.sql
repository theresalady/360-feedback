begin;

create schema if not exists extensions;
create extension if not exists citext with schema extensions;
create schema orbit_private;
revoke all on schema orbit_private from public, anon, authenticated;

-- Resolve citext even if the extension is already installed in public.
set local search_path = public, extensions, pg_catalog;

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) >= 2),
  email citext not null unique,
  position text not null,
  department_id uuid not null references public.departments on delete restrict,
  is_leader boolean not null default false,
  status text not null default 'active' check (status in ('active', 'inactive')),
  auth_user_id uuid unique references auth.users on delete set null
);
create index employees_department_idx on public.employees (department_id);

create table public.hr_users (
  auth_user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('hr_admin', 'hr_viewer'))
);

create table public.questionnaire_versions (
  id uuid primary key default gen_random_uuid(),
  version integer not null unique check (version >= 1),
  title text not null,
  published_at timestamptz not null default now(),
  change_note text not null default '',
  scale jsonb not null
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.questionnaire_versions on delete cascade,
  position smallint not null check (position >= 1),
  type text not null check (type in ('rating', 'text')),
  title text not null,
  short_title text,
  description text not null,
  behavioral_examples text[] not null default '{}',
  unique (version_id, position)
);

create table public.assessment_periods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date not null,
  deadline date not null check (deadline >= start_date),
  status text not null check (status in ('active', 'closed')),
  questionnaire_version_id uuid not null references public.questionnaire_versions on delete restrict
);
create unique index assessment_periods_active_idx on public.assessment_periods (status) where status = 'active';
create index assessment_periods_questionnaire_idx on public.assessment_periods (questionnaire_version_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.assessment_periods on delete restrict,
  evaluator_id uuid not null references public.employees on delete restrict,
  evaluatee_id uuid not null references public.employees on delete restrict,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  started_at timestamptz,
  submitted_at timestamptz,
  reopened_at timestamptz,
  unique (period_id, evaluator_id, evaluatee_id),
  check (evaluator_id <> evaluatee_id),
  check ((status = 'completed') = (submitted_at is not null))
);
create index assignments_evaluator_idx on public.assignments (evaluator_id);
create index assignments_evaluatee_status_idx on public.assignments (evaluatee_id, status);
create index assignments_period_status_idx on public.assignments (period_id, status);

create table public.responses (
  assignment_id uuid references public.assignments on delete cascade,
  question_id uuid references public.questions on delete restrict,
  rating smallint check (rating between 1 and 5),
  text_answer text check (char_length(text_answer) <= 2000),
  primary key (assignment_id, question_id),
  check ((rating is null) <> (text_answer is null))
);
create index responses_question_idx on public.responses (question_id);

create table public.app_settings (
  id boolean primary key default true check (id),
  min_response_threshold smallint not null default 3 check (min_response_threshold between 1 and 20)
);

-- Enable RLS and remove Supabase project defaults before any API grants.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'departments', 'employees', 'hr_users', 'questionnaire_versions', 'questions',
    'assessment_periods', 'assignments', 'responses', 'app_settings'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
  end loop;
end;
$$;

commit;
