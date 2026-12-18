begin;

-- Reports include submitted ratings and unattributed comments at any response count.
create or replace function public.results_leaders(p_department_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not orbit_private.is_hr() then raise exception 'FORBIDDEN'; end if;

  select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object(
    'hidden', false,
    'overall', scores.overall, 'competencies', coalesce(scores.competencies, '[]'::jsonb)
  ) order by l.name, l.leader_id), '[]'::jsonb) into result
  from orbit_private.assessment_report_counts l
  left join lateral (
    select avg(s.average) as overall, jsonb_agg(
      jsonb_build_object('question_id', s.question_id, 'average', s.average, 'count', s.count)
      order by s.sort_position) as competencies
    from orbit_private.competency_scores(null, l.leader_id) s
  ) scores on true
  where p_department_id is null or l.department_id = p_department_id;
  return result;
end;
$$;

create or replace function public.results_leader_detail(p_leader_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  leader orbit_private.assessment_report_counts%rowtype;
  overall numeric;
  org_overall numeric;
  competencies jsonb := '[]';
  comments jsonb := '[]';
begin
  if not orbit_private.is_hr() then raise exception 'FORBIDDEN'; end if;
  select * into leader from orbit_private.assessment_report_counts where leader_id = p_leader_id;
  if not found then raise exception 'LEADER_NOT_FOUND'; end if;
  select avg(s.average) into org_overall from orbit_private.competency_scores(null, null) s;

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

  return jsonb_build_object(
    'leader', jsonb_build_object('id', leader.leader_id, 'name', leader.name,
      'position', leader.position, 'department', leader.department),
    'assigned', leader.assigned, 'submitted', leader.submitted, 'in_progress', leader.in_progress,
    'not_started', leader.not_started, 'threshold', 0, 'hidden', false,
    'overall', overall, 'org_overall', org_overall, 'competencies', competencies, 'comments', comments
  );
end;
$$;

drop function orbit_private.response_threshold();

notify pgrst, 'reload schema';

commit;
