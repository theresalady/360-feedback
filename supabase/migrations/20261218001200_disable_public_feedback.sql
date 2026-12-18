begin;

revoke execute on function public.get_public_questionnaire(),
  public.submit_public_feedback(uuid, uuid, text, jsonb) from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
