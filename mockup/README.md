# 360 Feedback

A 360-degree employee feedback application: an **Employee Portal** for completing assessments and an **Admin Portal** with an executive analytics dashboard, individual reports and cycle management.

Mock mode runs on fictional data in the browser. Supabase mode supports HR sign-in, employee and assignment management, spreadsheet imports, employee assessments, the executive dashboard, individual reports, monitoring, and questionnaire publishing. The dashboard uses the active period or the latest closed period.

> All employees, e-mail addresses and responses are invented. Nothing is sent to a server; demo changes are stored in your browser's `localStorage`.

## Stack

React 18 · TypeScript · Vite 5 · Tailwind CSS 3 · shadcn/ui components (Radix primitives) · Lucide · React Router (HashRouter) · React Hook Form + Zod · Recharts · SheetJS (`xlsx`) · Supabase JS SDK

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
- **HR Admin** — email and password. Public demo account: `demo@mail.com` / `feedback360`. On a Supabase build, this account opens fictional data in the current browser tab. Sign out to return to the regular login.

The demo admin password is checked in the browser and is visible in the source, so it is **not** real protection; replace it with Supabase Auth (`signInWithPassword` plus a server-side role) before using real data.

**Employee Portal** — enter a registered e-mail address (the sign-in page lists three demo accounts in different states), choose a person to evaluate, answer the questionnaire, save a draft or review and submit. After submitting, the assessment list, admin dashboard, charts and reports all update immediately.

**Admin Portal**

| Page | What it does |
|---|---|
| Executive dashboard | Overview metrics, competency radar and bars against the 3.0 benchmark, rating distribution, leader × competency heatmap, completion, and calculated key facts. |
| Individual results | One page: pick a person, see their average scores from evaluators, Area Kekuatan and the other written feedback (anonymous), rating distribution, Excel/CSV export. |
| Monitoring | Every assignment with status and timestamps; reopen submitted assessments (HR Admin only). |
| Assignments | Manual and bulk (Excel/CSV or by department) evaluator → evaluatee mapping; duplicates are rejected. |
| Employees | Search, filter, sort, paginate, add/edit, bulk import from Excel/CSV. |
| Questionnaire | Edit questions, types, behavioural examples and order; preview; publish as a new version while keeping history. All questions are required. |

The gear icon in the admin top bar holds the **demo role** (HR Admin / HR Viewer), the **minimum-response threshold** for showing anonymised results, and **Reset demo data**.

### Demo scenario

48 employees (8 evaluated leaders + 40 evaluators) in 5 departments; one assessment period (Semester II 2026); 80 assignments — 60 completed, 10 in progress, 10 not started (75% completion, 420 competency ratings). The dataset is generated deterministically by `src/data/seed.ts`; `npm run verify:data` asserts these numbers.

The app uses one assessment cycle. It creates the cycle on the first assignment when the database starts empty.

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
  services/         DATA ACCESS — DataService interface, mock + Supabase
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
```

UI components never touch storage: they read the snapshot via `useDb()`, compute with `domain/`, and mutate through `store/actions.ts` → `services/`.

## Deploying to GitHub Pages

Follow the [repository deployment instructions](../README.md). The workflow at the repository root builds and publishes `mockup/dist/`. Vite uses the repository base path and HashRouter handles links such as `/#/admin/employees`.

## Spreadsheet import with Supabase

1. Apply the [Supabase migrations](../supabase/README.md) and create an HR account and departments.
2. For local development, copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_DATA_SOURCE=supabase`.
3. Sign in as HR. In **Employees → Import**, download the template or use the columns `Name`, `Email`, `Position`, `Department`, and `Is Leader`. Existing employees are matched by email regardless of case. Blank positions keep the current value or default to `Staff` for new employees. Invalid rows are listed by spreadsheet row number.
4. In **Assignments → Upload Excel / CSV**, use the Mapping 360 Feedback template. `Nama` and `Email` identify the evaluator who will fill out the assessments. Fill `Superior`, `Direct Reports 1–8`, and `Peers 1–24` with the people they should assess, one name or email per cell. Names that are new to the roster are added as evaluatees without requiring an email. Review the matches and skipped cells before confirming. Re-importing adds new evaluator–evaluatee pairs and updates the relationship for existing pairs in the current cycle while preserving answers and assignments outside the workbook. The existing `Evaluator Email` and `Evaluatee Email` format is also supported.

Use **Individual results → Download all results** for one Excel workbook with the current cycle’s employee summaries, competency scores, and anonymous comments. The summary includes employees without assignments. Scores and comments follow the individual report’s anonymity threshold.

## Security notes

- Never commit `.env` files, and never put a Supabase **service-role** key in a `VITE_` variable, in this repository, or in a Pages build — everything in the frontend bundle is public.
- Do not load real employee assessment data into the mock dataset or a public repository.

## Known limits of the prototype

- The demo "sign-in" is an e-mail lookup, and the admin role is a local setting — neither is real authentication.
- Data is per-browser. Use **Reset demo data** to return to the original scenario.
