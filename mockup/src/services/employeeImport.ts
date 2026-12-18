import type { Department } from '@/types'
import type { EmployeeInput, ImportResult } from './types'

export const normaliseEmail = (email: string) => email.trim().toLowerCase()
export const isEmployeeEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

export function prepareEmployeeImport(rows: Array<Record<string, unknown>>, departments: Department[]) {
  const byName = new Map(departments.map((department) => [department.name.toLowerCase(), department.id]))
  const employees: Array<Omit<EmployeeInput, 'id' | 'status'>> = []
  const skipped: ImportResult['skipped'] = []

  rows.forEach((row, index) => {
    const cells = Object.entries(row)
    const get = (...keys: string[]) => {
      const entry = cells.find(([key]) => keys.includes(key.trim().toLowerCase().replace(/[\s_-]+/g, '')))
      return String(entry?.[1] ?? '').trim()
    }
    const name = get('name', 'nama', 'fullname')
    const email = normaliseEmail(get('email', 'emailaddress'))
    const position = get('position', 'jabatan', 'title')
    const department = get('department', 'departemen', 'dept')
    const departmentId = byName.get(department.toLowerCase())
    const isLeader = ['true', 'yes', 'y', '1', 'ya'].includes(get('isleader', 'leader', 'evaluated').toLowerCase())
    const rowNumber = typeof row.__rowNum__ === 'number' ? row.__rowNum__ + 1 : index + 2
    if (!name || !email) {
      skipped.push({ row: rowNumber, reason: 'Name and email are required' })
    } else if (Array.from(name).length < 2) {
      skipped.push({ row: rowNumber, reason: 'Name must have at least two characters' })
    } else if (!isEmployeeEmail(email)) {
      skipped.push({ row: rowNumber, reason: `Invalid email “${email}”` })
    } else if (!departmentId) {
      skipped.push({ row: rowNumber, reason: `Unknown department “${department || '—'}”` })
    } else {
      employees.push({ name, email, position, departmentId, isLeader })
    }
  })

  return { employees, skipped }
}
