import { buildIndividualReport, type IndividualReport } from '@/domain/analytics'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { DashboardRatings } from '@/domain/dashboard'
import { getSupabaseClient } from '@/lib/supabase'
import type { AdminRole, Answers, AssessmentPeriod, Assignment, Database, Department, Employee, Question, QuestionnaireVersion } from '@/types'
import { normaliseEmail, prepareEmployeeImport } from './employeeImport'
import type { DataService } from './types'

type EmployeeRow = {
  id: string
  name: string
  email: string | null
  position: string
  department_id: string
  is_leader: boolean
  status: Employee['status']
}

type PeriodRow = {
  id: string
  name: string
  start_date: string
  deadline: string
  status: AssessmentPeriod['status']
  questionnaire_version_id: string
}

type AssignmentRow = {
  id: string
  period_id: string
  evaluator_id: string
  evaluatee_id: string
  relationship?: Assignment['relationship']
  status: Assignment['status']
  started_at: string | null
  submitted_at: string | null
  reopened_at: string | null
}

type EmployeeImportResponse = { created: number; updated: number; employees: EmployeeRow[] }

type DashboardScoreRow = { question_id: string; average: number | null; count: number }
type DashboardOverviewRow = {
  overall: number | null
  competencies: Array<DashboardScoreRow & { title: string; short_title: string | null; distribution: number[] }>
  departments: Array<{ department_id: string; overall: number | null; competencies: DashboardScoreRow[] }>
}
type DashboardLeaderRow = { leader_id: string; overall: number | null; hidden: boolean; competencies: DashboardScoreRow[] }
const toDashboardScore = (row: DashboardScoreRow) => ({ questionId: row.question_id, average: row.average, count: row.count })

type VersionRow = {
  id: string
  version: number
  title: string
  published_at: string
  change_note: string
  scale: QuestionnaireVersion['scale']
}

type QuestionRow = {
  id: string
  version_id: string
  position: number
  type: Question['type']
  title: string
  short_title: string | null
  description: string
  behavioral_examples: string[]
}

type ResponseRow = {
  assignment_id: string
  question_id: string
  rating: number | null
  text_answer: string | null
}

const employeeColumns = 'id,name,email,position,department_id,is_leader,status'
const periodColumns = 'id,name,start_date,deadline,status,questionnaire_version_id'
// Older databases can return assignments before the optional relationship column is installed.
const assignmentColumns = '*'

const toEmployee = (row: EmployeeRow): Employee => ({
  id: row.id, name: row.name, email: row.email ?? '', position: row.position,
  departmentId: row.department_id, isLeader: row.is_leader, status: row.status,
  managerId: null, joinDate: null,
})

const toPeriod = (row: PeriodRow): AssessmentPeriod => ({
  id: row.id, name: row.name, startDate: row.start_date, deadline: row.deadline,
  status: row.status, questionnaireVersionId: row.questionnaire_version_id,
})

const toAssignment = (row: AssignmentRow): Assignment => ({
  id: row.id, periodId: row.period_id, evaluatorId: row.evaluator_id, evaluateeId: row.evaluatee_id,
  relationship: row.relationship,
  status: row.status, startedAt: row.started_at, submittedAt: row.submitted_at, reopenedAt: row.reopened_at,
  updatedAt: null, answers: {},
})

async function readAll<Row>(client: SupabaseClient, table: string, columns: string, orderBy = ['id'], filters: Record<string, string> = {}): Promise<Row[]> {
  const rows: Row[] = []
  const pageSize = 500
  while (true) {
    const query = client.from(table).select(columns).match(filters)
    for (const column of orderBy) query.order(column)
    const { data, error } = await query
      .range(rows.length, rows.length + pageSize - 1).overrideTypes<Row[], { merge: false }>()
    if (error) throw new Error(error.message)
    if (!data.length) return rows
    rows.push(...data)
  }
}

async function readAdminRole(client: SupabaseClient, userId: string): Promise<AdminRole | null> {
  const { data, error } = await client.from('hr_users').select('role').eq('auth_user_id', userId).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.role ?? null
}

function mergeById<T extends { id: string }>(existing: T[], changes: T[]): T[] {
  const byId = new Map(existing.map((row) => [row.id, row]))
  for (const row of changes) byId.set(row.id, row)
  return [...byId.values()]
}

const notImplemented = (name: string) => () => {
  throw new Error(`[supabase] ${name} is not implemented yet. Set VITE_DATA_SOURCE=mock to use the demo data.`)
}

export function createSupabaseDataService(): DataService {
  let db: Database | null = null
  const current = () => {
    if (!db?.settings.adminRole) throw new Error('Sign in as HR to manage employees and assignments.')
    return db
  }

  const saveAssessment = async (assignmentId: string, answers: Answers, submit: boolean) => {
    const assignment = db?.assignments.find((item) => item.id === assignmentId)
    if (!db?.sessionEmployeeId || assignment?.evaluatorId !== db.sessionEmployeeId) {
      throw new Error('This assessment is not assigned to you.')
    }
    const employeeId = db.sessionEmployeeId
    const client = await getSupabaseClient()
    const { data, error } = await client.rpc('save_assessment', {
      p_assignment_id: assignmentId,
      p_answers: Object.entries(answers).map(([question_id, value]) =>
        typeof value === 'number' ? { question_id, rating: value } : { question_id, text_answer: value }),
      p_submit: submit,
    })
    if (error) throw new Error(error.message)
    if (db?.sessionEmployeeId !== employeeId) throw new Error('Your employee session has ended.')
    const saved = data as { status: Assignment['status']; submitted_at: string | null }
    const updatedAt = saved.submitted_at ?? new Date().toISOString()
    db = {
      ...db,
      assignments: db.assignments.map((item) => item.id === assignmentId ? {
        ...item, answers, status: saved.status, submittedAt: saved.submitted_at, startedAt: item.startedAt ?? updatedAt, updatedAt,
      } : item),
    }
    return db
  }

  return {
    async loadDashboardRatings(period, departmentId): Promise<DashboardRatings> {
      current()
      const client = await getSupabaseClient()
      const filter = { p_department_id: departmentId }
      const [overview, leaders, version, settings, assignments, reportingPeriod] = await Promise.all([
        client.rpc('results_overview', filter),
        client.rpc('results_leaders', filter),
        client.from('questionnaire_versions').select('scale').eq('id', period.questionnaireVersionId).single(),
        client.from('app_settings').select('min_response_threshold').eq('id', true).maybeSingle(),
        readAll<AssignmentRow>(client, 'assignments', assignmentColumns, ['id'], { period_id: period.id }),
        client.from('assessment_periods').select('id').order('status').order('start_date', { ascending: false })
          .order('id', { ascending: false }).limit(1).maybeSingle(),
      ])
      const error = [overview, leaders, version, settings, reportingPeriod].find((response) => response.error)?.error
      if (error) throw new Error(error.message)
      if (reportingPeriod.data?.id !== period.id) throw new Error('The reporting period has changed. Reload the page to see the current period.')
      const summary = overview.data as DashboardOverviewRow
      return {
        scale: version.data?.scale ?? [],
        threshold: Math.max(3, settings.data?.min_response_threshold ?? 3),
        assignments: assignments.map(toAssignment),
        overall: summary.overall,
        competencies: summary.competencies.map((row) => ({
          ...toDashboardScore(row), title: row.title, shortTitle: row.short_title ?? row.title,
          distribution: row.distribution, stdDev: null,
        })),
        departments: summary.departments.map((row) => ({
          id: row.department_id, overall: row.overall, competencies: row.competencies.map(toDashboardScore),
        })),
        leaders: (leaders.data as DashboardLeaderRow[]).map((row) => ({
          id: row.leader_id, overall: row.overall, hidden: row.hidden, competencies: row.competencies.map(toDashboardScore),
        })),
      }
    },

    async requestAccess(email) {
      const client = await getSupabaseClient()
      await client.auth.signOut({ scope: 'local' })
      const { error: anonError } = await client.auth.signInAnonymously()
      if (anonError) throw anonError
      const { data, error } = await client.rpc('employee_sign_in', { p_email: normaliseEmail(email) })
      if (error) {
        await client.auth.signOut({ scope: 'local' })
        if (error.message.includes('NOT_REGISTERED')) return null
        throw new Error(error.message)
      }
      const profile = data as { id?: string } | null
      if (!profile?.id) throw new Error('Employee sign-in did not return a profile. Please try again.')
      return { id: profile.id }
    },

    async adminSignIn(email, password) {
      const client = await getSupabaseClient()
      const { data, error } = await client.auth.signInWithPassword({ email, password })
      if (error || !data.user) return false
      if (await readAdminRole(client, data.user.id)) return true
      const { error: signOutError } = await client.auth.signOut({ scope: 'local' })
      if (signOutError) throw signOutError
      return false
    },

    async loadIndividualReport(leaderId, periodId): Promise<IndividualReport | null> {
      const report = buildIndividualReport(current(), leaderId, periodId)
      if (!report) return null
      const client = await getSupabaseClient()
      const { data, error } = await client.rpc('results_leader_detail', { p_leader_id: leaderId })
      if (error) throw new Error(error.message)
      const detail = data as {
        hidden: boolean; threshold: number; overall: number | null; org_overall: number | null
        assigned: number; submitted: number; in_progress: number; not_started: number
        competencies: Array<DashboardOverviewRow['competencies'][number] & { org_average: number | null }>
        comments: Array<{ question_id: string; items: string[] }>
      }
      const scores = new Map(detail.competencies.map((score) => [score.question_id, score]))
      const comments = new Map(detail.comments.map((comment) => [comment.question_id, comment.items]))
      const stats = report.stats.map((stat) => {
        const score = scores.get(stat.questionId)
        return !detail.hidden && score ? { ...stat, average: score.average, count: score.count, distribution: score.distribution } : stat
      })
      const ranked = stats.filter(({ average }) => average !== null).sort((a, b) => (b.average ?? 0) - (a.average ?? 0))
      return {
        ...report, stats, overall: detail.hidden ? null : detail.overall, orgOverall: detail.org_overall,
        meetsThreshold: !detail.hidden, threshold: detail.threshold, previous: null,
        orgStats: report.orgStats.map((stat) => ({ ...stat, average: scores.get(stat.questionId)?.org_average ?? null })),
        strongest: ranked.slice(0, 2), opportunities: [...ranked].reverse().slice(0, 2),
        comments: detail.hidden ? [] : report.comments.map(({ question }) => ({ question, items: comments.get(question.id) ?? [] })),
        completion: {
          total: detail.assigned, completed: detail.submitted, inProgress: detail.in_progress, notStarted: detail.not_started,
          rate: detail.assigned ? detail.submitted / detail.assigned : null,
        },
      }
    },

    async signOut() {
      const client = await getSupabaseClient()
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
      db = null
    },

    async load() {
      const client = await getSupabaseClient()
      const { data: { session }, error } = await client.auth.getSession()
      if (error) throw error
      const adminRole = session ? await readAdminRole(client, session.user.id) : null
      const email = session && !session.user.is_anonymous ? session.user.email : undefined
      let boundEmployeeId: string | null = null
      if (session?.user.is_anonymous) {
        const { data, error: bindError } = await client.rpc('my_employee_id')
        if (bindError) throw new Error(bindError.message)
        boundEmployeeId = data as string | null
      }
      const canRead = adminRole || email || boundEmployeeId
      const [departments, employees, periods, assignments] = canRead ? await Promise.all([
        readAll<Department>(client, 'departments', 'id,name'),
        readAll<EmployeeRow>(client, 'employees', employeeColumns),
        readAll<PeriodRow>(client, 'assessment_periods', periodColumns),
        readAll<AssignmentRow>(client, 'assignments', assignmentColumns),
      ]) : [[], [], [], []]
      const employee = boundEmployeeId ? employees.find((row) => row.id === boundEmployeeId)
        : email && !adminRole ? employees.find((row) =>
          row.status === 'active' && row.email && normaliseEmail(row.email) === normaliseEmail(email)) : undefined
      const [versions, questions, responses] = await Promise.all([
        adminRole || employee ? readAll<VersionRow>(client, 'questionnaire_versions', 'id,version,title,published_at,change_note,scale') : [],
        adminRole || employee ? readAll<QuestionRow>(client, 'questions', 'id,version_id,position,type,title,short_title,description,behavioral_examples') : [],
        employee ? readAll<ResponseRow>(client, 'responses', 'assignment_id,question_id,rating,text_answer', ['assignment_id', 'question_id']) : [],
      ])
      const answersByAssignment = new Map<string, Answers>()
      for (const response of responses) {
        const answer = response.rating ?? response.text_answer
        if (answer === null) continue
        const answers = answersByAssignment.get(response.assignment_id) ?? {}
        answers[response.question_id] = answer
        answersByAssignment.set(response.assignment_id, answers)
      }
      const newestVersion = Math.max(...versions.map(({ version }) => version))
      db = {
        schemaVersion: 1,
        sessionEmployeeId: employee?.id,
        employeeAccessDenied: Boolean(email && !adminRole && !employee),
        departments,
        employees: employees.map(toEmployee),
        periods: periods.map(toPeriod),
        questionnaireVersions: versions.map((version) => ({
          id: version.id, version: version.version, title: version.title,
          publishedAt: version.published_at, changeNote: version.change_note, scale: version.scale,
          status: version.version === newestVersion ? 'published' : 'archived',
          questions: questions.filter((question) => question.version_id === version.id)
            .sort((a, b) => a.position - b.position)
            .map((question) => ({
              id: question.id, type: question.type, title: question.title, shortTitle: question.short_title ?? undefined,
              description: question.description, behavioralExamples: question.behavioral_examples, required: true,
            })),
        })),
        assignments: assignments.map((row) => ({ ...toAssignment(row), answers: answersByAssignment.get(row.id) ?? {} })),
        settings: { minResponseThreshold: 3, adminRole },
      }
      return db
    },

    async saveEmployee(input) {
      current()
      const client = await getSupabaseClient()
      const values = {
        name: input.name.trim(), email: normaliseEmail(input.email) || null, position: input.position.trim(),
        department_id: input.departmentId, is_leader: input.isLeader, status: input.status,
      }
      const employees = client.from('employees')
      const query = input.id ? employees.update(values).eq('id', input.id) : employees.insert(values)
      const { data, error } = await query.select(employeeColumns).single()
      if (error?.code === '23505') throw new Error('Another employee already uses this email address.')
      if (error) throw new Error(error.message)
      db = { ...current(), employees: mergeById(current().employees, [toEmployee(data)]) }
      return db
    },

    async importEmployees(rows) {
      const { employees, skipped } = prepareEmployeeImport(rows, current().departments)
      if (!employees.length) return { db: current(), result: { created: 0, updated: 0, skipped } }

      const client = await getSupabaseClient()
      const { data, error } = await client.rpc('import_employees', {
        p_employees: employees.map(({ name, email, position, departmentId, isLeader }) => ({
          name, email, position, department_id: departmentId, is_leader: isLeader,
        })),
      })
      if (error) throw new Error(error.message)
      const imported = data as EmployeeImportResponse
      const state = current()
      db = { ...state, employees: mergeById(state.employees, imported.employees.map(toEmployee)) }
      return { db, result: { created: imported.created, updated: imported.updated, skipped } }
    },

    async createAssignments(pairs) {
      const state = current()
      const ids = new Set(state.employees.map((employee) => employee.id))
      const valid = pairs.filter(({ evaluatorId, evaluateeId }) =>
        evaluatorId !== evaluateeId && ids.has(evaluatorId) && ids.has(evaluateeId))
      const invalid = pairs.length - valid.length
      if (!valid.length) return { db: state, result: { created: 0, duplicates: 0, invalid } }

      const client = await getSupabaseClient()
      const { data, error } = await client.rpc('import_feedback_assignments', {
        p_pairs: valid.map(({ evaluatorId, evaluateeId }) => ({ evaluator_id: evaluatorId, evaluatee_id: evaluateeId })),
      })
      if (error) throw new Error(error.message)
      const imported = data as { period: PeriodRow; assignments: AssignmentRow[] }
      const created = imported.assignments.map(toAssignment)
      const latest = current()
      db = {
        ...latest,
        periods: mergeById(latest.periods, [toPeriod(imported.period)]),
        assignments: mergeById(latest.assignments, created),
      }
      return { db, result: { created: created.length, duplicates: valid.length - created.length, invalid } }
    },

    async importFeedbackMapping({ newEmployees, assignments }) {
      current()
      const client = await getSupabaseClient()
      if (assignments.length > 0) {
        const { error } = await client.from('assignments').select('relationship').limit(0)
        if (error?.code === '42703') throw new Error('Apply migration 14 (Assignment relationships) in Supabase before importing this mapping.')
        if (error) throw new Error(error.message)
      }
      const hasNameOnlyEvaluatees = assignments.some(({ evaluateeEmail }) => evaluateeEmail === null)
      const { data, error } = await client.rpc(hasNameOnlyEvaluatees ? 'import_feedback_mapping_by_name' : 'import_feedback_mapping', {
        p_employees: newEmployees,
        p_pairs: assignments.map(({ evaluatorEmail, evaluateeEmail, evaluateeName, relationship }) => ({
          evaluator_email: evaluatorEmail, evaluatee_email: evaluateeEmail,
          evaluatee_name: evaluateeEmail === null ? evaluateeName : null, relationship,
        })),
      })
      if (hasNameOnlyEvaluatees && error?.code === 'PGRST202') {
        throw new Error('Apply migration 16 (Evaluatees without email) in Supabase to import people by name.')
      }
      if (error) throw new Error(error.message)
      const imported = data as {
        department: Department | null
        employees: EmployeeRow[]
        employees_created: number
        period: PeriodRow | null
        assignments: AssignmentRow[]
        assignments_created: number
        relationships_updated: number
        duplicates: number
        invalid: number
      }
      const latest = current()
      db = {
        ...latest,
        departments: imported.department ? mergeById(latest.departments, [imported.department]) : latest.departments,
        employees: mergeById(latest.employees, imported.employees.map(toEmployee)),
        periods: imported.period ? mergeById(latest.periods, [toPeriod(imported.period)]) : latest.periods,
        assignments: mergeById(latest.assignments, imported.assignments.map(toAssignment)),
      }
      return {
        db,
        result: {
          created: imported.assignments_created ?? imported.assignments.length, employeesCreated: imported.employees_created,
          relationshipsUpdated: imported.relationships_updated ?? 0, duplicates: imported.duplicates, invalid: imported.invalid,
        },
      }
    },

    async removeAssignment(assignmentId) {
      current()
      const client = await getSupabaseClient()
      const { data, error } = await client.from('assignments').delete().eq('id', assignmentId).select('id').maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) throw new Error('Only unsubmitted assignments in an active period can be removed.')
      const state = current()
      db = { ...state, assignments: state.assignments.filter(({ id }) => id !== assignmentId) }
      return db
    },

    reset: notImplemented('reset'),
    saveDraft: (assignmentId, answers) => saveAssessment(assignmentId, answers, false),
    submitAssessment: (assignmentId, answers) => saveAssessment(assignmentId, answers, true),
    async reopenAssessment(assignmentId) {
      current()
      const client = await getSupabaseClient()
      const { error } = await client.rpc('reopen_assessment', { p_assignment_id: assignmentId })
      if (error) throw new Error(error.message)
      const { data, error: readError } = await client.from('assignments').select(assignmentColumns).eq('id', assignmentId).single()
      if (readError) throw new Error(readError.message)
      const latest = current()
      db = { ...latest, assignments: mergeById(latest.assignments, [toAssignment(data)]) }
      return db
    },
    savePeriod: notImplemented('savePeriod'),
    async publishQuestionnaire({ title, changeNote, questions }) {
      current()
      const client = await getSupabaseClient()
      const { error } = await client.rpc('publish_questionnaire', {
        p_title: title, p_change_note: changeNote,
        p_questions: questions.map((question) => ({
          type: question.type, title: question.title, description: question.description,
          short_title: question.shortTitle ?? null, behavioral_examples: question.behavioralExamples,
        })),
      })
      if (error) throw new Error(error.message)
      return this.load()
    },
    updateSettings: notImplemented('updateSettings'),
  }
}
