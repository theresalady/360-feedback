begin;

create or replace function public.import_feedback_assignments(p_pairs jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  cycle public.assessment_periods%rowtype;
  questionnaire_id uuid;
begin
  if not orbit_private.is_hr() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_pairs is null or jsonb_array_length(p_pairs) = 0 then
    raise exception 'Provide at least one assignment.';
  end if;

  select * into cycle
  from public.assessment_periods
  order by status, start_date desc, id desc
  limit 1;

  if cycle.id is null then
    select id into questionnaire_id from public.questionnaire_versions order by version desc limit 1;
    if questionnaire_id is null then
      raise exception 'The assessment questionnaire is unavailable.';
    end if;

    insert into public.assessment_periods (name, start_date, deadline, status, questionnaire_version_id)
    values ('360 Feedback', current_date, current_date, 'active', questionnaire_id)
    on conflict (status) where status = 'active' do nothing
    returning * into cycle;

    if cycle.id is null then
      select * into strict cycle from public.assessment_periods where status = 'active';
    end if;
  end if;

  return jsonb_build_object(
    'period', to_jsonb(cycle),
    'assignments', public.import_assignments(cycle.id, p_pairs)
  );
end;
$$;

revoke execute on function public.import_feedback_assignments(jsonb) from public, anon, authenticated;
grant execute on function public.import_feedback_assignments(jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
