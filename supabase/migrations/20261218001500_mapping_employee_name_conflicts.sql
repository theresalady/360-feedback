begin;

alter function public.import_feedback_mapping(jsonb, jsonb) set schema orbit_private;
revoke execute on function orbit_private.import_feedback_mapping(jsonb, jsonb) from public, anon, authenticated;

create function public.import_feedback_mapping(p_employees jsonb, p_pairs jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not orbit_private.is_hr() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if jsonb_array_length(p_employees) > 0 then
    -- Serialize workbook registrations so concurrent imports cannot add the same name twice.
    perform pg_advisory_xact_lock(360, 2);

    if exists (
      with incoming as (
        select lower(btrim(regexp_replace(normalize(item.name), '[[:space:]]+', ' ', 'g'))) as name_key,
          lower(btrim(item.email)) as email
        from jsonb_to_recordset(p_employees) as item(name text, email text)
      ), new_names as (
        select incoming.name_key, count(distinct incoming.email) as email_count
        from incoming
        where not exists (
          select 1 from public.employees e where lower(e.email::text) = incoming.email
        )
        group by incoming.name_key
      )
      select 1 from new_names
      where email_count > 1 or exists (
        select 1 from public.employees e
        where lower(btrim(regexp_replace(normalize(e.name), '[[:space:]]+', ' ', 'g'))) = new_names.name_key
      )
    ) then
      raise exception 'An employee name is listed with more than one email. Verify the registered email in Employees and upload the workbook again.';
    end if;
  end if;

  return orbit_private.import_feedback_mapping(p_employees, p_pairs);
end;
$$;

revoke execute on function public.import_feedback_mapping(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.import_feedback_mapping(jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
