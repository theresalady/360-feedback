/**
 * Domain model. These interfaces mirror the planned Supabase/PostgreSQL
 * tables one-to-one (see README → "Supabase schema").
 */

export type ID = string

export interface Department {
  id: ID
  name: string
}

export interface Employee {
  id: ID
  name: string
  email: string
  position: string
  departmentId: ID
  /** Leaders are the people being evaluated in a 360 cycle. */
  isLeader: boolean
  managerId: ID | null
  status: 'active' | 'inactive'
  joinDate: string | null // ISO date when available
}

export type PeriodStatus = 'draft' | 'active' | 'closed'

export interface AssessmentPeriod {
  id: ID
  name: string
  startDate: string // ISO date
  deadline: string // ISO date
  status: PeriodStatus
  /** Questionnaire version frozen for this period. */
  questionnaireVersionId: ID
}

export type QuestionType = 'rating' | 'text'

export interface Question {
  id: ID
  type: QuestionType
  title: string
  /** Short label for charts; falls back to title. */
  shortTitle?: string
  description: string
  required: boolean
  behavioralExamples: string[]
}

export interface RatingScaleItem {
  score: number
  label: string
}

export interface QuestionnaireVersion {
  id: ID
  version: number
  title: string
  status: 'published' | 'archived'
  publishedAt: string // ISO datetime
  changeNote: string
  scale: RatingScaleItem[]
  questions: Question[]
}

export type AssignmentStatus = 'not_started' | 'in_progress' | 'completed'
/** The evaluatee's relationship to the evaluator. */
export type EvaluateeRelationship = 'peer' | 'superior' | 'direct_report'

/** questionId → 1–5 for rating questions, free text for text questions. */
export type Answers = Record<ID, number | string>

export interface Assignment {
  id: ID
  periodId: ID
  evaluatorId: ID
  evaluateeId: ID
  relationship?: EvaluateeRelationship | null
  status: AssignmentStatus
  answers: Answers
  startedAt: string | null
  updatedAt: string | null
  submittedAt: string | null
  reopenedAt: string | null
}

export type AdminRole = 'hr_admin' | 'hr_viewer'

export interface AppSettings {
  /** Minimum submitted responses before anonymised results are shown. */
  minResponseThreshold: number
  /** HR role of the current session. */
  adminRole: AdminRole | null
}

export interface Database {
  schemaVersion: number
  sessionEmployeeId?: ID
  employeeAccessDenied?: boolean
  departments: Department[]
  employees: Employee[]
  periods: AssessmentPeriod[]
  questionnaireVersions: QuestionnaireVersion[]
  assignments: Assignment[]
  settings: AppSettings
}
