import { createRng, type Rng } from '@/lib/rng'
import type { Answers, Assignment, AssessmentPeriod, Database, Department, Employee } from '@/types'
import { FEEDBACK_BANK } from './feedbackBank'
import { INITIAL_QUESTIONNAIRE, QUESTION_IDS } from './questionnaire'

/**
 * Deterministic demo dataset. Everything the UI shows (metrics, charts,
 * tables, reports) is calculated from what this function returns — no chart
 * value is hard-coded anywhere else.
 *
 * Scenario: 48 fictional employees (8 evaluated leaders + 40 evaluators),
 * 5 departments, one assessment period with 80 assignments
 * (60 completed / 10 in progress / 10 not started → 420 ratings).
 */

export const SCHEMA_VERSION = 4
const SEED = 360_2026
const EMAIL_DOMAIN = 'arunika.example'

export const DEPARTMENTS: Department[] = [
  { id: 'dep-eng', name: 'Engineering' },
  { id: 'dep-prd', name: 'Product' },
  { id: 'dep-ops', name: 'Operations' },
  { id: 'dep-fin', name: 'Finance' },
  { id: 'dep-hr', name: 'Human Resources' },
]

const RATING_IDS = [
  QUESTION_IDS.agility,
  QUESTION_IDS.customerFocus,
  QUESTION_IDS.excellence,
  QUESTION_IDS.stewardship,
  QUESTION_IDS.eiCommunication,
  QUESTION_IDS.leadership,
  QUESTION_IDS.businessAcumen,
] as const

interface LeaderSeed {
  name: string
  position: string
  dept: string
  /** Underlying tendency per competency, in RATING_IDS order. */
  profile: number[]
}

const LEADERS: LeaderSeed[] = [
  { name: 'Bagus Prasetyo', position: 'VP of Engineering', dept: 'dep-eng', profile: [4.2, 3.4, 4.3, 3.6, 2.9, 3.5, 3.6] },
  { name: 'Ratna Kusumawati', position: 'Engineering Manager', dept: 'dep-eng', profile: [3.6, 3.8, 3.9, 4.2, 4.4, 4.1, 3.2] },
  { name: 'Dimas Anggoro', position: 'Head of Product', dept: 'dep-prd', profile: [4.4, 4.5, 3.8, 3.7, 3.9, 3.8, 4.3] },
  { name: 'Larasati Wibowo', position: 'Product Design Lead', dept: 'dep-prd', profile: [3.9, 4.2, 3.6, 3.9, 4.1, 3.3, 3.0] },
  { name: 'Hendra Gunawan', position: 'Head of Operations', dept: 'dep-ops', profile: [2.6, 3.3, 3.5, 3.4, 2.5, 2.7, 3.4] },
  { name: 'Sekar Ayuningtyas', position: 'Operations Manager', dept: 'dep-ops', profile: [3.4, 4.0, 4.1, 4.3, 3.9, 3.7, 3.3] },
  { name: 'Yohanes Tanuwijaya', position: 'Finance Director', dept: 'dep-fin', profile: [2.8, 3.0, 4.4, 3.9, 3.0, 3.2, 4.5] },
  { name: 'Maya Pangaribuan', position: 'Head of People', dept: 'dep-hr', profile: [3.8, 4.1, 3.7, 4.4, 4.6, 4.2, 3.4] },
]

const EVALUATORS: Record<string, { names: string[]; positions: string[] }> = {
  'dep-eng': {
    names: ['Adi Nugroho', 'Citra Maharani', 'Fajar Ramadhan', 'Gita Permatasari', 'Ilham Saputra', 'Kevin Hartono', 'Nadia Rahmawati', 'Rizky Firmansyah', 'Stefani Wijaya', 'Wahyu Santoso'],
    positions: ['Software Engineer', 'Senior Software Engineer', 'QA Engineer', 'DevOps Engineer', 'Data Engineer'],
  },
  'dep-prd': {
    names: ['Anisa Fitriani', 'Bayu Aditya', 'Clara Susanto', 'Farhan Maulana', 'Intan Puspita', 'Michael Halim', 'Putri Anjani', 'Yudha Pratama'],
    positions: ['Product Manager', 'Associate Product Manager', 'UX Designer', 'UX Researcher', 'Product Analyst'],
  },
  'dep-ops': {
    names: ['Agus Setiawan', 'Dewi Lestari', 'Eko Purnomo', 'Fitri Handayani', 'Joko Susilo', 'Lina Marlina', 'Novi Anggraini', 'Rudi Hermawan', 'Siti Nurhaliza', 'Tono Wijayanto'],
    positions: ['Operations Analyst', 'Operations Supervisor', 'Logistics Coordinator', 'Customer Support Lead', 'Procurement Officer'],
  },
  'dep-fin': {
    names: ['Andreas Lim', 'Dian Kartika', 'Felicia Gunadi', 'Irfan Hakim', 'Monica Tjandra', 'Reza Pahlevi'],
    positions: ['Financial Analyst', 'Accountant', 'Tax Specialist', 'Treasury Officer'],
  },
  'dep-hr': {
    names: ['Ayu Wulandari', 'Benny Sihombing', 'Desi Rahayu', 'Galih Permana', 'Kartika Sari', 'Theresia Manurung'],
    positions: ['HR Business Partner', 'Talent Acquisition Specialist', 'Learning & Development Officer', 'Compensation Analyst'],
  },
}

/** Completion lag per department so the breakdown is not uniform. */
const DEPT_LAG: Record<string, number> = {
  'dep-eng': 0,
  'dep-prd': -0.12,
  'dep-ops': 0.1,
  'dep-fin': 0.14,
  'dep-hr': -0.2,
}

const emailFor = (name: string) => `${name.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.')}@${EMAIL_DOMAIN}`
const pad = (n: number, width = 3) => String(n).padStart(width, '0')
const clampScore = (n: number) => Math.min(5, Math.max(1, Math.round(n)))

function isoAt(base: string, dayOffset: number, rng: Rng) {
  const d = new Date(`${base}T00:00:00.000Z`)
  d.setUTCDate(d.getUTCDate() + dayOffset)
  d.setUTCHours(rng.int(1, 10), rng.int(0, 59), 0, 0) // 08:00–17:59 WIB
  return d.toISOString()
}

function buildEmployees(rng: Rng): Employee[] {
  const employees: Employee[] = LEADERS.map((l, i) => ({
    id: `emp-${pad(i + 1)}`,
    name: l.name,
    email: emailFor(l.name),
    position: l.position,
    departmentId: l.dept,
    isLeader: true,
    managerId: null,
    status: 'active',
    joinDate: `${rng.int(2014, 2020)}-${pad(rng.int(1, 12), 2)}-${pad(rng.int(1, 28), 2)}`,
  }))
  let n = LEADERS.length
  for (const dept of DEPARTMENTS) {
    const deptLeaders = employees.filter((e) => e.isLeader && e.departmentId === dept.id)
    EVALUATORS[dept.id].names.forEach((name, i) => {
      n += 1
      employees.push({
        id: `emp-${pad(n)}`,
        name,
        email: emailFor(name),
        position: EVALUATORS[dept.id].positions[i % EVALUATORS[dept.id].positions.length],
        departmentId: dept.id,
        isLeader: false,
        managerId: deptLeaders[i % deptLeaders.length].id,
        status: 'active',
        joinDate: `${rng.int(2018, 2025)}-${pad(rng.int(1, 12), 2)}-${pad(rng.int(1, 28), 2)}`,
      })
    })
  }
  return employees
}

/** Each evaluator rates two leaders → 40 × 2 = 80 assignments per period. */
function buildPairs(employees: Employee[]): Array<[evaluatorId: string, evaluateeId: string]> {
  const leadersOf = (dept: string) => employees.filter((e) => e.isLeader && e.departmentId === dept).map((e) => e.id)
  const evaluatorsOf = (dept: string) => employees.filter((e) => !e.isLeader && e.departmentId === dept).map((e) => e.id)
  const [eng1, eng2] = leadersOf('dep-eng')
  const [prd1, prd2] = leadersOf('dep-prd')
  const [fin] = leadersOf('dep-fin')
  const [hr] = leadersOf('dep-hr')
  const pairs: Array<[string, string]> = []

  // Departments with two leaders: every team member rates both.
  for (const dept of ['dep-eng', 'dep-prd', 'dep-ops']) {
    const [a, b] = leadersOf(dept)
    for (const ev of evaluatorsOf(dept)) pairs.push([ev, a], [ev, b])
  }
  // Finance and HR have one leader each; the second assignment is a
  // cross-functional partner the team works with.
  const finCross = [prd1, prd1, prd2, prd2, hr, hr]
  evaluatorsOf('dep-fin').forEach((ev, i) => pairs.push([ev, fin], [ev, finCross[i]]))
  const hrCross = [fin, fin, fin, fin, eng1, eng2]
  evaluatorsOf('dep-hr').forEach((ev, i) => pairs.push([ev, hr], [ev, hrCross[i]]))
  return pairs
}

function generateRatings(profile: number[], bias: number, rng: Rng): number[] {
  return profile.map((mean) => clampScore(mean + bias + rng.normal() * 0.78))
}

/** Every submitted assessment answers all three text questions, consistent with its ratings. */
function writtenFeedback(ratings: number[], rng: Rng, counters: Record<string, number>, leaderId: string): Answers {
  const order = RATING_IDS.map((q, i) => ({ q, r: ratings[i], t: rng.next() }))
  const take = (pool: string[], key: string) => {
    const k = `${leaderId}:${key}`
    const idx = counters[k] ?? rng.int(0, pool.length - 1)
    counters[k] = idx + 1
    return pool[idx % pool.length]
  }
  const used = (key: string) => counters[`${leaderId}:${key}:n`] ?? 0
  const mark = (key: string) => (counters[`${leaderId}:${key}:n`] = used(key) + 1)
  // Prefer the best/worst rated competency whose comments have not all been used for this leader.
  const choose = (sorted: typeof order, prefix: string, bank: Record<string, string[]>) => {
    const pick = sorted.find((c) => used(`${prefix}:${c.q}`) < bank[c.q].length) ?? sorted[0]
    mark(`${prefix}:${pick.q}`)
    return take(bank[pick.q], `${prefix}:${pick.q}`)
  }
  return {
    [QUESTION_IDS.strengths]: choose([...order].sort((a, b) => b.r - a.r || a.t - b.t), 's', FEEDBACK_BANK.strengths),
    [QUESTION_IDS.improvements]: choose([...order].sort((a, b) => a.r - b.r || a.t - b.t), 'i', FEEDBACK_BANK.improvements),
    [QUESTION_IDS.additional]: take(FEEDBACK_BANK.additional, 'a'),
  }
}

interface PeriodPlan {
  period: AssessmentPeriod
  completed: number
  inProgress: number
  /** Shift applied to every leader profile (history differs from today). */
  profileShift: (leaderIndex: number, competencyIndex: number) => number
  spanDays: number
}

function buildAssignments(plan: PeriodPlan, employees: Employee[], pairs: Array<[string, string]>, rng: Rng): Assignment[] {
  const byId = new Map(employees.map((e) => [e.id, e]))
  const leaderIndex = new Map(employees.filter((e) => e.isLeader).map((e, i) => [e.id, i]))
  const evaluatorBias = new Map<string, number>()
  const counters: Record<string, number> = {}

  // Rank assignments by "how early this person tends to respond".
  const ranked = pairs
    .map((pair, i) => ({ pair, i, score: rng.next() + (DEPT_LAG[byId.get(pair[0])!.departmentId] ?? 0) }))
    .sort((a, b) => a.score - b.score)
  const statusByIndex = new Map<number, Assignment['status']>()
  ranked.forEach((r, rank) => {
    statusByIndex.set(r.i, rank < plan.completed ? 'completed' : rank < plan.completed + plan.inProgress ? 'in_progress' : 'not_started')
  })

  return pairs.map(([evaluatorId, evaluateeId], i) => {
    if (!evaluatorBias.has(evaluatorId)) evaluatorBias.set(evaluatorId, rng.normal() * 0.32)
    const li = leaderIndex.get(evaluateeId)!
    const profile = LEADERS[li].profile.map((v, ci) => v + plan.profileShift(li, ci))
    const ratings = generateRatings(profile, evaluatorBias.get(evaluatorId)!, rng)
    const status = statusByIndex.get(i)!
    const startDay = rng.int(1, Math.max(2, plan.spanDays - 6))
    const base: Assignment = {
      id: `asg-${plan.period.id.replace('per-', '')}-${pad(i + 1)}`,
      periodId: plan.period.id,
      evaluatorId,
      evaluateeId,
      status,
      answers: {},
      startedAt: null,
      updatedAt: null,
      submittedAt: null,
      reopenedAt: null,
    }
    if (status === 'not_started') return base

    const startedAt = isoAt(plan.period.startDate, startDay, rng)
    if (status === 'in_progress') {
      // A draft: some ratings filled in, maybe one text answer.
      const answers: Answers = {}
      const filled = rng.int(2, 5)
      RATING_IDS.slice(0, filled).forEach((q, qi) => (answers[q] = ratings[qi]))
      if (rng.next() < 0.5) answers[QUESTION_IDS.strengths] = writtenFeedback(ratings, rng, {}, evaluateeId)[QUESTION_IDS.strengths]
      return { ...base, answers, startedAt, updatedAt: isoAt(plan.period.startDate, startDay + rng.int(0, 3), rng) }
    }

    const answers: Answers = { ...writtenFeedback(ratings, rng, counters, evaluateeId) }
    RATING_IDS.forEach((q, qi) => (answers[q] = ratings[qi]))
    const submittedAt = isoAt(plan.period.startDate, startDay + rng.int(0, 4), rng)
    return { ...base, answers, startedAt, updatedAt: submittedAt, submittedAt }
  })
}

export function createSeedDatabase(): Database {
  const rng = createRng(SEED)
  const employees = buildEmployees(rng)
  const pairs = buildPairs(employees)

  const active: AssessmentPeriod = {
    id: 'per-2026h2',
    name: 'Semester II 2026',
    startDate: '2026-11-16',
    deadline: '2026-12-31',
    status: 'active',
    questionnaireVersionId: INITIAL_QUESTIONNAIRE.id,
  }

  const assignments = buildAssignments(
    { period: active, completed: 60, inProgress: 10, profileShift: () => 0, spanDays: 30 },
    employees,
    pairs,
    createRng(SEED + 2),
  )

  return {
    schemaVersion: SCHEMA_VERSION,
    departments: DEPARTMENTS,
    employees,
    periods: [active],
    questionnaireVersions: [INITIAL_QUESTIONNAIRE],
    assignments,
    settings: { minResponseThreshold: 3, adminRole: 'hr_admin' },
  }
}
