begin;

drop function if exists public.results_raw_responses(uuid);

update public.app_settings set min_response_threshold = 3 where min_response_threshold < 3;
alter table public.app_settings add constraint app_settings_anonymous_response_threshold
  check (min_response_threshold >= 3);

commit;
