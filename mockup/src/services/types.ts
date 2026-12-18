import type { IndividualReport } from '@/domain/analytics'
import type { DashboardRatings } from '@/domain/dashboard'
import type { Answers, AppSettings, AssessmentPeriod, Database, Employee, EvaluateeRelationship, ID, Question } from '@/types'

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

export interface FeedbackMappingInput {
  newEmployees: Array<Pick<Employee, 'name' | 'email'>>
  assignments: Array<{ evaluatorEmail: string; relationship: EvaluateeRelationship } & (
    { evaluateeEmail: string; evaluateeName?: string } | { evaluateeEmail: null; evaluateeName: string }
  )>
}

export interface FeedbackMappingResult extends AssignResult {
  employeesCreated: number
  relationshipsUpdated: number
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
  loadDashboardRatings(period: AssessmentPeriod, departmentId: ID | null): Promise<DashboardRatings | undefined>

  loadIndividualReport(leaderId: ID, periodId: ID): Promise<IndividualReport | null>

  /** Passwordless access. Mock: lookup by email. Supabase: anonymous session bound by employee_sign_in RPC (session is then read by load()). */
  requestAccess(email: string): Promise<Pick<Employee, 'id'> | null>

  /** HR sign-in with email and password. */
  adminSignIn(email: string, password: string): Promise<boolean>
  signOut(): Promise<void>

  saveDraft(assignmentId: ID, answers: Answers): Promise<Database>
  submitAssessment(assignmentId: ID, answers: Answers): Promise<Database>
  reopenAssessment(assignmentId: ID): Promise<Database>

  saveEmployee(input: EmployeeInput): Promise<Database>
  importEmployees(rows: Array<Record<string, unknown>>): Promise<MutationResult<ImportResult>>

  savePeriod(input: PeriodInput): Promise<Database>

  publishQuestionnaire(input: { title: string; questions: Question[]; changeNote: string }): Promise<Database>

  createAssignments(pairs: Array<{ evaluatorId: ID; evaluateeId: ID }>): Promise<MutationResult<AssignResult>>
  importFeedbackMapping(input: FeedbackMappingInput): Promise<MutationResult<FeedbackMappingResult>>
  removeAssignment(assignmentId: ID): Promise<Database>

  updateSettings(patch: Partial<AppSettings>): Promise<Database>
}
