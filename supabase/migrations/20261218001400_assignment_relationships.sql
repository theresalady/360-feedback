begin;

-- Relationship of the evaluatee to the evaluator, as shown in the employee portal.
alter table public.assignments add column if not exists relationship text
  check (relationship in ('peer', 'superior', 'direct_report'));

create or replace function public.import_feedback_mapping(p_employees jsonb, p_pairs jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  default_department public.departments%rowtype;
  registered jsonb := '[]';
  employees_created integer := 0;
  resolved_pairs jsonb;
  created_count integer := 0;
  updated_count integer := 0;
  changed_assignments jsonb := '[]';
  saved jsonb := jsonb_build_object('period', null, 'assignments', '[]'::jsonb);
begin
  if not orbit_private.is_hr() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if exists (select 1 from public.assessment_periods)
     and not exists (select 1 from public.assessment_periods where status = 'active') then
    raise exception 'Assessments are closed.';
  end if;

  if jsonb_array_length(p_employees) > 0 then
    if exists (
      select 1 from jsonb_to_recordset(p_employees) as item(name text, email text)
      where coalesce(char_length(btrim(item.name)), 0) < 2
        or coalesce(btrim(item.email), '') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    ) then
      raise exception 'Each new employee needs a name and a valid email.';
    end if;

    insert into public.departments (name) values ('Unassigned')
    on conflict (name) do nothing;
    select * into strict default_department from public.departments where name = 'Unassigned';

    insert into public.employees (name, email, position, department_id, is_leader)
    select btrim(item.name), lower(btrim(item.email)), 'Unspecified', default_department.id, true
    from jsonb_to_recordset(p_employees) as item(name text, email text)
    order by lower(btrim(item.email)) collate "C"
    on conflict (email) do nothing;
    get diagnostics employees_created = row_count;

    select coalesce(jsonb_agg(to_jsonb(employee)), '[]'::jsonb) into registered
    from (
      select id, name, email, position, department_id, is_leader, status
      from public.employees
      where lower(email::text) in (
        select lower(btrim(item.email)) from jsonb_to_recordset(p_employees) as item(email text)
      )
    ) employee;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'evaluator_id', evaluator.id, 'evaluatee_id', evaluatee.id, 'relationship', pair.relationship
  )), '[]'::jsonb)
  into resolved_pairs
  from jsonb_to_recordset(p_pairs) as pair(evaluator_email text, evaluatee_email text, relationship text)
  join public.employees evaluator on lower(evaluator.email::text) = lower(btrim(pair.evaluator_email))
  join public.employees evaluatee on lower(evaluatee.email::text) = lower(btrim(pair.evaluatee_email))
  where evaluator.status = 'active' and evaluatee.status = 'active' and evaluator.id <> evaluatee.id;

  if jsonb_array_length(resolved_pairs) > 0 then
    saved := public.import_feedback_assignments(resolved_pairs);
    created_count := jsonb_array_length(saved->'assignments');

    -- Apply the workbook relationships to both newly inserted and existing assignments.
    -- Keeping the same assignment IDs preserves drafts and submitted responses.
    with created as (
      select value as assignment from jsonb_array_elements(saved->'assignments')
    ), relationships as (
      select evaluator_id, evaluatee_id, min(relationship) as relationship
      from jsonb_to_recordset(resolved_pairs) as pair(evaluator_id uuid, evaluatee_id uuid, relationship text)
      where relationship is not null
      group by evaluator_id, evaluatee_id
      having count(distinct relationship) = 1
    ), filled as (
      update public.assignments as target
      set relationship = relationships.relationship
      from relationships
      where target.period_id = (saved->'period'->>'id')::uuid
        and target.evaluator_id = relationships.evaluator_id
        and target.evaluatee_id = relationships.evaluatee_id
        and target.relationship is distinct from relationships.relationship
      returning target.*
    ), changed as (
      select to_jsonb(filled) as assignment,
        not exists (select 1 from created where (assignment->>'id')::uuid = filled.id) as was_existing
      from filled
      union all
      select assignment, false from created
      where not exists (select 1 from filled where filled.id = (assignment->>'id')::uuid)
    )
    select coalesce(jsonb_agg(assignment), '[]'::jsonb), count(*) filter (where was_existing)
    into changed_assignments, updated_count from changed;
  end if;

  return saved || jsonb_build_object(
    'department', case when default_department.id is not null then to_jsonb(default_department) end,
    'employees', registered, 'employees_created', employees_created,
    'assignments', changed_assignments, 'assignments_created', created_count, 'relationships_updated', updated_count,
    'duplicates', jsonb_array_length(resolved_pairs) - created_count - updated_count,
    'invalid', jsonb_array_length(p_pairs) - jsonb_array_length(resolved_pairs)
  );
end;
$$;

revoke execute on function public.import_feedback_mapping(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.import_feedback_mapping(jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
