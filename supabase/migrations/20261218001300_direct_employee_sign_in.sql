-- Direct employee sign-in: anonymous Auth session + email binding, no inbox step.
-- WARNING: no email ownership check. Anyone who knows an employee's email can act as that employee.
-- Requires Authentication -> Sign In / Providers -> "Allow anonymous sign-ins" = ON.
begin;

create or replace function orbit_private.current_employee_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.employees
  where auth_user_id = (select auth.uid()) and status = 'active'
    and (select auth.jwt()->>'is_anonymous') = 'true';
$$;

create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select orbit_private.current_employee_id(); $$;

revoke execute on function public.employee_sign_in(text), public.my_employee_id() from public, anon;
grant execute on function public.employee_sign_in(text), public.my_employee_id() to authenticated;

notify pgrst, 'reload schema';

commit;
