# 04 — UI to backend mapping

Every page, component, form, button, chart and filter in the current frontend, mapped to the operation in 03 that will serve it. Operation ids: **A** = Auth, **Q** = Query, **V** = View, **R** = RPC. “Local” means browser state only — no backend call.

“Today” describes the mock: one `Database` object in `localStorage`, read through `useDb()` and calculated in `src/domain/analytics.ts`.

## 1. Public

| UI element | File | Today | Backend operation |
|---|---|---|---|
| Landing: period name, deadline | `pages/LandingPage.tsx` | `db.periods` | None for anonymous visitors — show static text (03 §7) |
| Landing: “x of y submitted” | same | `completionStats()` | **Remove** (not available before sign-in) |
| Sign in · Employee / HR Admin tabs | `pages/LoginPage.tsx` | URL parameter `role` | Local |
| Sign in · Employee tab · Continue | same | `requestAccess()` lookup | A1 → R1 |
| Sign in · “not registered” error | same | lookup returns null | A1 / R1 `NOT_REGISTERED` |
| Sign in · HR Admin tab · Sign in | same | compare with `DEMO_ADMIN` | A2 |
| Sign in · “wrong email or password” | same | compare fails | A2 error or missing `hr_users` row |
| Demo emails / demo account shortcuts | same | derived from mock data | **Remove** |
| Sign out (both portals) | `EmployeeLayout`, `AdminLayout` | clear `sessionStorage` | A3 |
| Route guards | both layouts | flags in the store | Supabase session + profile (R1) / role (`hr_users`) |
| Loading skeleton, error state with **Try again** | `App.tsx` (`DataGate`) | wraps the one `load()` call | Per page: shown while that page’s own queries run or fail |
| Not found page | `pages/NotFoundPage.tsx` | route | Local |

## 2. Employee portal

| UI element | File | Today | Backend operation |
|---|---|---|---|
| Header name and avatar | `EmployeeLayout.tsx` | `db.employees` | R1 result |
| Welcome line, “x left to submit” | `MyAssessmentsPage.tsx` | own assignments | V1 (count by status) |
| Period name, deadline, days left | same | `getActivePeriod()` | Q1 |
| Completion %, assigned / completed / outstanding | same | `completionStats()` | V1 (counted in the browser; at most a handful of rows) |
| Assignment cards: name, position, department, status | same | join in memory | V1 |
| “x of 10 answered”, “Submitted {date}” | same | `answerProgress()` | V1 `answered_count`, `submitted_at` |
| Start / Resume / View buttons | same | navigation only | — |
| Empty states | same | derived | Q1 returns null / V1 returns no rows |
| 2,000-character counter, unsaved-changes warning | `QuestionCard.tsx`, `AssessmentFormPage.tsx` | form state | Local |
| Questionnaire header (evaluatee, progress) | `AssessmentFormPage.tsx` | assignment + employee | V1 row + local form state |
| Question cards, scale labels, examples | `QuestionCard.tsx` | `questionnaireVersions` | Q2 |
| Existing answers | `AssessmentFormPage.tsx` | `assignment.answers` | Q3 |
| Save draft | same | `saveDraft()` | R2 (draft) |
| Review answers (validation, review screen) | same + `schema.ts` | Zod | Browser only; rule re-checked in R2 (submit) |
| Submit → confirm → Yes, submit | same | `submitAssessment()` | R2 (submit) |
| Read-only mode, “Submitted …” banner | same | `status`, `submittedAt` | V1 + Q3 |
| “Period closed” banner | same | `period.status` | Q1 / period status on V1 |
| “HR reopened this assessment” banner | same | `reopenedAt` | V1 `reopened_at` |
| Confirmation page: time, progress, next assessment | `SubmissionConfirmationPage.tsx` | own assignments | V1 |

## 3. Admin portal

### 3.1 Layout

| UI element | File | Today | Backend operation |
|---|---|---|---|
| Sidebar links, collapse, mobile drawer | `AdminLayout.tsx` | routes, `localStorage` | Local |
| Role badge (HR Admin / HR Viewer) | same | `settings.adminRole` | `hr_users` own row (A2) |
| Settings · role select | `AdminSettingsDialog.tsx` | local setting | **Remove** (01 F3) |
| Settings · minimum responses | same | `updateSettings()` | Q7 |
| Settings · reset demo data | same | `reset()` | **Remove** |
| Portal switcher | `PortalSwitcher.tsx` | links | **Remove** for production |

### 3.2 Executive dashboard (`DashboardPage.tsx`)

| UI element | Today | Backend operation |
|---|---|---|
| Department filter | local state | parameter of R3 and R4; `eq('evaluatee_department_id', …)` on V1. Always means the **evaluated leader’s** department. |
| Metric: Employees | `db.employees` active count | Q4 with `count` (and `department_id` filter) |
| Metric: Evaluated leaders | distinct evaluatees | R4 length |
| Metrics: Assignments, Completed, Completion rate | `completionStats()` | V1 counted by status |
| Metric: Overall competency score, rating count | `overallScore()`, `totalRatings()` | R3 `overall`, sum of `count` |
| Key facts (highest, lowest, below 3.0) | `buildInsights()` | Derived in the browser from R3 `competencies` |
| Radar: competency overview | `competencyStats()` | R3 `competencies` |
| Bars: competency performance | same | R3 `competencies` |
| Stacked bars: rating distribution | same | R3 `distribution` |
| Donut: assessment completion | `completionStats()` | V1 |
| Grouped bars: department comparison + toggles | `departmentSummaries()` over **all** assignments (ignores the department filter) | R3 `departments` — always all departments; toggles are Local |
| Heatmap: leader × competency, “hidden” rows | `leaderSummaries()` + threshold | R4 |
| Heatmap link to a leader | route | — |
| Completion by evaluator department | `completionByEvaluatorDepartment()` on the filtered set | V1 (filtered by evaluatee department), grouped in the browser by `evaluator_department` |
| Responses received per leader | `leaderSummaries()` | R4 `submitted` / `assigned` |
| Outstanding assignments (first 8) | filter in memory | V1 `neq('status','completed')` `limit(8)` + count |
| Export | workbook from page data | Browser, from R3 + R4 results |

### 3.3 Individual results (`ResultsPage.tsx`, `IndividualReport.tsx`)

| UI element | Today | Backend operation |
|---|---|---|
| People list with score or hidden icon | `leaderSummaries()` | R4 |
| Header, metrics (average, vs organisation, responses, completion) | `buildIndividualReport()` | R5 |
| Bars and radar vs organisation average | same | R5 `competencies` |
| Area Kekuatan / Area Perbaikan / Umpan Balik Tambahan | `collectComments()` | R5 `comments` |
| “Results hidden” state | threshold check in React | R5 `hidden` (decided in the database) |
| Rating distribution | same | R5 `distribution` |
| Score table | same | R5 |
| Raw responses · Show (HR Admin) | filter in memory | R6 |
| Raw responses · “No access” (HR Viewer) | role check in React | role from `hr_users`; R6 refuses anyway |
| Export Excel / CSV (disabled while results are hidden) | workbook from page data | Browser, from R5 result |

### 3.4 Monitoring (`MonitoringPage.tsx`)

| UI element | Today | Backend operation |
|---|---|---|
| Table rows | join in memory | V1 |
| Search evaluator | string match | V1 `or(evaluator_name.ilike, evaluator_email.ilike)` |
| Leader and status filters | array filter | V1 `eq('evaluatee_id')`, `eq('status')` |
| Department filter (**evaluator’s** department — differs from the dashboard filter) | array filter | V1 `eq('evaluator_department_id')` |
| Leader filter options | derived | R4 or distinct from V1 |
| Summary line (completed / in progress / not started) | `completionStats()` | V1 counts for the filtered set |
| Pagination | slice | V1 `range()` with `count: 'exact'` |
| Reopen (+ confirm dialog) | `reopenAssessment()` | R7 |
| Reopen disabled for HR Viewer | role check | role from `hr_users`; R7 refuses anyway |
| Export | workbook | Browser, from V1 (all filtered rows) |

### 3.5 Assignments (`AssignmentsPage.tsx`)

| UI element | Today | Backend operation |
|---|---|---|
| Grouped list, search, pagination | in memory | V1 (grouping in the browser) |
| Assign manually · evaluator list, leader checkboxes | `db.employees` | Q4 (active employees; leaders) |
| Assign manually · “Already assigned” | in memory | V1 rows of that evaluator |
| Create assignments | `createAssignments()` | Q5 create |
| Upload Excel / CSV | parse → emails → ids → create | Browser parse, Q4 for the email map, Q5 create |
| Assign each team to its department leaders | builds pairs → create | Q4, Q5 create |
| Result toast (created / duplicates / invalid) | returned counts | Q5 (see 03) |
| Remove chip (x) | `removeAssignment()` | Q5 remove |
| Locked when period closed | `period.status` | Q1; also refused by RLS |
| Template download | static rows | Browser |

### 3.6 Employees (`EmployeesPage.tsx`)

| UI element | Today | Backend operation |
|---|---|---|
| Table, search, department/role filters, sort, pagination | in memory | Q4 list |
| Header counts | `db.employees` | Q4 with `count` |
| Add / Edit form | `saveEmployee()` | Q4 add / edit |
| Department select | `db.departments` | Q4 departments |
| Import (file → rows → result with skip reasons) | `importEmployees()` | Browser validation + Q4 import |
| Template download | static rows | Browser |

### 3.7 Questionnaire (`QuestionnairePage.tsx`)

| UI element | Today | Backend operation |
|---|---|---|
| Editor fields, reorder, add, delete, **Discard changes** | local state | Local until publish |
| Rating scale chips | `current.scale` | Q6 |
| Preview | local state | — |
| Publish as vN (+ change note) | `publishQuestionnaire()` | R8 |
| Version history, Current / Archived badge, “Used by”, **View** dialog | `db.questionnaireVersions`, `db.periods` | Q6 + Q1 (Current = highest version) |

## 4. Hardcoded data to replace

| Hardcoded today | Location | Replace with |
|---|---|---|
| All employees, departments, assignments, answers | `src/data/seed.ts`, `feedbackBank.ts` | Database rows (keep the seed only as a development fixture) |
| Questionnaire text and scale | `src/data/questionnaire.ts` | Q2 / Q6. The file remains the source for the initial SQL seed. |
| Benchmark `3` | `BENCHMARK` in `questionnaire.ts` | Stays a frontend constant (not configurable in the UI) |
| Demo admin email and password | `mockDataService.ts` | A2 |
| Admin role | `settings.adminRole` | `hr_users` |
| Threshold default 3 | seed | `app_settings` |
| Period name and dates | seed | Q1 |
| Session flags | `sessionStorage` | Supabase session |

## 5. Coverage check

Checked against every route in `App.tsx`, every `<Button>`, link, form, select, chart and dialog in `src/pages` and `src/components`.

- **Every UI element has an operation or is Local.** Items marked **Remove** are demo-only.
- **Moved into the database** (so the browser never receives other people’s individual answers): competency averages, distributions, overall score, per-leader and per-department scores, threshold hiding, comment lists — R3, R4, R5.
- **Stays in the browser**: completion counts from V1, key facts from R3, the employee’s own progress, all filtering/sorting of the ~50 employees and ~80 assignments if preferred.
- **Missing backend operations**: none.
- **Backend operations without a UI element**: none. (Period, department and HR-user maintenance have no screen and therefore no operation; they are done in the Supabase dashboard.)

### Redundant in the frontend after integration

| Item | Why |
|---|---|
| `DataService.load`, `reset`, `savePeriod`, `updateSettings({ adminRole })` | See 03 §4 |
| `usePeriodParam`, `PeriodSelect`, `PeriodStatusBadge` “draft” branch | One period |
| `previousPeriod` and related fields in `analytics.ts` | No previous period |
| `Employee.managerId`, `Employee.joinDate`, `Question.required`, `Assignment.updatedAt` | Not shown anywhere; not stored |
| Aggregation functions in `analytics.ts` | Replaced by R3–R5; `completionStats`, `answerProgress` and formatting helpers remain |

### Design canvas vs React app

The design canvas (nine artboards) is a visual reference only; the React app is the source of truth for behaviour. Differences that do **not** create backend requirements: canvas buttons such as Export, Add employee and Assign manually are drawn but inactive; tables show a sample of rows; the canvas dashboard has no department comparison chart; every canvas assessment button opens the same sample questionnaire. The canvas still shows the name “Orbit360”.
