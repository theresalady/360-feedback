import type { Answers, AppSettings, AssessmentPeriod, Database, Employee, ID, Question } from '@/types'

export interface EmployeeInput {
  id?: ID
  name: string
  email: string
  position: string
  departmentId: ID
  isLeader: boolean
  status: 'active' | 'inactive'
}

export interface PeriodInput {
  id?: ID
  name: string
  startDate: string
  deadline: string
  status: AssessmentPeriod['status']
  questionnaireVersionId: ID
}

export interface ImportResult {
  created: number
  updated: number
  skipped: Array<{ row: number; reason: string }>
}

export interface AssignResult {
  created: number
  duplicates: number
  invalid: number
}

export interface MutationResult<T = undefined> {
  db: Database
  result: T
}

/**
 * Data-access contract. The UI and store only talk to this interface, so the
 * in-browser mock can be swapped for Supabase without touching components.
 */
export interface DataService {
  load(): Promise<Database>
  reset(): Promise<Database>

  /** Passwordless access. Mock: lookup by e-mail. Supabase: magic link / OTP. */
  requestAccess(email: string): Promise<Employee | null>

  /** HR Admin sign-in with email + password. Mock: fixed demo account. Supabase: signInWithPassword + role check. */
  adminSignIn(email: string, password: string): Promise<boolean>

  saveDraft(assignmentId: ID, answers: Answers): Promise<Database>
  submitAssessment(assignmentId: ID, answers: Answers): Promise<Database>
  reopenAssessment(assignmentId: ID): Promise<Database>

  saveEmployee(input: EmployeeInput): Promise<Database>
  importEmployees(rows: Array<Record<string, unknown>>): Promise<MutationResult<ImportResult>>

  savePeriod(input: PeriodInput): Promise<Database>

  publishQuestionnaire(input: { title: string; questions: Question[]; changeNote: string }): Promise<Database>

  createAssignments(periodId: ID, pairs: Array<{ evaluatorId: ID; evaluateeId: ID }>): Promise<MutationResult<AssignResult>>
  removeAssignment(assignmentId: ID): Promise<Database>

  updateSettings(patch: Partial<AppSettings>): Promise<Database>
}
