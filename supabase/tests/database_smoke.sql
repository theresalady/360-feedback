-- SQL Editor, as postgres, on a disposable project after seed.sql.
-- Temporary Auth fixtures and all test mutations are rolled back.
begin;

insert into auth.users (id, email, is_anonymous) values
  ('36000000-0000-4000-8000-000000004001', null, true),
  ('36000000-0000-4000-8000-000000004002', 'orbit-viewer@example.test', false),
  ('36000000-0000-4000-8000-000000004003', 'orbit-admin@example.test', false);
insert into public.hr_users values
  ('36000000-0000-4000-8000-000000004002', 'hr_viewer'),
  ('36000000-0000-4000-8000-000000004003', 'hr_admin');

set local role anon;
do $$
begin
  assert not has_table_privilege('public.assignments', 'select');
  assert not has_function_privilege('public.employee_sign_in(text)', 'execute');
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004001","role":"authenticated","is_anonymous":true}', true);

do $$
declare result jsonb;
begin
  assert (select count(*) = 0 from public.departments);
  assert (select count(*) = 0 from public.assignment_overview);
  begin
    perform public.employee_sign_in('bayu@example.test');
    raise exception 'Inactive employee was accepted';
  exception when raise_exception then
    if sqlerrm <> 'NOT_REGISTERED' then raise; end if;
  end;
  result := public.employee_sign_in(' RAFI@EXAMPLE.TEST ');
  assert result->>'email' = 'rafi@example.test';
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
  hidden_report jsonb;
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
  hidden_report := public.results_leader_detail('36000000-0000-4000-8000-000000002007');
  assert visible_report->'org_overall' = overview->'overall';
  assert visible_report->'hidden' = 'false'::jsonb;
  assert jsonb_array_length(visible_report->'comments') = 3;
  assert hidden_report->'hidden' = 'true'::jsonb and hidden_report->'overall' = 'null'::jsonb;
  assert hidden_report->'comments' = '[]'::jsonb;
  assert jsonb_array_length(public.results_leaders()) = 2;
  begin
    perform public.results_raw_responses('36000000-0000-4000-8000-000000002006');
    raise exception 'Viewer accessed raw responses';
  exception when raise_exception then
    if sqlerrm <> 'FORBIDDEN' then raise; end if;
  end;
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
  assert jsonb_array_length(public.results_raw_responses('36000000-0000-4000-8000-000000002006')) = 3;
  assert public.results_raw_responses('36000000-0000-4000-8000-000000002007') = '[]'::jsonb;
  perform public.reopen_assessment('36000000-0000-4000-8000-000000003101');
  assert (public.results_overview()->>'responses')::int = 3;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"36000000-0000-4000-8000-000000004001","role":"authenticated","is_anonymous":true}', true);
do $$
declare answers jsonb;
begin
  perform public.employee_sign_in('dina@example.test');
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

rollback;
