import { createSeedDatabase, SCHEMA_VERSION } from '@/data/seed'
import { delay, uid } from '@/lib/utils'
import type { Answers, Assignment, Database, Employee, ID } from '@/types'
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
export const DEMO_ADMIN = { email: 'hr.admin@arunika.example', password: 'feedback360' }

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

const normaliseEmail = (email: string) => email.trim().toLowerCase()
const truthy = (v: unknown) => ['true', 'yes', 'y', '1', 'ya'].includes(String(v ?? '').trim().toLowerCase())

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

  return {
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
      return current().employees.find((e) => e.email.toLowerCase() === target && e.status === 'active') ?? null
    },

    async adminSignIn(email, password) {
      await delay(500)
      return normaliseEmail(email) === DEMO_ADMIN.email && password === DEMO_ADMIN.password
    },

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
      if (state.employees.some((e) => e.email.toLowerCase() === email && e.id !== input.id)) {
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
      const result: ImportResult = { created: 0, updated: 0, skipped: [] }
      const get = (row: Record<string, unknown>, ...keys: string[]) => {
        const entry = Object.entries(row).find(([k]) => keys.includes(k.trim().toLowerCase().replace(/[\s_-]+/g, '')))
        return String(entry?.[1] ?? '').trim()
      }
      rows.forEach((row, i) => {
        const name = get(row, 'name', 'nama', 'fullname')
        const email = normaliseEmail(get(row, 'email', 'emailaddress'))
        const position = get(row, 'position', 'jabatan', 'title')
        const deptName = get(row, 'department', 'departemen', 'dept')
        const dept = state.departments.find((d) => d.name.toLowerCase() === deptName.toLowerCase())
        const rowNo = i + 2 // header is row 1
        if (!name || !email) return result.skipped.push({ row: rowNo, reason: 'Name and email are required' })
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return result.skipped.push({ row: rowNo, reason: `Invalid email “${email}”` })
        if (!dept) return result.skipped.push({ row: rowNo, reason: `Unknown department “${deptName || '—'}”` })
        const isLeader = truthy(get(row, 'isleader', 'leader', 'evaluated'))
        const idx = employees.findIndex((e) => e.email.toLowerCase() === email)
        if (idx >= 0) {
          employees[idx] = { ...employees[idx], name, position: position || employees[idx].position, departmentId: dept.id, isLeader }
          result.updated += 1
        } else {
          employees.push({
            id: uid('emp'), name, email, position: position || 'Staff', departmentId: dept.id, isLeader,
            managerId: null, status: 'active', joinDate: new Date().toISOString().slice(0, 10),
          })
          result.created += 1
        }
        return undefined
      })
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

    async createAssignments(periodId, pairs) {
      await delay(LATENCY + 150)
      const state = current()
      const existing = new Set(state.assignments.filter((a) => a.periodId === periodId).map((a) => `${a.evaluatorId}|${a.evaluateeId}`))
      const ids = new Set(state.employees.map((e) => e.id))
      const result: AssignResult = { created: 0, duplicates: 0, invalid: 0 }
      const created: Assignment[] = []
      for (const { evaluatorId, evaluateeId } of pairs) {
        const key = `${evaluatorId}|${evaluateeId}`
        if (!ids.has(evaluatorId) || !ids.has(evaluateeId) || evaluatorId === evaluateeId) {
          result.invalid += 1
        } else if (existing.has(key)) {
          result.duplicates += 1
        } else {
          existing.add(key)
          result.created += 1
          created.push({
            id: uid('asg'), periodId, evaluatorId, evaluateeId, status: 'not_started', answers: {},
            startedAt: null, updatedAt: null, submittedAt: null, reopenedAt: null,
          })
        }
      }
      return { db: commit({ ...state, assignments: [...state.assignments, ...created] }), result }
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
