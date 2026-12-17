begin;

create function orbit_private.current_employee_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.employees
  where auth_user_id = (select auth.uid()) and status = 'active'
    and (select auth.jwt()->>'is_anonymous') = 'true';
$$;

create function orbit_private.is_hr() returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.jwt()->>'is_anonymous') is not distinct from 'false'
    and exists (select 1 from public.hr_users where auth_user_id = (select auth.uid()));
$$;

create function orbit_private.is_hr_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select orbit_private.is_hr() and exists (
    select 1 from public.hr_users where auth_user_id = (select auth.uid()) and role = 'hr_admin'
  );
$$;

revoke execute on all functions in schema orbit_private from public, anon, authenticated;
grant usage on schema orbit_private to authenticated;
grant execute on function orbit_private.current_employee_id(), orbit_private.is_hr() to authenticated;

create policy departments_read on public.departments for select to authenticated
  using ((select orbit_private.is_hr()) or (select orbit_private.current_employee_id()) is not null);
create policy periods_read on public.assessment_periods for select to authenticated
  using ((select orbit_private.is_hr()) or (select orbit_private.current_employee_id()) is not null);
create policy versions_read on public.questionnaire_versions for select to authenticated
  using ((select orbit_private.is_hr()) or (select orbit_private.current_employee_id()) is not null);
create policy questions_read on public.questions for select to authenticated
  using ((select orbit_private.is_hr()) or (select orbit_private.current_employee_id()) is not null);

create policy employees_read on public.employees for select to authenticated using (
  (select orbit_private.is_hr()) or id = (select orbit_private.current_employee_id()) or exists (
    select 1 from public.assignments a
    where a.evaluatee_id = employees.id and a.evaluator_id = (select orbit_private.current_employee_id())
  )
);
create policy employees_insert on public.employees for insert to authenticated with check ((select orbit_private.is_hr()));
create policy employees_update on public.employees for update to authenticated
  using ((select orbit_private.is_hr())) with check ((select orbit_private.is_hr()));

create policy hr_users_read on public.hr_users for select to authenticated
  using (auth_user_id = (select auth.uid()) and (select orbit_private.is_hr()));

create policy assignments_read on public.assignments for select to authenticated
  using ((select orbit_private.is_hr()) or evaluator_id = (select orbit_private.current_employee_id()));
create policy assignments_insert on public.assignments for insert to authenticated with check (
  (select orbit_private.is_hr())
  and status = 'not_started' and started_at is null and submitted_at is null and reopened_at is null
  and exists (select 1 from public.assessment_periods p where p.id = assignments.period_id and p.status = 'active')
);
create policy assignments_delete on public.assignments for delete to authenticated using (
  (select orbit_private.is_hr()) and status <> 'completed'
  and exists (select 1 from public.assessment_periods p where p.id = assignments.period_id and p.status = 'active')
);
create policy responses_read on public.responses for select to authenticated using (exists (
  select 1 from public.assignments a
  where a.id = assignment_id and a.evaluator_id = (select orbit_private.current_employee_id())
));

create policy settings_read on public.app_settings for select to authenticated using ((select orbit_private.is_hr()));
create policy settings_update on public.app_settings for update to authenticated
  using ((select orbit_private.is_hr())) with check ((select orbit_private.is_hr()));

grant select on public.departments, public.hr_users, public.assessment_periods,
  public.questionnaire_versions, public.questions, public.assignments, public.responses, public.app_settings to authenticated;
grant select (id, name, email, position, department_id, is_leader, status) on public.employees to authenticated;
grant insert (name, email, position, department_id, is_leader, status),
  update (name, email, position, department_id, is_leader, status) on public.employees to authenticated;
grant insert (period_id, evaluator_id, evaluatee_id), delete on public.assignments to authenticated;
grant update (min_response_threshold) on public.app_settings to authenticated;

create view public.assignment_overview with (security_invoker = true) as
select a.id as assignment_id, a.period_id, a.status, a.started_at, a.submitted_at, a.reopened_at,
  evaluator.id as evaluator_id, evaluator.name as evaluator_name, evaluator.email as evaluator_email,
  evaluator.position as evaluator_position, ed.id as evaluator_department_id, ed.name as evaluator_department,
  evaluatee.id as evaluatee_id, evaluatee.name as evaluatee_name, evaluatee.position as evaluatee_position,
  ld.id as evaluatee_department_id, ld.name as evaluatee_department,
  (select count(*) from public.responses r where r.assignment_id = a.id) as answered_count
from public.assignments a
join public.employees evaluator on evaluator.id = a.evaluator_id
join public.employees evaluatee on evaluatee.id = a.evaluatee_id
join public.departments ed on ed.id = evaluator.department_id
join public.departments ld on ld.id = evaluatee.department_id;

revoke all on public.assignment_overview from public, anon, authenticated;
grant select on public.assignment_overview to authenticated;

commit;
