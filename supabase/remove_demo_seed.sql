-- Run this entire block as postgres to remove the fixture rows from seed.sql.
do $$
declare
  demo_employee_ids uuid[];
  demo_period_ids uuid[];
  demo_department_ids uuid[];
  deleted_assignments integer;
  deleted_employees integer;
  deleted_periods integer;
  deleted_departments integer;
begin
  select array(
    select e.id
    from public.employees e
    join (values
      ('36000000-0000-4000-8000-000000002001'::uuid, 'dina@example.test'),
      ('36000000-0000-4000-8000-000000002002'::uuid, 'rafi@example.test'),
      ('36000000-0000-4000-8000-000000002003'::uuid, 'sari@example.test'),
      ('36000000-0000-4000-8000-000000002004'::uuid, 'nanda@example.test'),
      ('36000000-0000-4000-8000-000000002005'::uuid, 'bayu@example.test'),
      ('36000000-0000-4000-8000-000000002006'::uuid, 'maya@example.test'),
      ('36000000-0000-4000-8000-000000002007'::uuid, 'tono@example.test')
    ) seed(id, email) on e.id = seed.id and lower(e.email::text) = seed.email
    for update of e
  ) into demo_employee_ids;

  select array(
    select id
    from public.assessment_periods
    where id = '36000000-0000-4000-8000-000000003000'
      and name = 'Orbit360 Demo'
    for update
  ) into demo_period_ids;

  select array(
    select id
    from public.departments
    where (id, name) in (
      ('36000000-0000-4000-8000-000000001001'::uuid, 'Engineering Demo'),
      ('36000000-0000-4000-8000-000000001002'::uuid, 'Operations Demo')
    )
    for update
  ) into demo_department_ids;

  -- Responses linked to these assignments are removed by ON DELETE CASCADE.
  delete from public.assignments a
  where a.period_id = any(demo_period_ids)
    and a.evaluator_id = any(demo_employee_ids)
    and a.evaluatee_id = any(demo_employee_ids)
    and a.id between '36000000-0000-4000-8000-000000003101' and '36000000-0000-4000-8000-000000003107';
  get diagnostics deleted_assignments = row_count;

  -- Foreign keys roll back the block if other data references these rows.
  delete from public.employees where id = any(demo_employee_ids);
  get diagnostics deleted_employees = row_count;

  delete from public.assessment_periods where id = any(demo_period_ids);
  get diagnostics deleted_periods = row_count;

  delete from public.departments where id = any(demo_department_ids);
  get diagnostics deleted_departments = row_count;

  raise notice 'Demo rows removed: % employees, % assignments, % periods, % departments.',
    deleted_employees, deleted_assignments, deleted_periods, deleted_departments;
end;
$$;
