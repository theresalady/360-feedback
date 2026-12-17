begin;

-- The design expects one period. Prefer the active period if historical rows exist.
create view orbit_private.reporting_period as
select id, questionnaire_version_id
from public.assessment_periods
order by (status = 'active') desc, start_date desc, id desc
limit 1;

create view orbit_private.dashboard_assignments as
select a.id, a.evaluator_id, a.evaluatee_id, a.status, a.submitted_at, e.department_id
from public.assignments a
join orbit_private.reporting_period p on p.id = a.period_id
join public.employees e on e.id = a.evaluatee_id;

create view orbit_private.submitted_answers as
select a.id as assignment_id, a.evaluator_id, a.evaluatee_id, a.department_id,
  a.submitted_at, q.id as question_id, q.type, r.rating, r.text_answer
from orbit_private.dashboard_assignments a
join public.responses r on r.assignment_id = a.id
join public.questions q on q.id = r.question_id
join orbit_private.reporting_period p on q.version_id = p.questionnaire_version_id
where a.status = 'completed';

create view orbit_private.assessment_report_counts as
select e.id as leader_id, e.name, e.position, e.department_id, d.name as department,
  count(*) as assigned,
  count(*) filter (where a.status = 'completed') as submitted,
  count(*) filter (where a.status = 'in_progress') as in_progress,
  count(*) filter (where a.status = 'not_started') as not_started
from orbit_private.dashboard_assignments a
join public.employees e on e.id = a.evaluatee_id
join public.departments d on d.id = e.department_id
group by e.id, d.name;

create function orbit_private.competency_scores(department_filter uuid, leader_filter uuid)
returns table (
  question_id uuid, sort_position smallint, title text, short_title text,
  average numeric, count bigint, distribution bigint[]
)
language sql stable set search_path = ''
as $$
  select q.id, q.position, q.title, q.short_title, avg(a.rating), count(a.rating),
    array[
      count(*) filter (where a.rating = 1), count(*) filter (where a.rating = 2),
      count(*) filter (where a.rating = 3), count(*) filter (where a.rating = 4),
      count(*) filter (where a.rating = 5)
    ]
  from orbit_private.reporting_period p
  join public.questions q on q.version_id = p.questionnaire_version_id and q.type = 'rating'
  left join orbit_private.submitted_answers a on a.question_id = q.id
    and (department_filter is null or a.department_id = department_filter)
    and (leader_filter is null or a.evaluatee_id = leader_filter)
  group by q.id;
$$;

create function orbit_private.response_threshold() returns smallint
language sql stable set search_path = ''
as $$
  select coalesce((select min_response_threshold from public.app_settings where id), 3::smallint);
$$;

revoke all on orbit_private.reporting_period, orbit_private.dashboard_assignments,
  orbit_private.submitted_answers, orbit_private.assessment_report_counts from public, anon, authenticated;
revoke execute on function orbit_private.competency_scores(uuid, uuid),
  orbit_private.response_threshold() from public, anon, authenticated;

create function public.results_overview(p_department_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not orbit_private.is_hr() then raise exception 'FORBIDDEN'; end if;

  with selected_scores as (
    select * from orbit_private.competency_scores(p_department_id, null)
  ), department_counts as (
    select a.department_id, count(*) filter (where a.status = 'completed') as responses
    from orbit_private.dashboard_assignments a group by a.department_id
  ), departments as (
    select d.id, d.name, c.responses, scores.overall, scores.competencies
    from department_counts c join public.departments d on d.id = c.department_id
    cross join lateral (
      select avg(s.average) as overall, coalesce(jsonb_agg(
        jsonb_build_object('question_id', s.question_id, 'average', s.average, 'count', s.count)
        order by s.sort_position), '[]'::jsonb) as competencies
      from orbit_private.competency_scores(d.id, null) s
    ) scores
  )
  select jsonb_build_object(
    'responses', (select count(*) from orbit_private.dashboard_assignments a where a.status = 'completed'
      and (p_department_id is null or a.department_id = p_department_id)),
    'overall', (select avg(average) from selected_scores),
    'competencies', (select coalesce(jsonb_agg(to_jsonb(s) - 'sort_position' order by s.sort_position), '[]'::jsonb) from selected_scores s),
    'departments', (select coalesce(jsonb_agg(
      (to_jsonb(d) - 'id') || jsonb_build_object('department_id', d.id) order by d.name, d.id
    ), '[]'::jsonb) from departments d)
  ) into result;
  return result;
end;
$$;

create function public.results_leaders(p_department_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not orbit_private.is_hr() then raise exception 'FORBIDDEN'; end if;

  select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object(
    'hidden', l.submitted < orbit_private.response_threshold(),
    'overall', scores.overall, 'competencies', coalesce(scores.competencies, '[]'::jsonb)
  ) order by l.name, l.leader_id), '[]'::jsonb) into result
  from orbit_private.assessment_report_counts l
  left join lateral (
    select avg(s.average) as overall, jsonb_agg(
      jsonb_build_object('question_id', s.question_id, 'average', s.average, 'count', s.count)
      order by s.sort_position) as competencies
    from orbit_private.competency_scores(null, l.leader_id) s
    where l.submitted >= orbit_private.response_threshold()
  ) scores on true
  where p_department_id is null or l.department_id = p_department_id;
  return result;
end;
$$;

create function public.results_leader_detail(p_leader_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  leader orbit_private.assessment_report_counts%rowtype;
  threshold smallint;
  hidden boolean;
  overall numeric;
  org_overall numeric;
  competencies jsonb := '[]';
  comments jsonb := '[]';
begin
  if not orbit_private.is_hr() then raise exception 'FORBIDDEN'; end if;
  select * into leader from orbit_private.assessment_report_counts where leader_id = p_leader_id;
  if not found then raise exception 'LEADER_NOT_FOUND'; end if;
  threshold := orbit_private.response_threshold();
  hidden := leader.submitted < threshold;
  select avg(s.average) into org_overall from orbit_private.competency_scores(null, null) s;

  if not hidden then
    select avg(s.average), coalesce(jsonb_agg(
      (to_jsonb(s) - 'sort_position') || jsonb_build_object('org_average', org.average)
      order by s.sort_position), '[]'::jsonb)
    into overall, competencies
    from orbit_private.competency_scores(null, p_leader_id) s
    join orbit_private.competency_scores(null, null) org using (question_id);

    select coalesce(jsonb_agg(jsonb_build_object(
      'question_id', q.id, 'title', q.title, 'items', coalesce(items.comments, '[]'::jsonb)
    ) order by q.position), '[]'::jsonb) into comments
    from orbit_private.reporting_period p
    join public.questions q on q.version_id = p.questionnaire_version_id and q.type = 'text'
    cross join lateral (
      select jsonb_agg(a.text_answer order by lower(a.text_answer), a.text_answer) as comments
      from orbit_private.submitted_answers a
      where a.question_id = q.id and a.evaluatee_id = p_leader_id and a.text_answer is not null
    ) items;
  end if;

  return jsonb_build_object(
    'leader', jsonb_build_object('id', leader.leader_id, 'name', leader.name,
      'position', leader.position, 'department', leader.department),
    'assigned', leader.assigned, 'submitted', leader.submitted, 'in_progress', leader.in_progress,
    'not_started', leader.not_started, 'threshold', threshold, 'hidden', hidden,
    'overall', overall, 'org_overall', org_overall, 'competencies', competencies, 'comments', comments
  );
end;
$$;

create function public.results_raw_responses(p_leader_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not orbit_private.is_hr_admin() then raise exception 'FORBIDDEN'; end if;
  if not exists (select 1 from orbit_private.assessment_report_counts l
    where l.leader_id = p_leader_id and l.submitted >= orbit_private.response_threshold()) then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'assignment_id', a.id, 'evaluator_name', e.name, 'submitted_at', a.submitted_at, 'ratings', ratings.items
  ) order by a.submitted_at, a.id), '[]'::jsonb) into result
  from orbit_private.dashboard_assignments a
  join public.employees e on e.id = a.evaluator_id
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('question_id', r.question_id, 'rating', r.rating)
      order by q.position), '[]'::jsonb) as items
    from orbit_private.submitted_answers r
    join public.questions q on q.id = r.question_id
    where r.assignment_id = a.id and r.type = 'rating'
  ) ratings
  where a.evaluatee_id = p_leader_id and a.status = 'completed';

  return result;
end;
$$;

revoke execute on function public.results_overview(uuid), public.results_leaders(uuid),
  public.results_leader_detail(uuid), public.results_raw_responses(uuid) from public, anon, authenticated;
grant execute on function public.results_overview(uuid), public.results_leaders(uuid),
  public.results_leader_detail(uuid), public.results_raw_responses(uuid) to authenticated;

commit;
