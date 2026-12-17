# 03 — API specification

Revised after cross-validation (`06-cross-validation.md`). Changes from the first version: one view instead of two; `save_draft` and `submit_assessment` merged into one function; employee sign-in follows the confirmed “email only” requirement; department hiding, publish lock and `reopened_by` removed because they were unconfirmed assumptions.

There is no custom backend server. The frontend calls Supabase directly with `@supabase/supabase-js`.

| Mechanism | Used when |
|---|---|
| **Supabase Auth** | Signing in and out. |
| **Query** (auto-generated REST via `supabase.from()`) | Plain reads and writes where Row Level Security alone gives the right answer. |
| **SQL View** | A join reused by several screens. `security_invoker`, so RLS still applies. |
| **RPC** (PostgreSQL function via `supabase.rpc()`) | Must be atomic, must validate across tables, or must return aggregates over rows the caller may not read. |
| **Edge Function** | Not needed (§6). |

Totals: 3 auth calls, 7 query groups, **1 view**, **8 RPCs**.

Error conventions: queries return PostgREST errors (`23505` unique, `23503` foreign key, `23514` check, `42501` blocked by RLS). RPCs raise an exception whose `message` is one of the codes listed; the frontend maps codes to user text.

---

## 1. Authentication

### A1. Employee sign-in — email only (C4)

1. `supabase.auth.signInAnonymously()` — gives the browser a session without any credential.
2. `supabase.rpc('employee_sign_in', { p_email })` (R1) — binds that session to the employee.

| | |
|---|---|
| Input | `email` — required, valid format (same Zod rule as today) |
| Result | The employee’s own profile; the session can now read that employee’s assignments |
| Errors | `NOT_REGISTERED` → “This email is not registered. Contact HR.” |

This is exactly the confirmed behaviour. It does **not** prove that the person typing the email owns it; see 05 §2.1 and Q2.

### A2. HR sign-in — email and password (C5)

`supabase.auth.signInWithPassword({ email, password })`, then `from('hr_users').select('role').maybeSingle()` (RLS returns only the caller’s own row).

| | |
|---|---|
| Result | Session + `role` (`hr_admin` or `hr_viewer`) |
| Errors | Invalid credentials → “Wrong email or password.”; signed in but no `hr_users` row → sign out, same message |

### A3. Sign out — `supabase.auth.signOut()`

---

## 2. Shared read

### V1. `assignment_overview` — SQL View

One row per assignment with both people resolved. RLS decides which rows a caller gets: an employee sees only their own assignments; HR sees all.

Columns: `assignment_id, period_id, status, started_at, submitted_at, reopened_at, evaluator_id, evaluator_name, evaluator_email, evaluator_position, evaluator_department_id, evaluator_department, evaluatee_id, evaluatee_name, evaluatee_position, evaluatee_department_id, evaluatee_department, answered_count`.

- `answered_count` = number of `responses` rows of the assignment. Because the view runs with the caller’s rights, it is correct for the evaluator (their own answers) and `0` for HR, who cannot read `responses`. Only the employee screens use it.
- Contains no answer content.
- Used by: employee list, questionnaire header, confirmation page, monitoring, assignments page, dashboard completion blocks, outstanding list.
- Filtering (`eq`, `ilike`), ordering and pagination (`range`, `count: 'exact'`) use normal query parameters.

---

## 3. Employee operations

### R1. `employee_sign_in(p_email text)` — RPC

| | |
|---|---|
| Behaviour | Finds the **active** employee with that email (case-insensitive) and sets `employees.auth_user_id = auth.uid()`. A later sign-in from another browser replaces the previous binding, so one employee has one session at a time. |
| Returns | `{ id, name, email, position, department_id, department_name }` |
| Errors | `NOT_REGISTERED` — no active employee with that email |

### Q1. Active period — Query

`from('assessment_periods').select('id,name,start_date,deadline,status,questionnaire_version_id').eq('status','active').maybeSingle()`

`null` → the “No active assessment period” state.

### Q2. Questionnaire of the period — Query

`from('questionnaire_versions').select('id,version,title,scale,questions(id,position,type,title,short_title,description,behavioral_examples)').eq('id', versionId).single()` — questions ordered by `position`.

### Q3. My answers for one assignment — Query

`from('responses').select('question_id,rating,text_answer').eq('assignment_id', id)`

Returns no rows (not an error) when the assignment is not the caller’s; the page then shows “Assessment not found”.

### R2. `save_assessment(p_assignment_id uuid, p_answers jsonb, p_submit boolean)` — RPC

One function for **Save draft** (`p_submit = false`) and **Submit** (`p_submit = true`), because both perform the same write and differ only in the final check.

`p_answers`: `[{ "question_id": "…", "rating": 4 }, { "question_id": "…", "text_answer": "…" }]`

| | |
|---|---|
| Behaviour | Locks the assignment row; replaces its responses with `p_answers`; sets `started_at` if empty. Draft: `status = 'in_progress'`. Submit: `status = 'completed'`, `submitted_at = now()`. All in one transaction. |
| Validation (always) | Caller is the evaluator; period is `active`; assignment is not `completed`; every `question_id` belongs to the period’s questionnaire version; rating is an integer 1–5 for rating questions; text ≤ 2,000 characters for text questions; blank text is dropped. |
| Validation (submit) | **All ten questions** of the version are answered (C2). |
| Returns | `{ status, submitted_at, answered_count }` |
| Errors | `ASSIGNMENT_NOT_FOUND` (also when it belongs to someone else), `PERIOD_NOT_ACTIVE`, `ALREADY_SUBMITTED`, `INVALID_ANSWER`, `INCOMPLETE_ANSWERS` (with missing question ids) |

---

## 4. HR operations

### R3. `results_overview(p_department_id uuid default null)` — RPC

Scores for the dashboard.

```json
{
  "responses": 60,
  "overall": 3.69,
  "competencies": [
    { "question_id": "…", "title": "Agility", "short_title": "Agility",
      "average": 3.70, "count": 60, "distribution": [1, 3, 20, 25, 11] }
  ],
  "departments": [
    { "department_id": "…", "name": "Engineering", "responses": 18, "overall": 3.6,
      "competencies": [ { "question_id": "…", "average": 3.9, "count": 18 } ] }
  ]
}
```

Rules (identical to `analytics.ts` today):
- Submitted assignments only.
- `competencies`, `overall`, `responses` are limited to leaders in `p_department_id` when given.
- `departments` always contains every department that has assignments, regardless of the filter (the comparison chart ignores the filter).
- `average` is `null` when `count = 0`; `overall` = mean of the non-null competency averages.
- No threshold is applied at this level (today’s behaviour; risk recorded as Q7).

Errors: `FORBIDDEN` if the caller is not in `hr_users`.

### R4. `results_leaders(p_department_id uuid default null)` — RPC

One row per **evaluated leader** = employee with at least one assignment as evaluatee in the period. Feeds the heatmap, “evaluated leaders” metric, “responses per leader” and the Individual results list.

Returns `[{ leader_id, name, position, department_id, department, assigned, submitted, in_progress, not_started, hidden, overall, competencies: [{ question_id, average, count }] }]`.

When `submitted < min_response_threshold`: `hidden = true`, `overall = null`, `competencies = []` (C10).

Errors: `FORBIDDEN`.

### R5. `results_leader_detail(p_leader_id uuid)` — RPC

```json
{
  "leader": { "id": "…", "name": "…", "position": "…", "department": "…" },
  "assigned": 10, "submitted": 8, "in_progress": 1, "not_started": 1,
  "threshold": 3, "hidden": false,
  "overall": 3.93, "org_overall": 3.69,
  "competencies": [
    { "question_id": "…", "title": "…", "short_title": "…",
      "average": 3.88, "count": 8, "distribution": [0,0,2,5,1], "org_average": 3.70 }
  ],
  "comments": [
    { "question_id": "…", "title": "Area Kekuatan", "items": ["…", "…"] }
  ]
}
```

Rules: `org_overall` and `org_average` are the same numbers `results_overview(null)` returns, so the two screens cannot disagree. When `hidden`, `overall`, `competencies` and `comments` are empty. Comments are text only — no respondent, no timestamp — sorted alphabetically, one group per text question in questionnaire order.

Errors: `FORBIDDEN`, `LEADER_NOT_FOUND`.

### R6. `results_raw_responses(p_leader_id uuid)` — RPC, HR Admin only (C9)

Returns `[{ assignment_id, evaluator_name, submitted_at, ratings: [{ question_id, rating }] }]` for submitted assignments. Not available while the leader’s results are hidden.

Errors: `FORBIDDEN` unless role is `hr_admin`.

### R7. `reopen_assessment(p_assignment_id uuid)` — RPC, HR Admin only (C12)

Sets `status = 'in_progress'`, `submitted_at = null`, `reopened_at = now()`. Answers are kept, as today.

Errors: `FORBIDDEN`, `ASSIGNMENT_NOT_FOUND`, `NOT_SUBMITTED`. As today, reopening is not blocked when the period is closed, although the employee can then no longer edit it (Q14).

### Q4. Employees and departments — Query

| Action | Call | Notes |
|---|---|---|
| List | `from('employees').select('id,name,email,position,is_leader,status,department_id,departments(name)')` | Search, filter, sort and pagination can stay in the browser (≈50 rows) or use `ilike` / `eq` / `order` / `range`. |
| Add | `insert({ name, email, position, department_id, is_leader, status })` | `23505` → “Another employee already uses this email address.” |
| Edit | `update({...}).eq('id', id)` | Same mapping. |
| Import | `upsert(rows, { onConflict: 'email' }).select('id')` | Rows validated in the browser first (required fields, email format, department name → id). Created vs updated is derived by comparing with the emails already loaded. |
| Departments | `from('departments').select('id,name').order('name')` | |

### Q5. Assignments — Query

| Action | Call | Notes |
|---|---|---|
| List | V1 `.eq('period_id', id)` | Grouping by evaluator in the browser, as today. |
| Create (manual, upload, by department) | `from('assignments').upsert(pairs, { onConflict: 'period_id,evaluator_id,evaluatee_id', ignoreDuplicates: true }).select('id')` | `created` = rows returned; `duplicates` = valid pairs sent − created; `invalid` (unknown email, same person) is counted in the browser before sending. |
| Remove | `from('assignments').delete().eq('id', id).select('id')` | RLS allows deleting only rows that are not `completed`; no row returned → “Submitted assessments cannot be removed.” |

### Q6. Questionnaire — Query + RPC

| Action | Call |
|---|---|
| Versions with questions | `from('questionnaire_versions').select('*, questions(*)').order('version', { ascending: false })` — first row is the current version |
| Publish | **R8** `publish_questionnaire(p_title text, p_change_note text, p_questions jsonb)` |

`p_questions`: ordered array of `{ type, title, short_title, description, behavioral_examples }`.

R8 behaviour (as the UI does today): in one transaction insert the new version (`version = max + 1`, scale copied) with its questions; if **no** assignment of the period has been started, point the period at the new version; otherwise the period keeps its version.
Validation: at least one question; each has a title and description; type is `rating` or `text`.
Errors: `FORBIDDEN`, `INVALID_QUESTION`.

Whether this operation should exist at all is Q5.

### Q7. Settings — Query

`from('app_settings').select('min_response_threshold').single()` and `update({ min_response_threshold }).eq('id', true)`. `23514` → “Enter a number from 1 to 20.” Any HR role may update it, as today (Q13).

---

## 5. Consistency checks

| Check | Result |
|---|---|
| Every operation uses only tables/columns in 02 | Yes |
| Every table in 02 is used by at least one operation | Yes (`departments` Q4; `employees` Q4, R1, V1; `hr_users` A2; `assessment_periods` Q1; `questionnaire_versions`, `questions` Q2, Q6, R8; `assignments` V1, Q5, R2, R7; `responses` Q3, R2–R6; `app_settings` Q7, R4–R6) |
| Dashboard and individual report use the same formulas | Yes — R3, R4, R5 share one definition of “submitted rating” and of the overall score |
| Duplicate operations | None after merging the two views and the two save functions |

### Mock operations that are removed, not replaced

| Mock operation | Reason |
|---|---|
| `load()` — whole database into the browser | Replaced by the scoped reads above (01 F4). |
| `reset()` | Demo only. |
| `updateSettings({ adminRole })` | The role comes from `hr_users`. |
| `savePeriod()` | No screen (C1). |

### Validation: browser and database

| Rule | Browser (Zod, as today) | Database |
|---|---|---|
| Email format / required | ✓ | `citext`, NOT NULL |
| Unique employee email | error mapping | UNIQUE |
| Rating 1–5, text ≤ 2,000 | ✓ | CHECK + R2 |
| All ten answered on submit | ✓ | R2 |
| One submission per assignment | disabled UI | row lock + status check in R2; PK on `responses` |
| Unique assignment, no self-assignment | pre-check | UNIQUE + CHECK |
| Threshold 1–20 | input limits | CHECK |
| Period must be active to answer | read-only mode | R2 |

## 6. Why no Edge Function

Every operation is a single-table write protected by RLS or a database function. Nothing needs a secret, an external service or the service-role key.

## 7. Open points

- Q2: if a one-time email link/code is accepted, A1 becomes `signInWithOtp` and R1 takes the email from the verified session instead of a parameter. Nothing else changes.
- Q5: R8 may be dropped.
- Q7: threshold on department figures in R3.
- Q8: R6 may be dropped.
- The landing page shows completion counts before sign-in. With RLS those are not available to visitors who are not signed in; the landing page must show static text only, or be removed.
