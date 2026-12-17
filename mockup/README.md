# 360 Feedback

A 360-degree employee feedback application: an **Employee Portal** for completing assessments and an **Admin Portal** with an executive analytics dashboard, individual reports and cycle management.

This phase is a fully interactive **frontend prototype**. It runs entirely in the browser on fictional data and deploys as a static site to GitHub Pages. The data layer is isolated behind a service interface so it can be replaced with Supabase.

> All employees, e-mail addresses and responses are invented. Nothing is sent to a server; demo changes are stored in your browser's `localStorage`.

## Stack

React 18 · TypeScript · Vite 5 · Tailwind CSS 3 · shadcn/ui components (Radix primitives) · Lucide · React Router (HashRouter) · React Hook Form + Zod · Recharts · SheetJS (`xlsx`) · Supabase JS SDK (prepared, not yet wired)

## Getting started

Requires Node.js 20+.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-checks, then builds static files into dist/
npm run preview    # serves the production build locally
npm run verify:data  # checks the demo dataset against the documented scenario
```

No backend, database or Docker is needed.

## Using the demo

Open the app and pick a portal. Sign-in has two roles on one page:

- **Employee** — company email only, no password. An email that is not registered is refused.
- **HR Admin** — email and password. Demo account: `hr.admin@arunika.example` / `360-feedback`.

The demo admin password is checked in the browser and is visible in the source, so it is **not** real protection; replace it with Supabase Auth (`signInWithPassword` plus a server-side role) before using real data.

**Employee Portal** — enter a registered e-mail address (the sign-in page lists three demo accounts in different states), choose a person to evaluate, answer the questionnaire, save a draft or review and submit. After submitting, the assessment list, admin dashboard, charts and reports all update immediately.

**Admin Portal**

| Page | What it does |
|---|---|
| Executive dashboard | Overview metrics, competency radar and bars against the 3.0 benchmark, rating distribution, department comparison, leader × competency heatmap, completion and three key facts. Filter by department. |
| Individual results | One page: pick a person, see their average scores from evaluators, Area Kekuatan and the other written feedback (anonymous), rating distribution, Excel/CSV export. |
| Monitoring | Every assignment with status and timestamps; reopen submitted assessments (HR Admin only). |
| Assignments | Manual and bulk (Excel/CSV or by department) evaluator → evaluatee mapping; duplicates are rejected. |
| Employees | Search, filter, sort, paginate, add/edit, bulk import from Excel/CSV. |
| Questionnaire | Edit questions, types, behavioural examples and order; preview; publish as a new version while keeping history. All questions are required. |

The gear icon in the admin top bar holds the **demo role** (HR Admin / HR Viewer), the **minimum-response threshold** for showing anonymised results, and **Reset demo data**.

### Demo scenario

48 employees (8 evaluated leaders + 40 evaluators) in 5 departments; one assessment period (Semester II 2026); 80 assignments — 60 completed, 10 in progress, 10 not started (75% completion, 420 competency ratings). The dataset is generated deterministically by `src/data/seed.ts`; `npm run verify:data` asserts these numbers.

The assessment runs as a single period, so there is no period management screen; the data model still supports more periods later. The deadline is 31 Dec 2026 — after that the employee view shows it as overdue; change it in `src/data/seed.ts`.

## Calculation rules

Implemented in `src/domain/analytics.ts` and used by every screen — no chart value is hard-coded.

- Only **submitted** assessments count. Drafts and reopened assessments are excluded.
- Competency average = mean of submitted ratings. Missing answers are never treated as zero.
- Overall score = equal-weight mean of the competency averages.
- Completion rate = completed assignments ÷ total assignments.
- Text questions never enter numeric scores.
- Averages are shown with response counts; `N/A` when there are no submitted responses.
- A leader's results and comments are hidden until the configurable minimum number of responses is reached.
- The dashboard shows calculated facts only (highest and lowest competency, competencies below 3.0). There is no generated narrative or interpretation of comments.

## Project structure

```
src/
  types/            Domain model (mirrors the planned database tables)
  data/             Questionnaire template, feedback bank, deterministic seed
  services/         DATA ACCESS — DataService interface, mock + Supabase stub
  domain/           BUSINESS LOGIC — pure calculation functions
  store/            App store (single snapshot) and actions
  lib/              Utilities, chart theme, Excel helpers, Supabase client
  components/
    ui/             shadcn/ui components
    charts/         Recharts wrappers
    questionnaire/  Question card + Zod schema builder
    dashboard/ layout/ shared/
  pages/
    employee/       Login, my assessments, questionnaire, confirmation
    admin/          Dashboard and management pages
scripts/verify-data.ts
.github/workflows/deploy.yml
```

UI components never touch storage: they read the snapshot via `useDb()`, compute with `domain/`, and mutate through `store/actions.ts` → `services/`.

## Deploying to GitHub Pages

1. Create a repository named **`360-feedback`** and push this project to the `main` branch.
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, which builds and publishes `dist/`.
4. The site is served at `https://<your-username>.github.io/360-feedback/`.

How it is made Pages-compatible:

- **Base path** — `vite.config.ts` uses `/360-feedback/` for production builds. The workflow sets `VITE_BASE_PATH` from the repository name, so renaming the repository still works. For a custom domain or a user site, set `VITE_BASE_PATH=/`.
- **Routing** — `HashRouter` (`/#/admin/...`), so deep links and refreshes work without server rewrites.
- **Assets** — referenced through Vite's base path; fonts are bundled (no external font requests).

## Supabase integration (next phase)

1. Copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, and `VITE_DATA_SOURCE=supabase`.
2. Implement the remaining methods in `src/services/supabaseDataService.ts` (the interface is `src/services/types.ts`). `requestAccess` already shows the passwordless flow with `auth.signInWithOtp`.
3. For GitHub Pages, add the URL and anon key as repository **variables** and pass them in the workflow's build step.

### Suggested schema

| Table | Columns |
|---|---|
| `departments` | `id`, `name` |
| `employees` | `id`, `name`, `email` (unique), `position`, `department_id`, `is_leader`, `manager_id`, `status`, `join_date`, `auth_user_id` |
| `questionnaire_versions` | `id`, `version`, `title`, `status`, `published_at`, `change_note`, `scale` (jsonb), `questions` (jsonb) |
| `assessment_periods` | `id`, `name`, `start_date`, `deadline`, `status`, `questionnaire_version_id` |
| `assignments` | `id`, `period_id`, `evaluator_id`, `evaluatee_id`, `status`, `started_at`, `updated_at`, `submitted_at`, `reopened_at`, **unique** (`period_id`, `evaluator_id`, `evaluatee_id`) |
| `responses` | `assignment_id`, `question_id`, `rating` (1–5, nullable), `text_answer`, **primary key** (`assignment_id`, `question_id`) |
| `app_settings` | `min_response_threshold` |

The prototype keeps answers inside each assignment for simplicity; in PostgreSQL they belong in `responses`.

### Row Level Security

Enable RLS on every table before exposing the anon key.

- **Evaluators** may select/update only assignments where `evaluator_id` is their own employee row, and only insert/update `responses` for those assignments while the period is active and the assignment is not submitted.
- **Nobody** reads other people's `responses` directly. Expose results through views or RPC functions that aggregate, apply the minimum-response threshold in SQL, and never return respondent identity.
- **HR roles** (a claim or a `user_roles` table) may read aggregated results; only `hr_admin` may read raw responses or reopen an assessment.
- Enforce the threshold and anonymity **in the database**. The frontend checks in this prototype are a demonstration, not a security boundary.

## Security notes

- Never commit `.env` files, and never put a Supabase **service-role** key in a `VITE_` variable, in this repository, or in a Pages build — everything in the frontend bundle is public.
- Do not load real employee assessment data into the mock dataset or a public repository.
- SheetJS is installed from npm (`xlsx@0.18.5`), which no longer receives updates there. It only parses files an administrator chooses to upload. Before production, install the current release from the SheetJS CDN as their documentation describes, or parse uploads server-side.

## Known limits of the prototype

- The demo "sign-in" is an e-mail lookup, and the admin role is a local setting — neither is real authentication.
- Data is per-browser. Use **Reset demo data** to return to the original scenario.
