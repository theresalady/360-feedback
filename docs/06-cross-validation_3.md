# 06 — Cross-validation report

Scope: the React frontend in `src/` (all routes, pages, components, forms, charts and the mock service), the nine design-canvas artboards, and documents 01–05. Every finding below has been applied to the documents; the “Fixed in” column says where.

Rule used for fixes: a document may state only (a) what the UI does today or (b) what has been confirmed (01 §7.1). Anything else is listed as an open question and **not** built into the design.

## 1. Result per check

| Check | Result after fixes |
|---|---|
| All mockup features and flows are in the functional requirements | Yes. Six items were missing or imprecise (G1–G6). |
| Database supports all UI needs and business rules | Yes. Table count was misstated; six unused columns/values removed (D1–D7). |
| APIs, view and RPCs match the database | Yes. They referred to removed columns and to two overlapping views (A1–A5). |
| Every page, field, button, filter, chart and action is mapped | Yes. Nine UI elements were not listed (M1). |
| Security and RLS cover employee and administrator access | Yes, but the employee sign-in design was built on an unconfirmed assumption and has been rewritten (S1–S5). |
| Dashboard and individual report calculations are consistent | Yes; two definitions were unstated (K1–K4). |
| No redundant table, API or feature | Two views → one; two save functions → one (R1–R4). |
| No requirement invented from an assumption | Eight assumptions had been built in; all reverted to today’s behaviour and listed as questions (U1–U8). |

## 2. Findings

### 2.1 Gaps in functional requirements (01)

| # | Finding | Fixed in |
|---|---|---|
| G1 | The dashboard department filter selects by the **evaluated leader’s** department, while the department comparison chart ignores the filter. Not stated. | 01 §2.3, §5 |
| G2 | Monitoring’s department filter is by the **evaluator’s** department — different meaning from the dashboard’s. | 01 §2.3, F20, Q12 |
| G3 | “Evaluated leaders” is counted from assignments, not from the `isLeader` flag. | 01 §5 |
| G4 | Export on Individual results is disabled while results are hidden. | 01 §2.3 |
| G5 | Questionnaire editor has “Discard changes”. | 01 §2.3 |
| G6 | The design canvas is not a complete mockup (inactive buttons, sample rows, no department comparison chart) and shows a different product name. | 01 F21, F22; 04 §5 |

### 2.2 Database design (02)

| # | Finding | Fixed in |
|---|---|---|
| D1 | Text said “eight tables”; the design has **nine**. | 02 intro |
| D2 | `employees.created_at` — not shown or used. | Removed |
| D3 | `hr_users.email` — duplicates the Auth account’s email. | Removed |
| D4 | `questionnaire_versions.status` + partial index — “current” is simply the highest version. | Removed |
| D5 | `assignments.updated_at` — no screen shows it. | Removed |
| D6 | `assignments.reopened_by` — added from an assumption (Q9). | Removed |
| D7 | Period status `draft` — cannot occur with one period and no period screen. | Removed |

### 2.3 API, view and RPC (03)

| # | Finding | Fixed in |
|---|---|---|
| A1 | `my_assignments` and `assignment_overview` were the same join twice. | One view V1 |
| A2 | `save_draft` and `submit_assessment` duplicated the same write. | One function R2 with `p_submit` |
| A3 | `results_overview` returned `hidden` per department — not today’s behaviour. | Removed (Q7) |
| A4 | `publish_questionnaire` refused once an assessment had started — not today’s behaviour. | Now as the UI: publishes, period switches only if nothing started (Q5) |
| A5 | It was unspecified that `departments` in `results_overview` ignores the filter, and what “leader” means in `results_leaders`. | 03 R3, R4 |

### 2.4 UI–API mapping (04)

| # | Finding | Fixed in |
|---|---|---|
| M1 | Not listed: sign-in tabs, loading/error/retry, not-found page, character counter and unsaved-changes warning, sidebar collapse and mobile drawer, Discard changes, version View dialog and Current/Archived badge, export-disabled state, the differing department filters. | 04 §1–§3 |
| M2 | Operation ids changed after A1/A2. | 04 renumbered |
| M3 | Redundant frontend code after integration was incomplete (`updatedAt`, `PeriodStatusBadge` draft branch, role setting). | 04 §5 |

### 2.5 Security (05)

| # | Finding | Fixed in |
|---|---|---|
| S1 | **Employee sign-in was designed as a one-time email link.** The confirmed requirement is email only. | 05 §2.1 rewritten: anonymous session + `employee_sign_in(email)`; the remaining impersonation risk is stated, not hidden |
| S2 | With anonymous sessions every visitor is `authenticated`, so “any authenticated user may read” policies would expose reference data to anyone. | 05 §3: every policy now requires HR or a bound employee |
| S3 | HR checks did not exclude anonymous sessions. | 05 §2.3 |
| S4 | Threshold update was restricted to HR Admin — tighter than the UI. | Reverted (Q13) |
| S5 | MFA recommendation and the sign-up hook were not requested. | Removed |

### 2.6 Calculation consistency

| # | Check | Result |
|---|---|---|
| K1 | Overall score on dashboard vs individual report | Same formula: mean of the seven competency averages; `org_overall` in R5 equals `overall` from R3 with no filter. |
| K2 | Competency average | Same source rows everywhere: ratings of assignments with status `completed`. |
| K3 | Completion | Dashboard, landing, employee home and individual report all use submitted ÷ assigned. |
| K4 | Threshold | Applied per leader in heatmap, list and detail. **Not** applied to organisation and department figures (today’s behaviour, Q7). |

### 2.7 Redundancy and over-engineering

| # | Item | Action |
|---|---|---|
| R1 | Two views | Merged |
| R2 | Two save functions | Merged |
| R3 | Six unused columns/values (D2–D7) | Removed |
| R4 | Auth hook, MFA, audit column | Removed |
| R5 | `hr_users.role` | Kept: it is the confirmed permission control for raw responses and reopen. Drop if only one HR role is wanted (Q3). |
| R6 | `publish_questionnaire` and questionnaire versioning | Kept because the screen exists; conflicts with “preserve the ten questions” (Q5). |
| R7 | `app_settings` as a table for one value | Kept: the threshold is confirmed as configurable. |

### 2.8 Assumptions that had been turned into requirements

All eight now follow today’s behaviour and are questions in 01 §7.2.

| # | Was built in | Now |
|---|---|---|
| U1 | One-time email link for employees | Q2 |
| U2 | Department figures hidden below threshold | Q7 |
| U3 | Questionnaire locked after first answer | Q5 |
| U4 | `reopened_by` audit column | Q9 |
| U5 | Threshold editable by HR Admin only | Q13 |
| U6 | Reopen refused when period closed | Q14 |
| U7 | Period status `draft` | Removed |
| U8 | MFA for HR | Removed |

## 3. Architecture check

| Layer | Design | Simple enough? |
|---|---|---|
| Frontend | React, TypeScript, Tailwind, HashRouter, static build on GitHub Pages | Unchanged |
| Backend | Supabase only: Auth, PostgREST queries, 1 view, 8 functions, RLS | No server, no Edge Function, no queue, no cache |
| Database | 9 tables, no stored aggregates | Each table maps to something visible |
| Secrets | Public URL + anon key only | Nothing to protect in the build |

## 4. Still unresolved (needs a decision, not more design)

1. **Q2 — employee identity.** With email only, a colleague’s assessment can be read and submitted by anyone who knows their email. This is the one issue that affects whether the results can be trusted.
2. **Q7 — small departments** reveal a hidden leader’s scores.
3. **Q5 — questionnaire editing** versus preserving the ten questions.
4. **Q8 — raw responses** versus the “anonymous” promise shown to employees.
5. **Q1 — product name** differs between the React build and the canvas.
6. Q3, Q4, Q6, Q9–Q14 — smaller rules, each with a stated baseline.
