# 01 — Functional requirements

Source: review of the current frontend (`src/`), which runs entirely on mock data in the browser. This document records what the UI does today, the rules it applies, and what is incomplete or inconsistent. Nothing here is a new requirement; open questions are collected in section 7.

> Naming: the request calls the product **Orbit360**. The React build currently displays **“360 Feedback”**; the design canvas still shows “Orbit360”. The documents use “Orbit360”; see Q1.
>
> Status of this document: revised after cross-validation (see `06-cross-validation.md`). Sections 1–5 describe the UI **as it behaves today**. Section 7 separates what has been confirmed from what is still open; no open item has been turned into a requirement.

## 1. Roles

| Role | How they sign in today | What they can do |
|---|---|---|
| **Employee (evaluator)** | Email only on `/login`. The mock looks the email up among active employees. | See their own assignments, fill in, save draft, review, submit, view their submitted answers read-only. |
| **Evaluated leader** | Same as employee. | An employee with `isLeader = true`. Receives feedback. Has no screen of their own; if they have no assignments they see an empty list. |
| **HR Admin** | Email + password on `/login?role=admin` (one demo account checked in the browser). | Everything in the admin portal, including raw (identified) responses and reopening submitted assessments. |
| **HR Viewer** | Not a separate sign-in. It is a value an admin picks in the settings dialog. | Same as HR Admin except: no raw responses, cannot reopen. |

## 2. Pages and features

Routing is hash-based (`/#/…`).

### 2.1 Public

| Route | Page | Features |
|---|---|---|
| `/` | Landing | Period name, deadline, completion count; links to both portals. |
| `/login` | Sign in | Two tabs. **Employee**: email field, “not registered” error, demo email shortcuts. **HR Admin**: email + password, “wrong email or password” error, demo account shortcut. |
| `*` | Not found | Link back to landing. |

### 2.2 Employee portal (`/employee/…`, requires an employee session)

| Route | Page | Features |
|---|---|---|
| `/employee/assessments` | My assessments | Welcome by first name; period name; deadline with days left / overdue; own completion %; assigned / completed / outstanding counts; one card per person to evaluate (avatar, name, position, department, status, progress “x of 10 answered” or submitted date) with **Start / Resume / View Submitted Assessment**. Empty states for “no active period” and “no one to evaluate”. |
| `/employee/assessments/:assignmentId` | Questionnaire | Sticky header with evaluatee name, position, department, “x of 10 answered”, progress bar. Ten question cards in fixed order: rating cards (five options with labels, expandable behavioural examples) and text cards (textarea, 2,000-character counter). **Save draft**. **Review answers** → review screen → **Submit assessment** → confirmation dialog → submit. Read-only mode when submitted or when the period is not active. Banner when HR has reopened the assessment. Browser “unsaved changes” warning. |
| `/employee/assessments/:assignmentId/submitted` | Confirmation | Success message with submission time, own progress, shortcut to the next outstanding assessment. |

The respondent never types their own name or the evaluatee’s name; both come from the assignment.

### 2.3 Admin portal (`/admin/…`, requires an admin session)

| Route | Page | Features |
|---|---|---|
| `/admin` | Executive dashboard | Department filter (by the evaluated leader’s department; the department comparison chart always shows all departments); Excel export. Six overview metrics; three key facts (highest competency, lowest competency, competencies below 3.0); radar with 3.0 benchmark; average-score bars; rating distribution (counts per rating 1–5); completion donut; department comparison with per-department toggles; leader × competency heatmap with links to individual results; completion by evaluator department; responses per leader; first eight outstanding assignments with link to monitoring. |
| `/admin/results`, `/admin/results/:leaderId` | Individual results | List of evaluated leaders (department, responses/assigned, overall score or “hidden”). For the selected leader: overall score, difference from organisation, responses, completion; score per competency vs organisation average; written feedback (Area Kekuatan first, then Area Perbaikan and Umpan Balik Tambahan), anonymous; rating distribution; score table; raw responses (HR Admin only); export to Excel or CSV. Results hidden below the minimum-response threshold; export is disabled while hidden. |
| `/admin/monitoring` | Monitoring | All assignments with evaluator, department, evaluatee, status, started and completed timestamps. Filters: evaluator search, leader, **evaluator’s** department, status. Pagination (12). Export. **Reopen** a submitted assessment (HR Admin only, with confirmation). |
| `/admin/assignments` | Assignments | List grouped by evaluator with their evaluatees; search; pagination (8). **Assign manually** (one evaluator → one or more leaders). **Bulk**: upload Excel/CSV (`Evaluator Email`, `Evaluatee Email`), or “assign each team to its department leaders”. Download template. Remove an assignment that is not submitted. Locked when the period is closed. |
| `/admin/employees` | Employees | Search, department filter, role filter, sortable columns, pagination (10). Add / edit (name, email, position, department, evaluated-leader flag, active flag). Import from Excel/CSV with per-row skip reasons; download template. |
| `/admin/questionnaire` | Questionnaire | Edit title, question name, type (rating / textarea), description, behavioural examples; reorder; add; delete; discard changes. Preview. Publish as a new version with a change note. Version history with read-only view. |
| (dialog) | Settings | Demo role (HR Admin / HR Viewer); minimum responses to show results (1–20); reset demo data. |

Shared: collapsible sidebar (mobile drawer), demo portal switcher, sign out, loading skeleton, error state with retry, toasts.

## 3. Business flows

**Employee**
1. Sign in with a registered email.
2. See the people assigned to them.
3. Open one, answer, optionally save a draft and return later.
4. Review all answers, confirm, submit. The assessment becomes read-only.
5. Return to the list; progress is updated.

**HR**
1. Maintain employees (add, edit, import) and mark who is an evaluated leader.
2. Create assignments (manual or bulk).
3. Monitor completion; reopen a submitted assessment when a correction is needed.
4. Read the dashboard and individual results; export.

## 4. Validations

| Where | Rule |
|---|---|
| Employee sign-in | Email required and well formed. Must match an **active** employee, case-insensitive. |
| Admin sign-in | Email and password required; must match the admin account. |
| Questionnaire — draft | No validation; any subset of answers may be saved. |
| Questionnaire — review/submit | All ten questions answered. Rating: integer 1–5. Text: non-empty after trimming, at most 2,000 characters. |
| Submit / save | Rejected if the assignment is already submitted. Only the assigned evaluator can open the assignment. Editable only while the period is active. |
| Employee form | Name ≥ 2 chars; valid email; position ≥ 2 chars; department required; email unique (case-insensitive). |
| Employee import | Name and email required; valid email; department must match an existing department name; existing email → update, new email → insert; “Is Leader” accepts true/yes/y/1/ya. |
| Assignment | Evaluator and evaluatee must exist and differ; the pair must be unique within the period; duplicates are skipped and counted. |
| Remove assignment | Not allowed when submitted. |
| Reopen | HR Admin only. Status returns to In Progress, `submittedAt` cleared, `reopenedAt` set; answers are kept. |
| Threshold setting | Integer 1–20. |
| Questionnaire editor | Each question needs a name and a description; at least one question. |

## 5. Calculation rules (as implemented in `src/domain/analytics.ts`)

- Only **submitted** assessments count. Drafts, not-started and reopened assessments are excluded.
- Competency average = mean of submitted ratings for that question. Missing is never zero.
- Overall score = equal-weight mean of the seven competency averages.
- Completion rate = submitted assignments ÷ all assignments.
- Text questions are never part of a score.
- No submitted responses → “N/A”.
- Expectation benchmark = 3.0 (“Memenuhi ekspektasi”).
- A leader’s scores and comments are hidden while their submitted responses are below the minimum-response threshold (default 3).
- “Evaluated leaders” = employees who have at least one assignment as evaluatee in the period (not the count of `isLeader` flags).
- Dashboard department filter selects assignments by the **evaluated leader’s** department. Within that selection, “completion by evaluator department” groups by the evaluator’s department. The department comparison chart ignores the filter.
- Individual results use the same functions as the dashboard: a leader’s overall score is the mean of their seven competency averages, and “vs organisation” compares it with the unfiltered organisation overall score. The two screens therefore always agree.
- Organisation and department figures include leaders who are below the threshold; only per-leader figures are hidden.
- Written comments are shown without respondent and sorted alphabetically so order does not reveal who wrote them.

## 6. Incomplete functionality and inconsistencies

| # | Finding | Impact |
|---|---|---|
| F1 | **Employee sign-in has no verification.** Typing any registered email opens that person’s assessments. | Anyone can read or submit as a colleague. Must be resolved before real use (Q2). |
| F2 | **Admin password is checked in the browser** and visible in the source. | Not security. Replace with Supabase Auth. |
| F3 | **HR Viewer is a self-service switch.** Any signed-in admin can make themselves HR Admin in the settings dialog. | The role must come from the database, not the UI. |
| F4 | **The whole dataset is loaded into the browser** (`load()` returns every employee, assignment and answer). Every access rule is enforced only in React. | Cannot be kept with a real backend; each page needs its own scoped query. |
| F5 | **No screen manages the assessment period.** Name, start date, deadline and status exist only in seed data. | The single period must be created and closed directly in the database (Q4). |
| F6 | **The deadline is informational.** Submissions are still accepted after it while the period is “active”; nothing closes the period automatically. | Rule needed (Q4). |
| F7 | **Questionnaire versioning cannot take effect once answering has started.** A new version applies only to a period with no started assignments; with one period it is never used. The editor also allows adding, deleting and retyping questions, which conflicts with “preserve the ten questions”. | Scope of the editor needs confirming (Q5). |
| F8 | **Question wording says “atasan Anda”** but assignments also pair people with leaders outside their reporting line (cross-department pairs in the demo data; manual assignment allows any active employee → any leader). | Wording or assignment rule needs confirming (Q6). |
| F9 | **Minimum-response threshold is not applied to department figures.** Finance and Human Resources have one leader each, so the department comparison shows that leader’s scores even when their individual results are hidden. Organisation averages also include below-threshold leaders. | Confidentiality gap (Q7). |
| F10 | **Raw responses identify the respondent to HR Admins**, while the employee screens say feedback is “reported anonymously”. | Needs an explicit decision (Q8). |
| F11 | **Reopen keeps no trace** of who reopened or why. Removing a draft assignment has no confirmation. | Audit gap (Q9). |
| F12 | **No autosave.** A draft is saved only with the Save draft button. | Acceptable if intended. |
| F13 | **Departments have no management screen.** The five departments are fixed; import rejects unknown names. | Maintained in the database unless a screen is wanted. |
| F14 | **Employees cannot be deleted**, only deactivated. Deactivating does not affect their existing assignments or submitted answers. | Rule needed for inactive evaluators/evaluatees (Q10). |
| F15 | **Unused model fields**: `managerId`, `joinDate`, question `required`, and “previous period” comparison code. | Should not be carried into the database. |
| F16 | **Demo-only elements**: portal switcher, demo email/account shortcuts, “Reset demo data”, landing page. | Remove or hide for production. |
| F17 | **Supabase mode supports HR sign-in, employee management, and assignments.** Employee assessments, questionnaire publishing, and results still use mock mode. | Remaining integration work. |
| F18 | **Exports are built in the browser** from data already loaded. | Works with a backend as long as the page’s query returns the same rows. |
| F19 | **SheetJS is pinned to the official CDN release (0.20.3).** | The package lock records the tarball and its integrity hash. |
| F20 | **Two department filters mean different things**: the dashboard filters by the evaluated leader’s department, Monitoring by the evaluator’s. | Label them, or align them (Q12). |
| F21 | **Product name differs** between the React build (“360 Feedback”) and the design canvas (“Orbit360”). | Q1. |
| F22 | **Design canvas is not a complete mockup**: several buttons are drawn but inactive, tables are samples, and it has no department comparison chart. | The React app is the behavioural reference (04 §5). |

### Missing pages

Nothing the current flows need is missing a screen, with these exceptions that depend on decisions:

- Assessment period settings (F5) — only if HR should change the deadline or close the period themselves.
- “Check your email” / code-entry step — required if employee sign-in becomes a magic link or one-time code (Q2).
- Admin password reset — required once admin sign-in uses real accounts.
- HR user management (who is HR Admin / HR Viewer) — can be done in the Supabase dashboard instead.

## 7. Confirmed requirements and open questions

### 7.1 Confirmed (stated in the brief or in later instructions)

| # | Requirement |
|---|---|
| C1 | One assessment period only; no period management screen. |
| C2 | All ten questions are mandatory; no “Wajib/Opsional” labels. |
| C3 | Questionnaire wording, order, behavioural examples and the five rating labels are preserved. |
| C4 | Employee sign-in: email only, no password; an email that is not in the database cannot enter; a registered email enters and sees the people they must evaluate. |
| C5 | HR Admin sign-in: email and password. |
| C6 | Respondent and evaluatee are taken from the assignment, never typed. |
| C7 | Save draft, review before submit, confirmation, read-only after submit. |
| C8 | Results use submitted assessments only; drafts excluded; missing ≠ zero; equal-weight overall score; N/A when empty; counts shown with averages. |
| C9 | One page for individual results with Area Kekuatan shown; respondents hidden by default; raw responses permission-controlled. |
| C10 | Configurable minimum-response threshold for showing anonymised results. |
| C11 | Key insights are short calculated facts; no narrative or assumption-based conclusions. No keyword/theme analysis. |
| C12 | No duplicate assignment within the period; manual and bulk assignment; reopen when authorised; completion timestamps. |
| C13 | Employee add/edit, search/filter/sort/paginate, bulk import from Excel/CSV. |
| C14 | Static frontend on GitHub Pages; Supabase as the only backend; no secrets in the frontend. |

### 7.2 Open — the design keeps today’s behaviour until answered

Documents 02–05 implement the **“Baseline”** column. Nothing in the “If confirmed” column is built in.

| # | Question | Baseline in 02–05 (today’s behaviour) | If confirmed |
|---|---|---|---|
| Q1 | Product name: Orbit360 or 360 Feedback? | No backend impact. | Rename canvas or code. |
| Q2 | C4 gives no proof of identity: anyone who knows a colleague’s email can read their draft and submit as them. Is a one-time link or code sent to that email acceptable (still no password)? | **Email only, exactly as C4.** The risk is documented in 05 §2.1. | Switch employee sign-in to a one-time email link/code; no schema change. |
| Q3 | Are two HR roles needed, or only HR Admin? | Two roles as in the UI (`hr_admin`, `hr_viewer`). | Drop `hr_users.role`. |
| Q4 | Should the deadline block submissions? | No. Answers are accepted while the period is `active`; HR sets it to `closed` in the Supabase dashboard. | Add a date check to `save_assessment`. |
| Q5 | Should HR be able to change the questionnaire at all (C3)? | Editor and versioning as in the UI: a new version can be published any time, but the period switches to it only if no assessment has been started. | Make the Questionnaire page read-only and drop `publish_questionnaire`. |
| Q6 | May people evaluate leaders who are not their superior (wording “atasan Anda”)? | Yes; any active employee can be assigned to any leader. | Restrict or reword. |
| Q7 | Department and organisation figures can reveal a leader who is below the threshold (F9). Hide them too? | No change: only per-leader figures are hidden. | Apply the threshold per department in `results_overview`. |
| Q8 | May HR Admins see who gave which rating (F10)? | Yes, HR Admin only, as in the UI. | Remove `results_raw_responses`. |
| Q9 | Record who reopened an assessment? | No. Only `reopened_at`, which the UI shows. | Add `reopened_by`. |
| Q10 | What happens to open assignments of a deactivated employee? | Nothing automatic: the employee cannot sign in; HR removes the assignments. | Add a rule. |
| Q11 | Should HR Viewer be read-only for employees, assignments and questionnaire? | No; the role only blocks raw responses, reopen and the threshold setting. | Tighten the policies. |
| Q12 | Should the two department filters mean the same thing (F20)? | Kept as they are. | Align in the UI. |
| Q13 | An HR Viewer can change the threshold, and setting it to 1 defeats it. Restrict to HR Admin? | Any HR role, as today. | One policy change. |
| Q14 | Reopening is possible after the period is closed, but the employee can then no longer edit. Block it? | Allowed, as today. | Add a check to `reopen_assessment`. |
