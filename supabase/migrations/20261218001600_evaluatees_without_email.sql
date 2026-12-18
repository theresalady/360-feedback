begin;

-- A profile that only receives assessments can exist without an email address.
alter table public.employees alter column email drop not null;

create function orbit_private.mapping_name_key(value text) returns text
language sql immutable strict set search_path = ''
as $$
  select lower(btrim(regexp_replace(normalize(value), '[[:space:]]+', ' ', 'g')));
$$;

revoke execute on function orbit_private.mapping_name_key(text) from public, anon, authenticated;

create or replace function orbit_private.import_feedback_mapping(p_employees jsonb, p_pairs jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  default_department public.departments%rowtype;
  registered jsonb := '[]';
  employees_created integer := 0;
  evaluatees_created integer := 0;
  requested_names jsonb;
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

  select coalesce(jsonb_agg(to_jsonb(requested)), '[]'::jsonb)
  into requested_names
  from (
    select orbit_private.mapping_name_key(pair.evaluatee_name) as name_key,
      min(btrim(pair.evaluatee_name)) as name
    from jsonb_to_recordset(p_pairs) as pair(evaluator_email text, evaluatee_email text, evaluatee_name text)
    join public.employees evaluator on lower(evaluator.email::text) = lower(btrim(pair.evaluator_email))
    where pair.evaluatee_email is null and char_length(btrim(pair.evaluatee_name)) >= 2
      and evaluator.status = 'active'
    group by orbit_private.mapping_name_key(pair.evaluatee_name)
  ) requested;

  if jsonb_array_length(requested_names) > 0 then
    -- Share the registration lock with imports that add employees with email addresses.
    perform pg_advisory_xact_lock(360, 2);

    insert into public.departments (name) values ('Unassigned')
    on conflict (name) do nothing;
    select * into strict default_department from public.departments where name = 'Unassigned';

    insert into public.employees (name, position, department_id, is_leader)
    select requested.name, 'Unspecified', default_department.id, true
    from jsonb_to_recordset(requested_names) as requested(name_key text, name text)
    where not exists (
      select 1 from public.employees e where orbit_private.mapping_name_key(e.name) = requested.name_key
    );
    get diagnostics evaluatees_created = row_count;

    registered := registered || (
      select coalesce(jsonb_agg(to_jsonb(employee)), '[]'::jsonb)
      from (
        select id, name, email, position, department_id, is_leader, status
        from public.employees
        where orbit_private.mapping_name_key(name) in (
          select name_key from jsonb_to_recordset(requested_names) as requested(name_key text)
        )
      ) employee
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'evaluator_id', evaluator.id, 'evaluatee_id', evaluatee.id, 'relationship', pair.relationship
  )), '[]'::jsonb)
  into resolved_pairs
  from jsonb_to_recordset(p_pairs) as pair(evaluator_email text, evaluatee_email text, evaluatee_name text, relationship text)
  join public.employees evaluator on lower(evaluator.email::text) = lower(btrim(pair.evaluator_email))
  join lateral (
    select candidate.id, candidate.status
    from (
      select e.id, e.status, count(*) over () as matches
      from public.employees e
      where (pair.evaluatee_email is not null and lower(e.email::text) = lower(btrim(pair.evaluatee_email)))
        or (pair.evaluatee_email is null and orbit_private.mapping_name_key(e.name) = orbit_private.mapping_name_key(pair.evaluatee_name))
    ) candidate
    where candidate.matches = 1
  ) evaluatee on true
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
    'employees', registered, 'employees_created', employees_created + evaluatees_created,
    'assignments', changed_assignments, 'assignments_created', created_count, 'relationships_updated', updated_count,
    'duplicates', jsonb_array_length(resolved_pairs) - created_count - updated_count,
    'invalid', jsonb_array_length(p_pairs) - jsonb_array_length(resolved_pairs)
  );
end;
$$;

-- The explicit entry point lets the client detect databases that lack name-only imports
-- before sending a mapping with no evaluatee emails.
create function public.import_feedback_mapping_by_name(p_employees jsonb, p_pairs jsonb) returns jsonb
language sql security invoker set search_path = ''
as $$
  select public.import_feedback_mapping(p_employees, p_pairs);
$$;

revoke execute on function public.import_feedback_mapping_by_name(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.import_feedback_mapping_by_name(jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
