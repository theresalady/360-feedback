import { BENCHMARK } from '@/data/questionnaire'
import type { Assignment, AssessmentPeriod, Database, Employee, ID, Question, QuestionnaireVersion } from '@/types'

/**
 * Business logic. Pure functions over the Database snapshot — no React,
 * no storage. Calculation rules:
 *  - only SUBMITTED (completed) assessments count towards results
 *  - a competency average is the mean of submitted ratings (missing ≠ 0)
 *  - overall score = equal-weight mean of the competency averages
 *  - completion rate = completed assignments ÷ total assignments
 *  - text questions never enter numeric scores
 *  - null means "N/A" (no submitted responses)
 */

export const SCORES = [1, 2, 3, 4, 5] as const

export interface CompetencyStat {
  questionId: ID
  title: string
  shortTitle: string
  average: number | null
  count: number
  /** counts for scores 1..5 (index 0 = score 1) */
  distribution: number[]
  stdDev: number | null
}

export interface CompletionStat {
  total: number
  completed: number
  inProgress: number
  notStarted: number
  /** 0–1, or null when there are no assignments */
  rate: number | null
}

export const mean = (values: number[]): number | null =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

export const stdDev = (values: number[]): number | null => {
  const m = mean(values)
  if (m === null || values.length < 2) return null
  return Math.sqrt(values.reduce((acc, v) => acc + (v - m) ** 2, 0) / values.length)
}

export const formatScore = (value: number | null | undefined, digits = 2) =>
  value === null || value === undefined || Number.isNaN(value) ? 'N/A' : value.toFixed(digits)

export const formatPercent = (ratio: number | null | undefined, digits = 0) =>
  ratio === null || ratio === undefined ? 'N/A' : `${(ratio * 100).toFixed(digits)}%`

export function getVersionForPeriod(db: Database, periodId: ID): QuestionnaireVersion {
  const period = db.periods.find((p) => p.id === periodId)
  return (
    db.questionnaireVersions.find((v) => v.id === period?.questionnaireVersionId) ??
    getCurrentVersion(db)
  )
}

export function getCurrentVersion(db: Database): QuestionnaireVersion {
  return (
    db.questionnaireVersions.find((v) => v.status === 'published') ??
    [...db.questionnaireVersions].sort((a, b) => b.version - a.version)[0]
  )
}

export const ratingQuestions = (version: QuestionnaireVersion): Question[] =>
  version.questions.filter((q) => q.type === 'rating')
export const textQuestions = (version: QuestionnaireVersion): Question[] =>
  version.questions.filter((q) => q.type === 'text')

export const getActivePeriod = (db: Database): AssessmentPeriod | undefined =>
  db.periods.find((p) => p.status === 'active')

export function getAssessmentCycle(periods: AssessmentPeriod[]): AssessmentPeriod | undefined {
  return periods.find((period) => period.status === 'active') ??
    [...periods].sort((a, b) => b.startDate.localeCompare(a.startDate) || b.id.localeCompare(a.id))[0]
}

export const isSubmitted = (a: Assignment) => a.status === 'completed'

export function completionStats(assignments: Assignment[]): CompletionStat {
  const completed = assignments.filter((a) => a.status === 'completed').length
  const inProgress = assignments.filter((a) => a.status === 'in_progress').length
  const total = assignments.length
  return {
    total,
    completed,
    inProgress,
    notStarted: total - completed - inProgress,
    rate: total ? completed / total : null,
  }
}

/** Per-competency stats over a set of assignments (submitted ones only). */
export function competencyStats(assignments: Assignment[], questions: Question[]): CompetencyStat[] {
  const submitted = assignments.filter(isSubmitted)
  return questions.map((q) => {
    const values = submitted
      .map((a) => a.answers[q.id])
      .filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 5)
    return {
      questionId: q.id,
      title: q.title,
      shortTitle: q.shortTitle ?? q.title,
      average: mean(values),
      count: values.length,
      distribution: SCORES.map((s) => values.filter((v) => v === s).length),
      stdDev: stdDev(values),
    }
  })
}

/** Equal-weight mean of competency averages; competencies with no data are skipped. */
export function overallScore(stats: CompetencyStat[]): number | null {
  return mean(stats.map((s) => s.average).filter((v): v is number => v !== null))
}

export function totalRatings(stats: CompetencyStat[]): number {
  return stats.reduce((acc, s) => acc + s.count, 0)
}

export interface AssignmentFilter {
  periodId: ID
  /** Department of the evaluated leader. */
  departmentId?: ID | 'all'
}

export function filterAssignments(db: Database, filter: AssignmentFilter): Assignment[] {
  const deptOf = new Map(db.employees.map((e) => [e.id, e.departmentId]))
  return db.assignments.filter(
    (a) =>
      a.periodId === filter.periodId &&
      (!filter.departmentId || filter.departmentId === 'all' || deptOf.get(a.evaluateeId) === filter.departmentId),
  )
}

export interface LeaderSummary {
  leader: Employee
  departmentName: string
  stats: CompetencyStat[]
  overall: number | null
  completion: CompletionStat
  /** number of submitted assessments received */
  responses: number
}

export function leaderSummaries(db: Database, assignments: Assignment[], questions: Question[]): LeaderSummary[] {
  const byLeader = new Map<ID, Assignment[]>()
  for (const a of assignments) byLeader.set(a.evaluateeId, [...(byLeader.get(a.evaluateeId) ?? []), a])
  const deptName = new Map(db.departments.map((d) => [d.id, d.name]))
  return [...byLeader.entries()]
    .map(([leaderId, list]) => {
      const leader = db.employees.find((e) => e.id === leaderId)
      if (!leader) return null
      const stats = competencyStats(list, questions)
      const completion = completionStats(list)
      return {
        leader,
        departmentName: deptName.get(leader.departmentId) ?? '—',
        stats,
        overall: overallScore(stats),
        completion,
        responses: completion.completed,
      }
    })
    .filter((x): x is LeaderSummary => x !== null)
    .sort((a, b) => a.leader.name.localeCompare(b.leader.name))
}

export interface DepartmentSummary {
  departmentId: ID
  name: string
  stats: CompetencyStat[]
  overall: number | null
  completion: CompletionStat
}

/** Scores grouped by the evaluated leader's department. */
export function departmentSummaries(db: Database, assignments: Assignment[], questions: Question[]): DepartmentSummary[] {
  const deptOf = new Map(db.employees.map((e) => [e.id, e.departmentId]))
  return db.departments
    .map((d) => {
      const list = assignments.filter((a) => deptOf.get(a.evaluateeId) === d.id)
      const stats = competencyStats(list, questions)
      return { departmentId: d.id, name: d.name, stats, overall: overallScore(stats), completion: completionStats(list) }
    })
    .filter((d) => d.completion.total > 0)
}

/** Completion grouped by the EVALUATOR's department (who still has work to do). */
export function completionByEvaluatorDepartment(db: Database, assignments: Assignment[]) {
  const deptOf = new Map(db.employees.map((e) => [e.id, e.departmentId]))
  return db.departments
    .map((d) => ({
      departmentId: d.id,
      name: d.name,
      ...completionStats(assignments.filter((a) => deptOf.get(a.evaluatorId) === d.id)),
    }))
    .filter((d) => d.total > 0)
}

/* ------------------------------------------------------------------ */
/* Key facts                                                           */
/* ------------------------------------------------------------------ */

export type InsightTone = 'positive' | 'attention' | 'neutral'

/** A single calculated fact: a label and a value, nothing interpreted. */
export interface Insight {
  id: string
  tone: InsightTone
  title: string
  value: string
  note: string
}

export function collectComments(assignments: Assignment[], questionId: ID): Array<{ assignment: Assignment; text: string }> {
  return assignments
    .filter(isSubmitted)
    .map((a) => ({ assignment: a, text: a.answers[questionId] }))
    .filter((c): c is { assignment: Assignment; text: string } => typeof c.text === 'string' && c.text.trim().length > 0)
}

export function buildInsights(assignments: Assignment[], version: QuestionnaireVersion): Insight[] {
  return insightsFromCompetencies(competencyStats(assignments, ratingQuestions(version)))
}

export function insightsFromCompetencies(competencies: CompetencyStat[]): Insight[] {
  const stats = competencies.filter((s) => s.average !== null)
  if (!stats.length) return []
  const byAvg = [...stats].sort((a, b) => (b.average ?? 0) - (a.average ?? 0))
  const top = byAvg[0]
  const low = byAvg[byAvg.length - 1]
  const below = stats.filter((s) => (s.average ?? 0) < BENCHMARK)
  return [
    { id: 'top', tone: 'positive', title: 'Highest competency', value: top.shortTitle, note: formatScore(top.average) },
    { id: 'low', tone: 'attention', title: 'Lowest competency', value: low.shortTitle, note: formatScore(low.average) },
    {
      id: 'below',
      tone: below.length ? 'attention' : 'neutral',
      title: 'Below benchmark 3.0',
      value: below.length ? below.map((s) => s.shortTitle).join(', ') : 'None',
      note: `${below.length} of ${stats.length}`,
    },
  ]
}

/* ------------------------------------------------------------------ */
/* Individual report                                                   */
/* ------------------------------------------------------------------ */

export interface IndividualReport {
  leader: Employee
  period: AssessmentPeriod
  version: QuestionnaireVersion
  stats: CompetencyStat[]
  overall: number | null
  completion: CompletionStat
  orgStats: CompetencyStat[]
  orgOverall: number | null
  previous: { period: AssessmentPeriod; stats: CompetencyStat[]; overall: number | null } | null
  /** false when responses < threshold → results must stay hidden */
  meetsThreshold: boolean
  threshold: number
  strongest: CompetencyStat[]
  opportunities: CompetencyStat[]
  comments: Array<{ question: Question; items: string[] }>
}

export function previousPeriod(db: Database, period: AssessmentPeriod): AssessmentPeriod | null {
  return (
    db.periods
      .filter((p) => p.id !== period.id && p.deadline < period.startDate)
      .sort((a, b) => b.deadline.localeCompare(a.deadline))[0] ?? null
  )
}

export function buildIndividualReport(db: Database, leaderId: ID, periodId: ID): IndividualReport | null {
  const leader = db.employees.find((e) => e.id === leaderId)
  const period = db.periods.find((p) => p.id === periodId)
  if (!leader || !period) return null
  const version = getVersionForPeriod(db, periodId)
  const questions = ratingQuestions(version)
  const periodAssignments = db.assignments.filter((a) => a.periodId === periodId)
  const mine = periodAssignments.filter((a) => a.evaluateeId === leaderId)
  const stats = competencyStats(mine, questions)
  const completion = completionStats(mine)
  const orgStats = competencyStats(periodAssignments, questions)

  const threshold = Math.max(3, db.settings.minResponseThreshold)
  const prev = previousPeriod(db, period)
  let previous: IndividualReport['previous'] = null
  if (prev) {
    const previousAssignments = db.assignments.filter((a) => a.periodId === prev.id && a.evaluateeId === leaderId)
    if (completionStats(previousAssignments).completed >= threshold) {
      const prevStats = competencyStats(previousAssignments, ratingQuestions(getVersionForPeriod(db, prev.id)))
      previous = { period: prev, stats: prevStats, overall: overallScore(prevStats) }
    }
  }

  const ranked = stats.filter((s) => s.average !== null).sort((a, b) => (b.average ?? 0) - (a.average ?? 0))
  // Comments are shuffled-by-sort so their order can't be tied to a respondent.
  const comments = textQuestions(version).map((question) => ({
    question,
    items: collectComments(mine, question.id)
      .map((c) => c.text.trim())
      .sort((a, b) => a.localeCompare(b)),
  }))

  return {
    leader,
    period,
    version,
    stats,
    overall: overallScore(stats),
    completion,
    orgStats,
    orgOverall: overallScore(orgStats),
    previous,
    meetsThreshold: completion.completed >= threshold,
    threshold,
    strongest: ranked.slice(0, 2),
    opportunities: [...ranked].reverse().slice(0, 2),
    comments,
  }
}

/* ------------------------------------------------------------------ */
/* Questionnaire progress (employee side)                              */
/* ------------------------------------------------------------------ */

export function answerProgress(version: QuestionnaireVersion, answers: Record<string, unknown>) {
  const isAnswered = (q: Question) => {
    const v = answers[q.id]
    return q.type === 'rating' ? typeof v === 'number' && v >= 1 : typeof v === 'string' && v.trim().length > 0
  }
  const required = version.questions.filter((q) => q.required)
  const requiredAnswered = required.filter(isAnswered).length
  const answered = version.questions.filter(isAnswered).length
  return {
    requiredTotal: required.length,
    requiredAnswered,
    answered,
    total: version.questions.length,
    /** Progress is driven by required questions so optional text never blocks 100%. */
    percent: required.length ? Math.round((requiredAnswered / required.length) * 100) : 100,
    missingRequired: required.filter((q) => !isAnswered(q)),
  }
}
