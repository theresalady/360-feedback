import {
  competencyStats, completionStats, filterAssignments,
  getVersionForPeriod, insightsFromCompetencies, leaderSummaries, overallScore, ratingQuestions,
  type CompetencyStat,
} from '@/domain/analytics'
import type { AssessmentPeriod, Assignment, Database, RatingScaleItem } from '@/types'

type Score = Pick<CompetencyStat, 'questionId' | 'average' | 'count'>

export interface DashboardRatings {
  scale: RatingScaleItem[]
  assignments: Assignment[]
  overall: number | null
  competencies: CompetencyStat[]
  departments: Array<{ id: string; overall: number | null; competencies: Score[] }>
  leaders: Array<{ id: string; overall: number | null; competencies: Score[] }>
}

function groupStats(competencies: CompetencyStat[], scores: Score[]): CompetencyStat[] {
  const byQuestion = new Map(scores.map((score) => [score.questionId, score]))
  return competencies.map(({ questionId, title, shortTitle }) => ({
    questionId, title, shortTitle,
    average: byQuestion.get(questionId)?.average ?? null,
    count: byQuestion.get(questionId)?.count ?? 0,
    distribution: [0, 0, 0, 0, 0],
    stdDev: null,
  }))
}

export function buildDashboard(db: Database, period: AssessmentPeriod, ratings?: DashboardRatings) {
  const snapshot = ratings ? { ...db, assignments: ratings.assignments } : db
  const assignments = filterAssignments(snapshot, { periodId: period.id })
  const version = ratings ? undefined : getVersionForPeriod(db, period.id)
  const questions = version ? ratingQuestions(version) : []
  const stats = ratings?.competencies ?? competencyStats(assignments, questions)
  const leaderRatings = new Map(ratings?.leaders.map((item) => [item.id, item]))
  const leaders = leaderSummaries(db, assignments, questions).map((leader) => {
    if (!ratings) return leader
    const score = leaderRatings.get(leader.leader.id)
    return {
      ...leader,
      overall: score?.overall ?? null,
      stats: groupStats(stats, score?.competencies ?? []),
    }
  })
  return {
    scale: ratings?.scale ?? version?.scale ?? [],
    stats,
    leaders,
    overall: ratings ? ratings.overall : overallScore(stats),
    completion: completionStats(assignments),
    insights: insightsFromCompetencies(stats),
    employees: db.employees.filter((employee) => employee.status === 'active').length,
    outstanding: assignments.filter((assignment) => assignment.status !== 'completed'),
  }
}
