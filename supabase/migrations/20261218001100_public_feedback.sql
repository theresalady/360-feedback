begin;

create table public.public_feedback_responses (
  id uuid primary key,
  questionnaire_version_id uuid not null references public.questionnaire_versions on delete restrict,
  email text not null,
  answers jsonb not null,
  submitted_at timestamptz not null default now()
);

alter table public.public_feedback_responses enable row level security;
revoke all on table public.public_feedback_responses from public, anon, authenticated;
grant select on table public.public_feedback_responses to authenticated;

create policy public_feedback_admin_read on public.public_feedback_responses
  for select to authenticated
  using (exists (
    select 1 from public.hr_users where auth_user_id = (select auth.uid()) and role = 'hr_admin'
  ));

create function public.get_public_questionnaire() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', v.id,
    'title', v.title,
    'scale', v.scale,
    'questions', (
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'type', q.type, 'title', q.title, 'description', q.description,
        'behavioralExamples', q.behavioral_examples, 'required', true
      ) order by q.position)
      from public.questions q where q.version_id = v.id
    )
  )
  from public.questionnaire_versions v
  order by v.version desc limit 1;
$$;

create function public.submit_public_feedback(
  p_submission_id uuid, p_questionnaire_version_id uuid, p_email text, p_answers jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  email_address text := btrim(p_email);
  current_version_id uuid;
  question_count integer;
begin
  if email_address is null or char_length(email_address) > 254
    or email_address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'INVALID_EMAIL';
  end if;
  if p_submission_id is null or jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'INVALID_ANSWER';
  end if;

  -- Serialize with publishing so validation and insertion use the same version.
  perform pg_advisory_xact_lock_shared(360, 8);
  select id into current_version_id from public.questionnaire_versions order by version desc limit 1;
  if current_version_id is null or p_questionnaire_version_id is distinct from current_version_id then
    raise exception 'QUESTIONNAIRE_CHANGED';
  end if;

  select count(*) into question_count from public.questions q where q.version_id = current_version_id;
  if question_count = 0 or (select count(*) from jsonb_object_keys(p_answers)) <> question_count
    or exists (
      select 1 from public.questions q
      cross join lateral (select p_answers->(q.id::text) as value) answer
      where q.version_id = current_version_id and (
        answer.value is null
        or (q.type = 'rating' and answer.value not in ('1', '2', '3', '4', '5'))
        or (q.type = 'text' and (
          jsonb_typeof(answer.value) is distinct from 'string'
          or char_length(p_answers->>(q.id::text)) > 2000
          or p_answers->>(q.id::text) !~ '[^[:space:]]'
        ))
      )
    ) then
    raise exception 'INVALID_ANSWER';
  end if;

  insert into public.public_feedback_responses (id, questionnaire_version_id, email, answers)
  values (p_submission_id, current_version_id, email_address, p_answers)
  on conflict (id) do nothing;
end;
$$;

revoke execute on function public.get_public_questionnaire(),
  public.submit_public_feedback(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.get_public_questionnaire(),
  public.submit_public_feedback(uuid, uuid, text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
