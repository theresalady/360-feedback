begin;

create or replace function orbit_private.current_employee_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select e.id
  from auth.users u
  join public.employees e on lower(e.email::text) = lower(u.email)
  where u.id = (select auth.uid())
    and u.is_anonymous is false
    and u.email_confirmed_at is not null
    and e.status = 'active'
    and not exists (select 1 from public.hr_users h where h.auth_user_id = u.id);
$$;

revoke execute on function public.employee_sign_in(text) from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
