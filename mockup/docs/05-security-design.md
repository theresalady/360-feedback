# 05 — Security design

Revised after cross-validation (`06-cross-validation.md`). The first version designed employee sign-in around a one-time email link, which was an assumption. This version follows the **confirmed** requirement (email only) and states plainly what that does and does not protect.

Principle: the browser is not trusted. Rules are enforced in PostgreSQL (Row Level Security, constraints, functions). The React checks stay only as interface convenience.

## 1. Who may do what

| Capability | Employee | HR Viewer | HR Admin |
|---|:-:|:-:|:-:|
| Sign in | email only | email + password | email + password |
| See own profile and own assignments | ✓ | – | – |
| See name, position, department of the people they evaluate | ✓ | ✓ (all) | ✓ (all) |
| Read / write own answers before submitting | ✓ | – | – |
| Read own answers after submitting (read-only) | ✓ | – | – |
| Change answers after submitting | ✗ | ✗ | ✗ (must be reopened) |
| See anyone else’s answers | ✗ | ✗ | only “raw responses” |
| See aggregated results and anonymous comments | ✗ | ✓ | ✓ |
| Monitoring list | ✗ | ✓ | ✓ |
| Reopen a submitted assessment | ✗ | ✗ | ✓ |
| Manage employees, assignments, questionnaire | ✗ | ✓ | ✓ |
| Change the minimum-response threshold | ✗ | ✓ | ✓ |

This table is the current UI, unchanged. Note that an HR Viewer can change the threshold today, and lowering it to 1 defeats it (Q13). An evaluated leader has no access to their own results (no such screen exists). Visitors who are not signed in can read nothing.

## 2. Authentication

All sign-in goes through Supabase Auth. The frontend holds only the project URL and the public anon key. The service-role key is never used in the browser, the repository or the GitHub Pages build.

### 2.1 Employees — email only (confirmed requirement C4)

Flow: `signInAnonymously()` gives the browser a session with no credential; `employee_sign_in(email)` attaches that session to the active employee with that email. From then on RLS treats the session as that employee.

**What this protects**

- A visitor who does not know a registered email gets nothing.
- An employee session can only reach that one employee’s assignments and answers.
- No employee session can reach results, monitoring, other employees’ answers or any HR function.
- Signing in again elsewhere replaces the previous session for that employee.

**What this does not protect — must be accepted knowingly**

- **Anyone who knows or guesses a colleague’s email can sign in as that colleague**, read their draft and submitted answers, and submit assessments in their name. Company emails are usually predictable.
- A submitted assessment cannot be attributed with certainty to the real person.
- Rate limits on anonymous sign-ins and an optional CAPTCHA slow automated guessing; they do not stop a colleague who simply types a known address.

No database rule can close this gap, because the requirement gives the system nothing to verify. The fix that keeps “no password” is a one-time link or code sent to the email (Q2). It needs one extra screen (“check your email”) and no schema change: `employee_sign_in` would read the verified email from the session instead of accepting it as a parameter. **It is not part of this design until confirmed.**

### 2.2 HR — email and password (confirmed requirement C5)

- HR accounts are created by a project owner in the Supabase dashboard and given a row in `hr_users`. No self-registration; public sign-up is disabled.
- `signInWithPassword`; the frontend then reads the caller’s own `hr_users` row. No row → treated as a failed sign-in.
- HR sessions are never anonymous; every HR check also requires `is_anonymous = false`, so an employee session can never be mistaken for HR.

### 2.3 Where roles come from

Roles are read from tables at query time, never from anything the client sends:

```sql
-- SECURITY DEFINER, STABLE, search_path = ''
current_employee_id() -> uuid  -- employees.id where auth_user_id = auth.uid() and status = 'active'
is_hr()               -> bool  -- not anonymous and exists hr_users row for auth.uid()
is_hr_admin()         -> bool  -- is_hr() and role = 'hr_admin'
```

Every policy and function uses only these three helpers.

## 3. Row Level Security

RLS is enabled on **every** table; with no policy, access is denied. Privileges are granted to `authenticated` only (anonymous-session users are `authenticated` too, which is why every policy below depends on the helpers and none says “any signed-in user” for sensitive data). The `anon` role has no privileges.

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `departments` | `is_hr()` or `current_employee_id() is not null` | – | – | – |
| `employees` | `is_hr()`; or own row; or a person the caller is assigned to evaluate | `is_hr()` | `is_hr()` | – |
| `hr_users` | own row (`auth_user_id = auth.uid()`) | – | – | – |
| `assessment_periods` | `is_hr()` or `current_employee_id() is not null` | – | – | – |
| `questionnaire_versions`, `questions` | same as above | – (R8 only) | – | – |
| `assignments` | `is_hr()` or `evaluator_id = current_employee_id()` | `is_hr()`, period `active`, row starts as `not_started` with empty timestamps | – (R2, R7 only) | `is_hr()`, `status <> 'completed'`, period `active` |
| `responses` | only the evaluator of that assignment | – (R2 only) | – (R2 only) | – (R2 only) |
| `app_settings` | `is_hr()` | – | `is_hr()` | – |

Notes:

- **`responses` has no HR policy at all**, HR Admin included. HR reads results only through R3–R6.
- An evaluated leader has no policy on rows where they are the evaluatee, so they cannot see who was assigned to rate them.
- `employees.auth_user_id` is excluded from the column privileges of `authenticated`; only `employee_sign_in()` sets it.
- A session that has not completed `employee_sign_in` (or whose employee is `inactive`) has `current_employee_id() = null` and therefore reads nothing.
- “–” means no policy: the action is impossible through the API. Period, departments and HR users are maintained in the Supabase dashboard.
- The view `assignment_overview` is `security_invoker`, so it returns exactly what these policies allow.

## 4. Functions

All are `SECURITY DEFINER` with `SET search_path = ''`; `EXECUTE` is revoked from `public` and `anon` and granted to `authenticated`. Each starts with its own authorization check, because RLS does not apply inside a definer function.

| Function | First check | Guards against |
|---|---|---|
| R1 `employee_sign_in` | email belongs to an active employee | Entering with an unregistered or inactive email |
| R2 `save_assessment` | `evaluator_id = current_employee_id()`; period active; not completed; row locked | Writing another person’s assessment; editing after submit; double submit; incomplete submit |
| R3 `results_overview`, R4 `results_leaders`, R5 `results_leader_detail` | `is_hr()` | Employees reading results; threshold decided in SQL |
| R6 `results_raw_responses` | `is_hr_admin()` | HR Viewer or employee reading identified answers |
| R7 `reopen_assessment` | `is_hr_admin()` | Unauthorised reopening |
| R8 `publish_questionnaire` | `is_hr()` | Employees changing the questionnaire |

## 5. Protecting confidential results

| Risk | Control |
|---|---|
| An employee reads other people’s answers | `responses` is readable only by the evaluator of that assignment. |
| A leader finds out who rated them or how | No policy for evaluatees; no leader-facing screen. |
| HR identifies a respondent in a small group | Per-leader scores and comments are withheld below `min_response_threshold`, decided in SQL. |
| Comments reveal the author by order or time | Text only, sorted alphabetically, no timestamps or ids. |
| HR Viewer calls the API directly for raw answers | R6 checks `is_hr_admin()`; there is no table access to fall back on. |
| Unfinished work in results | Every results function filters `assignments.status = 'completed'`; drafts and reopened assessments are excluded. |
| Whole dataset in the browser | The `load()` snapshot is removed; each page requests only what it shows. |
| Exports leak more than the screen | Exports are built from what the page already received. |

Known exposures that remain **by current design** (each needs a decision, none is “fixed” silently):

- Q2 — employee impersonation by email (§2.1).
- Q7 — department and organisation figures include leaders below the threshold; a department with a single leader reveals that leader’s scores.
- Q8 — HR Admins can see who gave which rating.
- Free-text comments can identify their author by content; no technical control removes that.

## 6. Preventing unauthorised, duplicate and modified submissions

| Threat | Control |
|---|---|
| Submitting from a session that is not bound to the evaluator | R2 requires `evaluator_id = current_employee_id()`; the id is derived from the session, never passed in. (Limit: §2.1.) |
| Submitting for someone not assigned to you | An assignment row must exist; employees cannot create assignments. |
| Submitting twice | Status check under row lock → `ALREADY_SUBMITTED`; primary key `(assignment_id, question_id)` prevents duplicate rows. |
| Duplicate assignments | UNIQUE `(period_id, evaluator_id, evaluatee_id)`. |
| Self-assessment | CHECK `evaluator_id <> evaluatee_id`. |
| Editing after submission | No direct write to `responses` or `assignments`; R2 refuses when `completed`. Only R7 (HR Admin) reverses it, and it sets `reopened_at`. |
| Editing after the period is closed | R2 requires `status = 'active'`. |
| Out-of-range or wrong-type answers | CHECK constraints plus per-question validation in R2. |
| Tampering with status or timestamps | Clients cannot write those columns; functions set them with `now()`. |
| HR altering answers | HR has no write path to `responses`. |

## 7. Deployment and secrets

- GitHub Pages serves static files only.
- Repository variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — public by design, safe only because RLS is on for every table.
- Never in the repository, workflow or any `VITE_` variable: service-role key, database password, JWT secret.
- Supabase Auth settings: enable anonymous sign-ins (needed for §2.1); disable public email sign-up; set Site URL to the GitHub Pages URL; keep rate limits on.
- Remove before production: demo admin credentials, demo email shortcuts, portal switcher, role switch, “Reset demo data”.
- No real assessment data in the mock seed or a public repository.

## 8. Verification before go-live

1. Not signed in: every table and function is denied.
2. Anonymous session before `employee_sign_in`: every table returns nothing.
3. Employee A: `responses` and `assignment_overview` return only A’s rows; B’s assignment id returns nothing.
4. Employee A: `save_assessment` with nine answers and `p_submit = true` → `INCOMPLETE_ANSWERS`; second submit → `ALREADY_SUBMITTED`; on B’s assignment → `ASSIGNMENT_NOT_FOUND`.
5. Employee A: R3–R8 → `FORBIDDEN`.
6. Evaluated leader: sees no assignment where they are the evaluatee.
7. HR Viewer: `select * from responses` returns nothing; R6 and R7 are refused.
8. HR Admin: a leader below the threshold comes back `hidden` with no scores or comments from R4 and R5; R6 refuses for that leader.
9. Inactive employee: `employee_sign_in` → `NOT_REGISTERED`; an old session reads nothing.

## 9. Decisions still needed

| # | Decision | Built in this design |
|---|---|---|
| Q2 | Verify the employee’s email with a one-time link/code | **No** — email only, as confirmed |
| Q3 | Keep two HR roles | Yes, as in the UI |
| Q7 | Threshold on department figures | No, as today |
| Q8 | HR Admin may see identified raw responses | Yes, as today |
| Q9 | Record who reopened | No |
| Q11 | HR Viewer read-only for master data | No, as today |
| Q13 | Only HR Admin may change the threshold | No, as today |
| Q14 | Refuse reopening once the period is closed | No, as today |

## References

- Supabase — Anonymous sign-ins (`signInAnonymously`, `is_anonymous` claim): https://supabase.com/docs/guides/auth/auth-anonymous
- Supabase — Restrict anonymous user access in RLS: https://supabase.com/docs/guides/auth/auth-anonymous/access-control
- Supabase — Passwordless email sign-in, relevant only if Q2 is confirmed: https://supabase.com/docs/guides/auth/auth-email-passwordless
