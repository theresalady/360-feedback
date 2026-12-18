import type { IndividualReport } from '@/domain/analytics'
import type { DashboardRatings } from '@/domain/dashboard'
import type { Answers, AppSettings, AssessmentPeriod, Database, Employee, ID, Question, QuestionnaireVersion } from '@/types'

export type PublicQuestionnaire = Pick<QuestionnaireVersion, 'id' | 'title' | 'questions' | 'scale'>

export interface PublicFeedbackSubmission {
  id: string
  questionnaireId: ID
  email: string
  answers: Answers
}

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
  assignments: Array<{ evaluatorEmail: string; evaluateeEmail: string }>
}

export interface FeedbackMappingResult extends AssignResult {
  employeesCreated: number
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
  loadPublicQuestionnaire(): Promise<PublicQuestionnaire | null>
  submitPublicFeedback(input: PublicFeedbackSubmission): Promise<void>
  loadDashboardRatings(period: AssessmentPeriod, departmentId: ID | null): Promise<DashboardRatings | undefined>

  loadIndividualReport(leaderId: ID, periodId: ID): Promise<IndividualReport | null>

  /** Passwordless access. Mock: lookup by email. Supabase: email sign-in link. */
  requestAccess(email: string): Promise<Employee | null>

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
