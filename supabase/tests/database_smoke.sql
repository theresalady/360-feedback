-- SQL Editor, as postgres, on a disposable project after seed.sql.
-- Temporary Auth fixtures and all test mutations are rolled back.
begin;

do $$
begin
  if not exists (
    select 1 from public.employees
    where id = '36000000-0000-4000-8000-000000002002'
      and lower(email::text) = 'rafi@example.test' and status = 'active'
  ) or not exists (
    select 1 from public.assessment_periods
    where id = '36000000-0000-4000-8000-000000003000' and status = 'active'
  ) then
    raise exception 'Missing or modified demo data for database_smoke.sql'
      using hint = 'On an empty disposable project with all migrations applied, run supabase/seed.sql before this smoke test.';
  end if;
end;
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at) values
  ('36000000-0000-4000-8000-000000004001', 'rafi@example.test', false, now()),
  ('36000000-0000-4000-8000-000000004002', 'orbit-viewer@example.test', false, now()),
  ('36000000-0000-4000-8000-000000004003', 'orbit-admin@example.test', false, now()),
  ('36000000-0000-4000-8000-000000004004', 'dina@example.test', false, now()),
  ('36000000-0000-4000-8000-000000004005', 'bayu@example.test', false, now()),
  ('36000000-0000-4000-8000-000000004006', 'sari@example.test', false, null),
  ('36000000-0000-4000-8000-000000004007', null, true, null);
insert into public.hr_users values
  ('36000000-0000-4000-8000-000000004002', 'hr_viewer'),
  ('36000000-0000-4000-8000-000000004003', 'hr_admin');
insert into public.public_feedback_responses (id, questionnaire_version_id, email, answers)
values ('36000000-0000-4000-8000-000000005001', '36000000-0000-4000-8000-000000000100',
  'form@example.test', '{}');

set local role anon;
do $$
begin
  assert not has_table_privilege('public.assignments', 'select');
  assert not has_table_privilege('public.responses', 'select');
  assert not has_table_privilege('public.public_feedback_responses', 'select');
  assert not has_table_privilege('public.public_feedback_responses', 'insert');
  assert not has_function_privilege('public.results_overview(uuid)', 'execute');
  assert not has_function_privilege('public.employee_sign_in(text)', 'execute');
  assert not has_function_privilege('public.import_feedback_assignments(jsonb)', 'execute');
  assert not has_function_privilege('public.import_feedback_mapping(jsonb,jsonb)', 'execute');
  assert not has_function_privilege('public.get_public_questionnaire()', 'execute');
  assert not has_function_privilege('public.submit_public_feedback(uuid,uuid,text,jsonb)', 'execute');
  assert not has_function_privilege('public.save_assessment(uuid,jsonb,boolean)', 'execute');
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004007","email":"rafi@example.test","role":"authenticated","is_anonymous":true}', true);
do $$ begin
  assert orbit_private.current_employee_id() is null;
  assert not has_function_privilege('public.employee_sign_in(text)', 'execute'),
    'Verified employee sign-in migration must revoke the legacy employee_sign_in RPC.';
  assert (select count(*) = 0 from public.public_feedback_responses);
end $$;

select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004005","role":"authenticated","is_anonymous":false}', true);
do $$ begin
  assert orbit_private.current_employee_id() is null;
end $$;

select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004006","role":"authenticated","is_anonymous":false}', true);
do $$ begin
  assert orbit_private.current_employee_id() is null;
end $$;

select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004001","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  assert orbit_private.current_employee_id() = '36000000-0000-4000-8000-000000002002',
    'Verified Rafi fixture did not resolve to the active Rafi employee.';
  assert not has_function_privilege('public.submit_public_feedback(uuid,uuid,text,jsonb)', 'execute');
  assert (select count(*) = 0 from public.public_feedback_responses);
  assert (select count(*) = 2 from public.assignment_overview);
  assert (select answered_count = 2 from public.assignment_overview
    where assignment_id = '36000000-0000-4000-8000-000000003106');
  assert (select count(*) = 12 from public.responses);
  assert not has_column_privilege('public.employees', 'auth_user_id', 'select');
  begin
    perform public.results_overview();
    raise exception 'Employee accessed results';
  exception when raise_exception then
    if sqlerrm <> 'FORBIDDEN' then raise; end if;
  end;
  begin
    perform public.save_assessment('36000000-0000-4000-8000-000000003101', '[]', false);
    raise exception 'Employee wrote another employee assessment';
  exception when raise_exception then
    if sqlerrm <> 'ASSIGNMENT_NOT_FOUND' then raise; end if;
  end;
  begin
    perform public.save_assessment('36000000-0000-4000-8000-000000003106', '[]', true);
    raise exception 'Incomplete assessment was submitted';
  exception when raise_exception then
    if sqlerrm <> 'INCOMPLETE_ANSWERS' then raise; end if;
  end;
  assert (select count(*) = 12 from public.responses), 'Failed submit removed existing answers';
  begin
    perform public.save_assessment('36000000-0000-4000-8000-000000003106',
      '[{"question_id":"36000000-0000-4000-8000-000000000003","rating":3.5}]', false);
    raise exception 'Fractional rating was accepted';
  exception when raise_exception then
    if sqlerrm <> 'INVALID_ANSWER' then raise; end if;
  end;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004002","role":"authenticated","is_anonymous":false}', true);
do $$
declare
  overview jsonb;
  visible_report jsonb;
  single_response_report jsonb;
  version jsonb;
begin
  assert (select count(*) = 7 and sum(answered_count) = 0 from public.assignment_overview);
  assert (select count(*) = 0 from public.responses);
  assert (select role = 'hr_viewer' from public.hr_users);
  overview := public.results_overview();
  assert (overview->>'responses')::int = 4;
  assert jsonb_array_length(overview->'competencies') = 7;
  assert (overview->'competencies'->0->>'count')::int = 4;
  assert jsonb_array_length(public.results_overview('36000000-0000-4000-8000-000000001002')->'departments') = 2;
  assert (public.results_overview('36000000-0000-4000-8000-000000001002')->>'responses')::int = 1;
  visible_report := public.results_leader_detail('36000000-0000-4000-8000-000000002006');
  single_response_report := public.results_leader_detail('36000000-0000-4000-8000-000000002007');
  assert visible_report->'org_overall' = overview->'overall';
  assert visible_report->'hidden' = 'false'::jsonb;
  assert jsonb_array_length(visible_report->'comments') = 3;
  assert single_response_report->'hidden' = 'false'::jsonb and single_response_report->'overall' = '2'::jsonb;
  assert jsonb_array_length(single_response_report->'comments'->0->'items') = 1;
  assert jsonb_array_length(public.results_leaders()) = 2;
  begin
    perform public.reopen_assessment('36000000-0000-4000-8000-000000003101');
    raise exception 'Viewer reopened assignment';
  exception when raise_exception then
    if sqlerrm <> 'FORBIDDEN' then raise; end if;
  end;

  version := public.publish_questionnaire('Test version', 'Rollback at end',
    '[{"type":"text","title":"Test question","description":"Test wording","behavioral_examples":["Example"]}]');
  assert (version->>'version')::int = 2;
  assert (select questionnaire_version_id = '36000000-0000-4000-8000-000000000100' from public.assessment_periods);
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004003","role":"authenticated","is_anonymous":false}', true);
do $$
begin
  assert to_regprocedure('public.results_raw_responses(uuid)') is null,
    'Anonymous feedback reports migration must remove the legacy raw responses RPC.';
  assert (select count(*) = 0 from public.responses);
  perform public.reopen_assessment('36000000-0000-4000-8000-000000003101');
  assert (public.results_overview()->>'responses')::int = 3;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004004","role":"authenticated","is_anonymous":false}', true);
do $$
declare answers jsonb;
begin
  assert (select answered_count = 10 and reopened_at is not null from public.assignment_overview
    where assignment_id = '36000000-0000-4000-8000-000000003101');
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'question_id', question_id, 'rating', rating, 'text_answer', text_answer))) into answers
  from public.responses where assignment_id = '36000000-0000-4000-8000-000000003101';
  assert public.save_assessment('36000000-0000-4000-8000-000000003101', answers, true)->>'status' = 'completed';
  begin
    perform public.save_assessment('36000000-0000-4000-8000-000000003101', answers, true);
    raise exception 'Duplicate submit accepted';
  exception when raise_exception then
    if sqlerrm <> 'ALREADY_SUBMITTED' then raise; end if;
  end;
end;
$$;

reset role;
delete from public.assignments where period_id = '36000000-0000-4000-8000-000000003000';
delete from public.assessment_periods where id = '36000000-0000-4000-8000-000000003000';
set local role authenticated;

do $$
declare
  pairs jsonb := '[{"evaluator_id":"36000000-0000-4000-8000-000000002002","evaluatee_id":"36000000-0000-4000-8000-000000002006"}]';
  first_import jsonb;
  repeated_import jsonb;
begin
  begin
    perform public.import_feedback_assignments(pairs);
    raise exception 'Employee imported assignments';
  exception when insufficient_privilege then
    assert sqlerrm = 'FORBIDDEN';
  end;

  perform set_config('request.jwt.claims',
    '{"sub":"36000000-0000-4000-8000-000000004003","role":"authenticated","is_anonymous":false}', true);
  assert (select count(*) = 1 and bool_and(email = 'form@example.test')
    from public.public_feedback_responses where id = '36000000-0000-4000-8000-000000005001');
  begin
    perform public.import_feedback_assignments(
      '[{"evaluator_id":"36000000-0000-4000-8000-000000002002","evaluatee_id":"00000000-0000-0000-0000-000000000001"}]');
    raise exception 'Invalid assignment accepted';
  exception when foreign_key_violation then
    assert (select count(*) = 0 from public.assessment_periods);
  end;

  first_import := public.import_feedback_assignments(pairs);
  repeated_import := public.import_feedback_assignments(pairs);
  assert first_import->'period'->>'status' = 'active';
  assert jsonb_array_length(first_import->'assignments') = 1;
  assert repeated_import->'period' = first_import->'period';
  assert jsonb_array_length(repeated_import->'assignments') = 0;
  assert (select count(*) = 1 from public.assessment_periods);
  assert (select count(*) = 1 from public.assignments);
end;
$$;

do $$
declare
  roster jsonb := '[{"name":"New Evaluatee","email":"New.Evaluatee@example.test"},{"name":"Existing employee","email":"RAFI@example.test"}]';
  pairs jsonb := '[{"evaluator_email":"rafi@example.test","evaluatee_email":"new.evaluatee@example.test"}]';
  mapped jsonb;
begin
  mapped := public.import_feedback_mapping(roster, pairs);
  assert (mapped->>'employees_created')::int = 1;
  assert mapped->'department'->>'name' = 'Unassigned';
  assert jsonb_array_length(mapped->'assignments') = 1;
  assert (select name = 'Rafi Demo' from public.employees where email::text = 'rafi@example.test');
  mapped := public.import_feedback_mapping(roster, pairs);
  assert (mapped->>'employees_created')::int = 0 and (mapped->>'duplicates')::int = 1;
  assert jsonb_array_length(mapped->'assignments') = 0;
  assert (select count(*) = 1 from public.assessment_periods);
end;
$$;

rollback;
