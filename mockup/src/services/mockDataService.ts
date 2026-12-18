import { createSeedDatabase, SCHEMA_VERSION } from '@/data/seed'
import { buildIndividualReport, getAssessmentCycle } from '@/domain/analytics'
import { delay, uid } from '@/lib/utils'
import type { Answers, Assignment, Database, Employee, ID } from '@/types'
import { employeeNameKey, UNASSIGNED_DEPARTMENT } from './assignmentImport'
import { isEmployeeEmail, normaliseEmail, prepareEmployeeImport } from './employeeImport'
import type { AssignResult, DataService, EmployeeInput, ImportResult } from './types'

/**
 * In-browser implementation of DataService for the prototype.
 * State lives in memory and is mirrored to localStorage so a refresh keeps
 * the demo's progress. Nothing leaves the browser.
 */

/**
 * Demo-only HR Admin account. A password checked in the browser is NOT
 * security — in production this is replaced by Supabase Auth.
 */
export const DEMO_ADMIN = { email: 'demo@mail.com', password: 'feedback360' }

export const isDemoEmail = (email: string) =>
  [DEMO_ADMIN.email, 'hr.admin@arunika.example'].includes(normaliseEmail(email))

const STORAGE_KEY = 'feedback360:demo-db'
const LATENCY = 180

function readStored(): Database | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Database
    return parsed.schemaVersion === SCHEMA_VERSION ? parsed : null
  } catch {
    return null
  }
}

function persist(db: Database) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  } catch {
    /* storage unavailable (private mode, quota) — the demo still works in memory */
  }
}

export function createMockDataService(): DataService {
  let db: Database | null = null

  const current = (): Database => {
    if (!db) db = readStored() ?? createSeedDatabase()
    return db
  }
  const commit = (next: Database): Database => {
    db = next
    persist(next)
    return next
  }
  const patchAssignment = (id: ID, fn: (a: Assignment) => Assignment): Database => {
    const state = current()
    if (!state.assignments.some((a) => a.id === id)) throw new Error('Assessment assignment not found.')
    return commit({ ...state, assignments: state.assignments.map((a) => (a.id === id ? fn(a) : a)) })
  }

  const assign = (state: Database, pairs: Array<Pick<Assignment, 'evaluatorId' | 'evaluateeId' | 'relationship'>>) => {
    let cycle = getAssessmentCycle(state.periods)
    if (cycle && cycle.status !== 'active') throw new Error('Assessments are closed.')
    const ids = new Set(state.employees.map((e) => e.id))
    const valid = pairs.filter(({ evaluatorId, evaluateeId }) =>
      evaluatorId !== evaluateeId && ids.has(evaluatorId) && ids.has(evaluateeId))
    const result: AssignResult & { relationshipsUpdated: number } = {
      created: 0, duplicates: 0, invalid: pairs.length - valid.length, relationshipsUpdated: 0,
    }
    if (!valid.length) return { db: state, result }

    if (!cycle) {
      const questionnaire = state.questionnaireVersions.find((version) => version.status === 'published')
      if (!questionnaire) throw new Error('The assessment questionnaire is unavailable.')
      const today = new Date().toISOString().slice(0, 10)
      cycle = {
        id: uid('per'), name: '360 Feedback', startDate: today, deadline: today,
        status: 'active', questionnaireVersionId: questionnaire.id,
      }
    }
    const periodId = cycle.id
    const existing = new Map(state.assignments.filter((a) => a.periodId === periodId).map((a) => [`${a.evaluatorId}|${a.evaluateeId}`, a]))
    for (const { evaluatorId, evaluateeId, relationship } of valid) {
      const key = `${evaluatorId}|${evaluateeId}`
      const assignment = existing.get(key)
      if (assignment && relationship && assignment.relationship !== relationship) {
        existing.set(key, { ...assignment, relationship })
        result.relationshipsUpdated += 1
      } else if (assignment) {
        result.duplicates += 1
      } else {
        result.created += 1
        existing.set(key, {
          id: uid('asg'), periodId, evaluatorId, evaluateeId, relationship, status: 'not_started', answers: {},
          startedAt: null, updatedAt: null, submittedAt: null, reopenedAt: null,
        })
      }
    }
    return {
      db: {
        ...state,
        periods: state.periods.length ? state.periods : [cycle],
        assignments: [...state.assignments.filter((a) => a.periodId !== periodId), ...existing.values()],
      },
      result,
    }
  }

  return {
    async loadDashboardRatings() {
      return undefined
    },

    async loadIndividualReport(leaderId, periodId) {
      return buildIndividualReport(current(), leaderId, periodId)
    },

    async load() {
      await delay(450)
      return current()
    },

    async reset() {
      await delay(LATENCY)
      try {
        localStorage.removeItem(STORAGE_KEY)
      } catch {
        /* ignore */
      }
      return commit(createSeedDatabase())
    },

    async requestAccess(email) {
      await delay(500)
      const target = normaliseEmail(email)
      return current().employees.find((e) => e.email && e.email.toLowerCase() === target && e.status === 'active') ?? null
    },

    async adminSignIn(email, password) {
      await delay(500)
      return isDemoEmail(email) && password === DEMO_ADMIN.password
    },

    async signOut() {},

    async saveDraft(assignmentId, answers: Answers) {
      await delay(LATENCY)
      const now = new Date().toISOString()
      return patchAssignment(assignmentId, (a) => {
        if (a.status === 'completed') throw new Error('This assessment has already been submitted.')
        return { ...a, answers, status: 'in_progress', startedAt: a.startedAt ?? now, updatedAt: now }
      })
    },

    async submitAssessment(assignmentId, answers: Answers) {
      await delay(LATENCY + 250)
      const now = new Date().toISOString()
      return patchAssignment(assignmentId, (a) => {
        if (a.status === 'completed') throw new Error('This assessment has already been submitted.')
        return { ...a, answers, status: 'completed', startedAt: a.startedAt ?? now, updatedAt: now, submittedAt: now }
      })
    },

    async reopenAssessment(assignmentId) {
      await delay(LATENCY)
      if (current().settings.adminRole !== 'hr_admin') throw new Error('Only HR Admins can reopen a submitted assessment.')
      const now = new Date().toISOString()
      return patchAssignment(assignmentId, (a) => ({ ...a, status: 'in_progress', submittedAt: null, reopenedAt: now, updatedAt: now }))
    },

    async saveEmployee(input: EmployeeInput) {
      await delay(LATENCY)
      const state = current()
      const email = normaliseEmail(input.email)
      if (email && state.employees.some((e) => e.email.toLowerCase() === email && e.id !== input.id)) {
        throw new Error('Another employee already uses this email address.')
      }
      if (input.id) {
        return commit({
          ...state,
          employees: state.employees.map((e) => (e.id === input.id ? { ...e, ...input, email, id: e.id } : e)),
        })
      }
      const employee: Employee = {
        id: uid('emp'),
        name: input.name.trim(),
        email,
        position: input.position.trim(),
        departmentId: input.departmentId,
        isLeader: input.isLeader,
        managerId: null,
        status: input.status,
        joinDate: new Date().toISOString().slice(0, 10),
      }
      return commit({ ...state, employees: [...state.employees, employee] })
    },

    async importEmployees(rows) {
      await delay(LATENCY + 300)
      const state = current()
      const employees = [...state.employees]
      const validated = prepareEmployeeImport(rows, state.departments)
      const result: ImportResult = { created: 0, updated: 0, skipped: validated.skipped }
      for (const { name, email, position, departmentId, isLeader } of validated.employees) {
        const idx = employees.findIndex((e) => e.email.toLowerCase() === email)
        if (idx >= 0) {
          employees[idx] = { ...employees[idx], name, position: position || employees[idx].position, departmentId, isLeader }
          result.updated += 1
        } else {
          employees.push({
            id: uid('emp'), name, email, position: position || 'Staff', departmentId, isLeader,
            managerId: null, status: 'active', joinDate: new Date().toISOString().slice(0, 10),
          })
          result.created += 1
        }
      }
      return { db: commit({ ...state, employees }), result }
    },

    async savePeriod(input) {
      await delay(LATENCY)
      const state = current()
      if (input.deadline < input.startDate) throw new Error('The deadline must be on or after the start date.')
      // Only one period can be active at a time.
      const demote = (p: Database['periods'][number]) =>
        input.status === 'active' && p.status === 'active' ? { ...p, status: 'closed' as const } : p
      if (input.id) {
        return commit({
          ...state,
          periods: state.periods.map((p) => (p.id === input.id ? { ...p, ...input, id: p.id } : demote(p))),
        })
      }
      return commit({ ...state, periods: [{ ...input, id: uid('per') }, ...state.periods.map(demote)] })
    },

    async publishQuestionnaire({ title, questions, changeNote }) {
      await delay(LATENCY + 200)
      const state = current()
      const nextVersion = Math.max(0, ...state.questionnaireVersions.map((v) => v.version)) + 1
      const published = state.questionnaireVersions.find((v) => v.status === 'published')
      const id = uid('qv')
      return commit({
        ...state,
        // Earlier versions are kept untouched so historical results stay readable.
        questionnaireVersions: [
          {
            id, version: nextVersion, title: title.trim(), status: 'published', publishedAt: new Date().toISOString(),
            changeNote: changeNote.trim() || `Version ${nextVersion}`, scale: published?.scale ?? [], questions,
          },
          ...state.questionnaireVersions.map((v) => ({ ...v, status: 'archived' as const })),
        ],
        // Periods without any response yet pick up the new version; others keep theirs.
        periods: state.periods.map((p) =>
          state.assignments.some((a) => a.periodId === p.id && a.status !== 'not_started') ? p : { ...p, questionnaireVersionId: id },
        ),
      })
    },

    async createAssignments(pairs) {
      await delay(LATENCY + 150)
      const { db: next, result } = assign(current(), pairs)
      return { db: commit(next), result }
    },

    async importFeedbackMapping({ newEmployees, assignments }) {
      await delay(LATENCY + 150)
      const state = current()
      const byEmail = new Map(state.employees.filter(({ email }) => email).map((employee) => [normaliseEmail(employee.email), employee]))
      const names = new Set(state.employees.map((employee) => employeeNameKey(employee.name)))
      const added: Employee[] = []
      const existingDepartment = state.departments.find(({ name }) => name === UNASSIGNED_DEPARTMENT)
      const department = existingDepartment ?? { id: uid('dep'), name: UNASSIGNED_DEPARTMENT }
      for (const { name, email } of newEmployees) {
        const key = normaliseEmail(email)
        if (!isEmployeeEmail(key) || Array.from(name.trim()).length < 2) {
          throw new Error('Each new employee needs a name and a valid email.')
        }
        if (byEmail.has(key)) continue
        const nameKey = employeeNameKey(name)
        if (names.has(nameKey)) {
          throw new Error('An employee name is listed with more than one email. Verify the registered email in Employees and upload the workbook again.')
        }
        names.add(nameKey)
        const employee: Employee = {
          id: uid('emp'), name: name.trim(), email: key, position: 'Unspecified', departmentId: department.id,
          isLeader: true, status: 'active', managerId: null, joinDate: null,
        }
        byEmail.set(key, employee)
        added.push(employee)
      }
      const activeId = (email: string) => {
        const employee = byEmail.get(normaliseEmail(email))
        return employee?.status === 'active' ? employee.id : ''
      }
      const emptyEmailEvaluateeId = (name: string) => {
        const key = employeeNameKey(name)
        const matches = [...state.employees, ...added].filter((employee) => employeeNameKey(employee.name) === key)
        if (matches.length) return matches.length === 1 && matches[0].status === 'active' ? matches[0].id : ''
        const employee: Employee = {
          id: uid('emp'), name: name.trim(), email: '', position: 'Unspecified', departmentId: department.id,
          isLeader: true, status: 'active', managerId: null, joinDate: null,
        }
        added.push(employee)
        return employee.id
      }
      const pairs = assignments.map((assignment) => {
        const evaluatorId = activeId(assignment.evaluatorEmail)
        const evaluateeId = assignment.evaluateeEmail !== null ? activeId(assignment.evaluateeEmail)
          : evaluatorId && Array.from(assignment.evaluateeName.trim()).length >= 2 ? emptyEmailEvaluateeId(assignment.evaluateeName) : ''
        return { evaluatorId, evaluateeId, relationship: assignment.relationship }
      })
      const { db: next, result } = assign({
        ...state,
        departments: added.length && !existingDepartment ? [...state.departments, department] : state.departments,
        employees: [...state.employees, ...added],
      }, pairs)
      return { db: commit(next), result: { ...result, employeesCreated: added.length } }
    },

    async removeAssignment(assignmentId) {
      await delay(LATENCY)
      const state = current()
      const target = state.assignments.find((a) => a.id === assignmentId)
      if (target?.status === 'completed') throw new Error('Submitted assessments cannot be removed. Reopen it first.')
      return commit({ ...state, assignments: state.assignments.filter((a) => a.id !== assignmentId) })
    },

    async updateSettings(patch) {
      await delay(80)
      const state = current()
      return commit({ ...state, settings: { ...state.settings, ...patch } })
    },
  }
}
