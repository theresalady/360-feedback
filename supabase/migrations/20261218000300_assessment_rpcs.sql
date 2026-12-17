begin;

create function public.employee_sign_in(p_email text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
  target_id uuid;
  profile jsonb;
begin
  if user_id is null or (auth.jwt()->>'is_anonymous') is distinct from 'true' then
    raise exception 'FORBIDDEN';
  end if;

  -- Serialize bindings to avoid races when sessions exchange employee profiles.
  perform pg_advisory_xact_lock(360, 1);

  select e.id into target_id
  from public.employees e
  where lower(e.email::text) = lower(btrim(p_email)) and e.status = 'active'
  for update;
  if not found then raise exception 'NOT_REGISTERED'; end if;

  update public.employees set auth_user_id = null where auth_user_id = user_id and id <> target_id;
  update public.employees set auth_user_id = user_id where id = target_id;

  select jsonb_build_object('id', e.id, 'name', e.name, 'email', e.email, 'position', e.position,
    'department_id', e.department_id, 'department_name', d.name)
  into profile
  from public.employees e join public.departments d on d.id = e.department_id
  where e.id = target_id;
  return profile;
end;
$$;

create function public.save_assessment(p_assignment_id uuid, p_answers jsonb, p_submit boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  employee_id uuid := orbit_private.current_employee_id();
  assignment public.assignments%rowtype;
  period public.assessment_periods%rowtype;
  target_period_id uuid;
  item jsonb;
  question_id uuid;
  question_type text;
  rating_value numeric;
  answer_text text;
  seen_ids uuid[] := '{}';
  answered_ids uuid[] := '{}';
  missing_ids uuid[];
begin
  select a.period_id into target_period_id from public.assignments a
  where a.id = p_assignment_id and a.evaluator_id = employee_id;
  if not found then raise exception 'ASSIGNMENT_NOT_FOUND'; end if;

  -- Use the same lock order as questionnaire publishing.
  select * into period from public.assessment_periods p where p.id = target_period_id for share;

  select * into assignment from public.assignments a
  where a.id = p_assignment_id and a.evaluator_id = employee_id for update;
  if not found or orbit_private.current_employee_id() is distinct from employee_id then
    raise exception 'ASSIGNMENT_NOT_FOUND';
  end if;
  if period.status <> 'active' then raise exception 'PERIOD_NOT_ACTIVE'; end if;
  if assignment.status = 'completed' then raise exception 'ALREADY_SUBMITTED'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array' or p_submit is null then
    raise exception 'INVALID_ANSWER';
  end if;

  -- An exception restores the previous draft if validation or insertion fails.
  delete from public.responses where assignment_id = assignment.id;
  for item in select value from jsonb_array_elements(p_answers) loop
    if jsonb_typeof(item) is distinct from 'object'
      or jsonb_typeof(item->'question_id') is distinct from 'string' then
      raise exception 'INVALID_ANSWER';
    end if;
    begin
      question_id := (item->>'question_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'INVALID_ANSWER';
    end;
    if question_id = any(seen_ids) then raise exception 'INVALID_ANSWER'; end if;
    seen_ids := array_append(seen_ids, question_id);

    select q.type into question_type from public.questions q
    where q.id = question_id and q.version_id = period.questionnaire_version_id;
    if not found then raise exception 'INVALID_ANSWER'; end if;

    if question_type = 'rating' then
      if jsonb_typeof(item->'rating') is distinct from 'number'
        or item->>'text_answer' is not null then raise exception 'INVALID_ANSWER'; end if;
      rating_value := (item->>'rating')::numeric;
      if rating_value not between 1 and 5 or rating_value <> trunc(rating_value) then
        raise exception 'INVALID_ANSWER';
      end if;
      insert into public.responses values (assignment.id, question_id, rating_value::smallint, null);
    else
      if jsonb_typeof(item->'text_answer') is distinct from 'string'
        or item->>'rating' is not null then raise exception 'INVALID_ANSWER'; end if;
      answer_text := item->>'text_answer';
      if char_length(answer_text) > 2000 then raise exception 'INVALID_ANSWER'; end if;
      if answer_text !~ '[^[:space:]]' then continue; end if;
      insert into public.responses values (assignment.id, question_id, null, answer_text);
    end if;
    answered_ids := array_append(answered_ids, question_id);
  end loop;

  if p_submit then
    select array_agg(q.id order by q.position) into missing_ids from public.questions q
    where q.version_id = period.questionnaire_version_id and not (q.id = any(answered_ids));
    if missing_ids is not null then
      raise exception 'INCOMPLETE_ANSWERS'
        using detail = jsonb_build_object('missing_question_ids', missing_ids)::text;
    end if;
  end if;

  update public.assignments
  set status = case when p_submit then 'completed' else 'in_progress' end,
    started_at = coalesce(started_at, now()),
    submitted_at = case when p_submit then now() end
  where id = assignment.id returning * into assignment;

  return jsonb_build_object('status', assignment.status, 'submitted_at', assignment.submitted_at,
    'answered_count', cardinality(answered_ids));
end;
$$;

create function public.reopen_assessment(p_assignment_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare current_status text;
begin
  if not orbit_private.is_hr_admin() then raise exception 'FORBIDDEN'; end if;
  select status into current_status from public.assignments where id = p_assignment_id for update;
  if not found then raise exception 'ASSIGNMENT_NOT_FOUND'; end if;
  if current_status <> 'completed' then raise exception 'NOT_SUBMITTED'; end if;
  update public.assignments set status = 'in_progress', submitted_at = null, reopened_at = now()
  where id = p_assignment_id;
end;
$$;

create function public.publish_questionnaire(p_title text, p_change_note text, p_questions jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  previous public.questionnaire_versions%rowtype;
  published public.questionnaire_versions%rowtype;
  question jsonb;
  question_position integer := 0;
begin
  if not orbit_private.is_hr() then raise exception 'FORBIDDEN'; end if;

  if coalesce(btrim(p_title), '') = '' or jsonb_typeof(p_questions) is distinct from 'array' then
    raise exception 'INVALID_QUESTION';
  end if;
  if jsonb_array_length(p_questions) not between 1 and 32767 then raise exception 'INVALID_QUESTION'; end if;

  perform pg_advisory_xact_lock(360, 8);
  perform 1 from public.assessment_periods order by id for update;
  select * into strict previous from public.questionnaire_versions order by version desc limit 1;
  insert into public.questionnaire_versions (version, title, change_note, scale)
  values (previous.version + 1, btrim(p_title), coalesce(p_change_note, ''), previous.scale)
  returning * into published;

  for question in select value from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(question) is distinct from 'object'
      or coalesce(question->>'type', '') not in ('rating', 'text')
      or jsonb_typeof(question->'title') is distinct from 'string'
      or jsonb_typeof(question->'description') is distinct from 'string'
      or (question ? 'short_title' and jsonb_typeof(question->'short_title') not in ('string', 'null'))
      or coalesce(btrim(question->>'title'), '') = ''
      or coalesce(btrim(question->>'description'), '') = '' then
      raise exception 'INVALID_QUESTION';
    end if;
    if question ? 'behavioral_examples' then
      if jsonb_typeof(question->'behavioral_examples') is distinct from 'array' then
        raise exception 'INVALID_QUESTION';
      end if;
      if exists (
        select 1 from jsonb_array_elements(question->'behavioral_examples') example
        where jsonb_typeof(example) <> 'string'
      ) then raise exception 'INVALID_QUESTION'; end if;
    end if;

    question_position := question_position + 1;
    insert into public.questions (version_id, position, type, title, short_title, description, behavioral_examples)
    values (published.id, question_position, question->>'type', question->>'title',
      question->>'short_title', question->>'description',
      array(select jsonb_array_elements_text(coalesce(question->'behavioral_examples', '[]'::jsonb))));
  end loop;

  update public.assessment_periods p set questionnaire_version_id = published.id
  where not exists (
    select 1 from public.assignments a where a.period_id = p.id
      and (a.started_at is not null or a.status <> 'not_started')
  );

  return to_jsonb(published);
end;
$$;

revoke execute on function public.employee_sign_in(text), public.save_assessment(uuid, jsonb, boolean),
  public.reopen_assessment(uuid), public.publish_questionnaire(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.employee_sign_in(text), public.save_assessment(uuid, jsonb, boolean),
  public.reopen_assessment(uuid), public.publish_questionnaire(text, text, jsonb) to authenticated;

commit;
