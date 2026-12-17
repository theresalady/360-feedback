-- Disposable test project only. Contains no real employee or Auth accounts.
begin;

do $$
begin
  if exists (select 1 from public.assessment_periods)
    or exists (select 1 from public.employees)
    or exists (select 1 from public.departments) then
    raise exception 'Orbit360 seed requires an empty test project with migrations applied';
  end if;
end;
$$;

insert into public.departments (id, name) values
  ('36000000-0000-4000-8000-000000001001', 'Engineering Demo'),
  ('36000000-0000-4000-8000-000000001002', 'Operations Demo');

insert into public.employees (id, name, email, position, department_id, is_leader, status)
select ('36000000-0000-4000-8000-' || lpad((2000 + n)::text, 12, '0'))::uuid,
  name, email, position, ('36000000-0000-4000-8000-' || lpad((1000 + dept)::text, 12, '0'))::uuid,
  leader, status
from (values
  (1, 'Dina Demo', 'dina@example.test', 'Engineer', 1, false, 'active'),
  (2, 'Rafi Demo', 'rafi@example.test', 'Engineer', 1, false, 'active'),
  (3, 'Sari Demo', 'sari@example.test', 'Analyst', 2, false, 'active'),
  (4, 'Nanda Demo', 'nanda@example.test', 'Analyst', 2, false, 'active'),
  (5, 'Bayu Demo', 'bayu@example.test', 'Engineer', 1, false, 'inactive'),
  (6, 'Maya Demo', 'maya@example.test', 'Engineering Lead', 1, true, 'active'),
  (7, 'Tono Demo', 'tono@example.test', 'Operations Lead', 2, true, 'active')
) e(n, name, email, position, dept, leader, status);

insert into public.assessment_periods (id, name, start_date, deadline, status, questionnaire_version_id)
values ('36000000-0000-4000-8000-000000003000', 'Orbit360 Demo', current_date - 7, current_date + 14, 'active',
  '36000000-0000-4000-8000-000000000100');

insert into public.assignments (id, period_id, evaluator_id, evaluatee_id, status, started_at, submitted_at, reopened_at)
select ('36000000-0000-4000-8000-' || lpad((3100 + n)::text, 12, '0'))::uuid,
  '36000000-0000-4000-8000-000000003000',
  ('36000000-0000-4000-8000-' || lpad((2000 + evaluator)::text, 12, '0'))::uuid,
  ('36000000-0000-4000-8000-' || lpad((2000 + evaluatee)::text, 12, '0'))::uuid,
  status, case when status <> 'not_started' then now() - interval '4 days' end,
  case when status = 'completed' then now() - interval '2 days' end,
  case when reopened then now() - interval '1 day' end
from (values
  (1, 1, 6, 'completed', false),
  (2, 2, 6, 'completed', false),
  (3, 3, 6, 'completed', false),
  (4, 4, 6, 'in_progress', true),
  (5, 1, 7, 'completed', false),
  (6, 2, 7, 'in_progress', false),
  (7, 3, 7, 'not_started', false)
) a(n, evaluator, evaluatee, status, reopened);

insert into public.responses (assignment_id, question_id, rating, text_answer)
select a.id, q.id,
  case when q.type = 'rating' then
    case when a.status = 'in_progress' then 5
         when a.evaluatee_id = '36000000-0000-4000-8000-000000002007' then 2
         else 3 + mod(q.position + ascii(right(a.id::text, 1)), 3) end
  end,
  case when q.type = 'text' then
    case q.position
      when 1 then 'Contoh fiktif: membantu tim menyelaraskan prioritas.'
      when 2 then 'Contoh fiktif: perjelas pembagian tanggung jawab.'
      else 'Contoh fiktif: lanjutkan diskusi rutin.'
    end
  end
from public.assignments a
join public.assessment_periods p on p.id = a.period_id
join public.questions q on q.version_id = p.questionnaire_version_id
where a.status = 'completed' or a.reopened_at is not null or (a.status = 'in_progress' and q.position in (3, 4));

commit;
