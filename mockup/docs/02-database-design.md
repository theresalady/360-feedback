# 02 — Database design (PostgreSQL on Supabase)

Goal: the smallest schema that supports every screen in 01. **Nine tables** (the first version of this document said eight; that was a miscount). No table or column exists for something the UI does not show or a rule that has not been confirmed. Open questions refer to 01 §7.2.

Revised after cross-validation: removed `employees.created_at`, `hr_users.email`, `questionnaire_versions.status`, `assignments.updated_at`, `assignments.reopened_by` and the period status `draft` — none is used by a screen or a confirmed rule.

## 1. ERD

```mermaid
erDiagram
    departments ||--o{ employees : "has"
    employees ||--o{ assignments : "evaluates (evaluator_id)"
    employees ||--o{ assignments : "is evaluated (evaluatee_id)"
    assessment_periods ||--o{ assignments : "contains"
    questionnaire_versions ||--o{ assessment_periods : "used by"
    questionnaire_versions ||--o{ questions : "has"
    assignments ||--o{ responses : "has"
    questions ||--o{ responses : "answers"

    departments {
        uuid id PK
        text name UK
    }
    employees {
        uuid id PK
        text name
        citext email UK
        text position
        uuid department_id FK
        boolean is_leader
        text status
        uuid auth_user_id UK
    }
    hr_users {
        uuid auth_user_id PK
        text role
    }
    assessment_periods {
        uuid id PK
        text name
        date start_date
        date deadline
        text status
        uuid questionnaire_version_id FK
    }
    questionnaire_versions {
        uuid id PK
        int version UK
        text title
        timestamptz published_at
        text change_note
        jsonb scale
    }
    questions {
        uuid id PK
        uuid version_id FK
        smallint position
        text type
        text title
        text short_title
        text description
        text_array behavioral_examples
    }
    assignments {
        uuid id PK
        uuid period_id FK
        uuid evaluator_id FK
        uuid evaluatee_id FK
        text status
        timestamptz started_at
        timestamptz submitted_at
        timestamptz reopened_at
    }
    responses {
        uuid assignment_id PK,FK
        uuid question_id PK,FK
        smallint rating
        text text_answer
    }
    app_settings {
        boolean id PK
        smallint min_response_threshold
    }
```

## 2. Tables

Conventions: `uuid` primary keys default `gen_random_uuid()`; `timestamptz` everywhere; extension `citext` for case-insensitive email; status values as `text` with `CHECK` (simpler to change than enum types).

### 2.1 `departments`

Purpose: department names shown on every page and used by filters, the employee form and import.

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `name` | text | NOT NULL, UNIQUE |

### 2.2 `employees`

Purpose: everyone who can sign in to the employee portal or be evaluated. Master data for the Employees page.

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `name` | text | NOT NULL, `CHECK (char_length(trim(name)) >= 2)` |
| `email` | citext | NOT NULL, UNIQUE |
| `position` | text | NOT NULL |
| `department_id` | uuid | NOT NULL, FK → `departments(id)` ON DELETE RESTRICT |
| `is_leader` | boolean | NOT NULL DEFAULT false |
| `status` | text | NOT NULL DEFAULT `'active'`, `CHECK (status IN ('active','inactive'))` |
| `auth_user_id` | uuid | NULL, UNIQUE, FK → `auth.users(id)` ON DELETE SET NULL |

Indexes: unique on `email`; unique on `auth_user_id`; `(department_id)`.

`auth_user_id` is the Supabase Auth session the employee is currently signed in with; it is set by `employee_sign_in()` (03 R1, 05 §2.1). Not carried over from the mock: `managerId`, `joinDate` (no screen uses them).

### 2.3 `hr_users`

Purpose: which Supabase Auth accounts are HR and with which role. Replaces the demo role switch (01 F3).

| Column | Type | Constraints |
|---|---|---|
| `auth_user_id` | uuid | PK, FK → `auth.users(id)` ON DELETE CASCADE |
| `role` | text | NOT NULL, `CHECK (role IN ('hr_admin','hr_viewer'))` |

Rows are inserted by a project owner in the Supabase dashboard; there is no screen for it. HR users are not linked to `employees`: an HR person who must also evaluate someone signs in separately as an employee.

### 2.4 `questionnaire_versions`

Purpose: one row per published version of the questionnaire (Questionnaire page → Version history).

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `version` | integer | NOT NULL, UNIQUE |
| `title` | text | NOT NULL |
| `published_at` | timestamptz | NOT NULL DEFAULT now() |
| `change_note` | text | NOT NULL DEFAULT '' |
| `scale` | jsonb | NOT NULL — `[{ "score": 1, "label": "Sangat di bawah ekspektasi" }, … 5]` |

The **current** version (the one the editor opens and the history marks “Current”) is the row with the highest `version`; older rows are “Archived”. No status column is needed.

The rating scale is stored as JSON on the version because it is five fixed labels that no screen edits; a separate table would add a join for no benefit.

### 2.5 `questions`

Purpose: the ten questions of a version, in order. A table (not JSON) because `responses` must reference a question.

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `version_id` | uuid | NOT NULL, FK → `questionnaire_versions(id)` ON DELETE CASCADE |
| `position` | smallint | NOT NULL, `CHECK (position >= 1)` |
| `type` | text | NOT NULL, `CHECK (type IN ('rating','text'))` |
| `title` | text | NOT NULL |
| `short_title` | text | NULL (chart label, e.g. “EI & Communication”) |
| `description` | text | NOT NULL |
| `behavioral_examples` | text[] | NOT NULL DEFAULT `'{}'` |

Constraints: UNIQUE `(version_id, position)`. No `required` column: all questions are mandatory.

Seed: version 1 with the ten questions exactly as in `src/data/questionnaire.ts` (Indonesian wording, order and behavioural examples unchanged).

### 2.6 `assessment_periods`

Purpose: the single assessment cycle — its name, dates and status are shown on the landing page, employee home and dashboard, and its status decides whether answers can be changed.

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `name` | text | NOT NULL |
| `start_date` | date | NOT NULL |
| `deadline` | date | NOT NULL, `CHECK (deadline >= start_date)` |
| `status` | text | NOT NULL, `CHECK (status IN ('active','closed'))` |
| `questionnaire_version_id` | uuid | NOT NULL, FK → `questionnaire_versions(id)` ON DELETE RESTRICT |

Index: partial unique `(status) WHERE status = 'active'` — at most one active period.

Exactly one row is expected (C1). It is a table rather than constants in code because the name, dates and status are displayed, the status decides whether answers can be changed, and HR must be able to close the period without a deployment.

### 2.7 `assignments`

Purpose: who evaluates whom, and the state of that assessment. Drives the employee list, monitoring, completion metrics.

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `period_id` | uuid | NOT NULL, FK → `assessment_periods(id)` ON DELETE RESTRICT |
| `evaluator_id` | uuid | NOT NULL, FK → `employees(id)` ON DELETE RESTRICT |
| `evaluatee_id` | uuid | NOT NULL, FK → `employees(id)` ON DELETE RESTRICT |
| `status` | text | NOT NULL DEFAULT `'not_started'`, `CHECK (status IN ('not_started','in_progress','completed'))` |
| `started_at` | timestamptz | NULL |
| `submitted_at` | timestamptz | NULL |
| `reopened_at` | timestamptz | NULL |

Constraints:
- UNIQUE `(period_id, evaluator_id, evaluatee_id)` — no duplicate assignment.
- `CHECK (evaluator_id <> evaluatee_id)` — no self-assessment.
- `CHECK ((status = 'completed') = (submitted_at IS NOT NULL))` — status and timestamp cannot disagree.

Indexes: the unique index covers evaluator lookups; add `(evaluatee_id, status)` for results and `(period_id, status)` for completion counts.

### 2.8 `responses`

Purpose: one row per answered question of an assignment. Drafts and submitted answers live here; whether they count is decided by the assignment’s status.

| Column | Type | Constraints |
|---|---|---|
| `assignment_id` | uuid | PK part, FK → `assignments(id)` ON DELETE CASCADE |
| `question_id` | uuid | PK part, FK → `questions(id)` ON DELETE RESTRICT |
| `rating` | smallint | NULL, `CHECK (rating BETWEEN 1 AND 5)` |
| `text_answer` | text | NULL, `CHECK (char_length(text_answer) <= 2000)` |

Constraints:
- PRIMARY KEY `(assignment_id, question_id)` — one answer per question; a second submission cannot create duplicates.
- `CHECK ((rating IS NULL) <> (text_answer IS NULL))` — exactly one of the two.

Index: `(question_id)` for per-competency aggregation.

That the answer type matches the question type, and that all ten are present on submit, is checked in `save_assessment` (03 R2), because a `CHECK` cannot look at another table.

### 2.9 `app_settings`

Purpose: the one configurable value in the UI — minimum responses before results are shown.

| Column | Type | Constraints |
|---|---|---|
| `id` | boolean | PK DEFAULT true, `CHECK (id)` — single row |
| `min_response_threshold` | smallint | NOT NULL DEFAULT 3, `CHECK (min_response_threshold BETWEEN 1 AND 20)` |

## 3. How each UI need is covered

| UI need | Covered by |
|---|---|
| Employee sign-in by registered email | `employees.email`, `employees.status`, `employees.auth_user_id` |
| HR sign-in and role | Supabase Auth + `hr_users` |
| “People you are evaluating” with status and progress | `assignments` + `employees` + count of `responses` |
| Questionnaire text, order, examples, scale | `questionnaire_versions`, `questions` |
| Save draft / submit / read-only copy | `responses`, `assignments.status`, timestamps |
| Reopen with banner | `assignments.reopened_at` |
| Period name, deadline, active/closed | `assessment_periods` |
| Dashboard metrics, charts, heatmap, completion | Aggregates over `assignments`, `responses`, `questions`, `employees`, `departments` |
| Individual results and comments | Same, filtered by `evaluatee_id`, gated by `app_settings` |
| Monitoring list and timestamps | `assignments` + `employees` |
| Employee management and import | `employees`, `departments` |
| Assignment management, duplicate prevention | `assignments` unique constraint |
| Questionnaire editor and version history | `questionnaire_versions`, `questions` |
| Threshold setting | `app_settings` |

## 4. Deliberately not included

| Not included | Reason |
|---|---|
| Stored averages or dashboard tables | All figures are calculated from submitted responses at read time (60–100 assessments; no performance need). |
| Audit log table, `reopened_by` | Not in the UI and not confirmed (Q9). |
| Notifications, reminders | No such feature in the UI. |
| `manager_id`, `join_date`, `created_at`, `updated_at`, question `required`, weights, period status `draft`, version status | Unused by any screen. |
| Separate rating-scale table | Five fixed labels; JSON on the version is enough. |
| Draft table separate from responses | Status on the assignment already separates drafts from results. |

## 5. Checks made during cross-validation

| Check | Result |
|---|---|
| Every column is read or written by an operation in 03 | Yes, after the removals listed at the top. |
| Every operation in 03 only uses tables and columns defined here | Yes. |
| Dashboard and individual report read the same rows | Yes: both aggregate `responses` joined to `assignments.status = 'completed'` and `questions.type = 'rating'`. |
| One period (C1) | One row in `assessment_periods`; partial unique index on `active`. |
| Ten mandatory questions (C2) | Enforced on submit in `save_assessment`; no per-question flag. |
| Wording preserved (C3) | Version 1 is seeded from `src/data/questionnaire.ts` unchanged. |
| No duplicate assignment (C12) | UNIQUE `(period_id, evaluator_id, evaluatee_id)`. |
| No duplicate submission | PK on `responses` + status check under row lock. |

## 6. Depends on open questions

- Q3: if only one HR role is needed, `hr_users.role` is dropped.
- Q5: if HR must not edit the questionnaire, `questionnaire_versions` keeps a single row and `publish_questionnaire` is not built.
- Q9: `reopened_by` would be added only if confirmed.
- Employees are never hard-deleted (FKs are `RESTRICT`); they are set to `inactive`, as the UI does today.
