begin;

create or replace function public.import_employees(p_employees jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  item record;
  email_key text;
  employee jsonb;
  changed jsonb[] := array[]::jsonb[];
  created_count integer := 0;
  updated_count integer := 0;
begin
  if not orbit_private.is_hr() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  -- Lock shared emails in a consistent order while preserving the order of
  -- repeated emails in the spreadsheet.
  for item in
    select e.* from rows from (jsonb_to_recordset(p_employees) as (
      name text, email text, position text, department_id uuid, is_leader boolean
    )) with ordinality as e
    order by lower(btrim(e.email)) collate "C", e.ordinality
  loop
    email_key := lower(btrim(item.email));
    insert into public.employees as target (name, email, position, department_id, is_leader)
    values (item.name, email_key, coalesce(nullif(item.position, ''), 'Staff'), item.department_id, item.is_leader)
    on conflict (email) do nothing
    returning jsonb_build_object(
      'id', target.id, 'name', target.name, 'email', target.email, 'position', target.position,
      'department_id', target.department_id, 'is_leader', target.is_leader, 'status', target.status
    ) into employee;

    if found then
      created_count := created_count + 1;
    else
      update public.employees as target
      set name = item.name, position = coalesce(nullif(item.position, ''), target.position),
        department_id = item.department_id, is_leader = item.is_leader
      where lower(target.email::text) = email_key
      returning jsonb_build_object(
        'id', target.id, 'name', target.name, 'email', target.email, 'position', target.position,
        'department_id', target.department_id, 'is_leader', target.is_leader, 'status', target.status
      ) into employee;
      if not found then
        raise exception 'Employee changed during the import. Try again.' using errcode = '40001';
      end if;
      updated_count := updated_count + 1;
    end if;
    changed := array_append(changed, employee);
  end loop;

  return jsonb_build_object('created', created_count, 'updated', updated_count, 'employees', changed);
end;
$$;

create or replace function public.import_assignments(p_period_id uuid, p_pairs jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  created jsonb;
begin
  if not orbit_private.is_hr() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if not exists (select 1 from public.assessment_periods where id = p_period_id and status = 'active') then
    raise exception 'The assessment period is closed or unavailable.';
  end if;

  with inserted as (
    insert into public.assignments (period_id, evaluator_id, evaluatee_id)
    select p_period_id, pair.evaluator_id, pair.evaluatee_id
    from jsonb_to_recordset(p_pairs) as pair(evaluator_id uuid, evaluatee_id uuid)
    order by pair.evaluator_id, pair.evaluatee_id
    on conflict (period_id, evaluator_id, evaluatee_id) do nothing
    returning id, period_id, evaluator_id, evaluatee_id, status, started_at, submitted_at, reopened_at
  )
  select coalesce(jsonb_agg(inserted), '[]'::jsonb) into created from inserted;
  return created;
end;
$$;

revoke execute on function public.import_employees(jsonb), public.import_assignments(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.import_employees(jsonb), public.import_assignments(uuid, jsonb)
  to authenticated;

notify pgrst, 'reload schema';

commit;
