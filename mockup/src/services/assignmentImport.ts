import type { Assignment, Employee } from '@/types'
import { isEmployeeEmail, normaliseEmail } from './employeeImport'
import type { FeedbackMappingInput } from './types'

type SpreadsheetRow = Record<string, unknown>
type Pair = Pick<Assignment, 'evaluatorId' | 'evaluateeId'>

export const MAPPING_SHEET_NAME = 'Mapping 360 Feedback'
export const UNASSIGNED_DEPARTMENT = 'Unassigned'

const headerKey = (header: string) => header.trim().toLowerCase().replace(/[\s_-]+/g, '')
const nameKey = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
const cellText = (value: unknown) => String(value ?? '').trim()
const pairKey = ({ evaluatorId, evaluateeId }: Pair) => `${evaluatorId}:${evaluateeId}`

export interface MappingPreview extends FeedbackMappingInput {
  assignments: Array<FeedbackMappingInput['assignments'][number] & { row: number; column: string; evaluatorName: string; evaluateeName: string }>
  skipped: Array<{ row: number; column: string; reason: string }>
}

export function readAssignmentImport(rows: SpreadsheetRow[], employees: Employee[], existing: Pair[]) {
  const columns = Object.keys(rows[0] ?? {}).map((column) => ({ column, key: headerKey(column) }))
  const findColumn = (...keys: string[]) => columns.find(({ key }) => keys.includes(key))?.column
  const nameColumn = findColumn('nama', 'name', 'fullname')
  const emailColumn = findColumn('email', 'emailaddress')
  const evaluatorColumn = findColumn('evaluatoremail')
  const evaluateeColumn = findColumn('evaluateeemail')
  const relationshipColumns = columns
    .filter(({ key }) => /^(superior|directreports\d*|peers\d*)$/.test(key))
    .map(({ column }) => column)
  type Person = Pick<Employee, 'id' | 'name' | 'email' | 'status'>
  const byEmail = new Map<string, Person>(employees.map((employee) => [normaliseEmail(employee.email), employee]))
  const fromEmail = (value: unknown) => byEmail.get(normaliseEmail(cellText(value)))

  if (evaluatorColumn && evaluateeColumn && !relationshipColumns.length) {
    const pairs = rows.map((row) => ({
      evaluatorId: fromEmail(row[evaluatorColumn])?.id ?? '',
      evaluateeId: fromEmail(row[evaluateeColumn])?.id ?? '',
    }))
    return { kind: 'pairs' as const, pairs }
  }

  if (!nameColumn || !emailColumn || !relationshipColumns.length) {
    throw new Error('Use Name or Nama and Email with Superior, Direct Reports or Peers, or use Evaluator Email and Evaluatee Email.')
  }

  const preview: MappingPreview = { newEmployees: [], assignments: [], skipped: [] }
  for (const row of rows) {
    const email = normaliseEmail(cellText(row[emailColumn]))
    const name = cellText(row[nameColumn])
    if (byEmail.has(email) || !isEmployeeEmail(email) || Array.from(name).length < 2) continue
    preview.newEmployees.push({ name, email })
    byEmail.set(email, { id: email, name, email, status: 'active' })
  }

  const byName = new Map<string, Map<string, Person>>()
  const addName = (name: string, employee: Person) => {
    const key = nameKey(name)
    if (!key) return
    const matches = byName.get(key) ?? new Map<string, Person>()
    matches.set(employee.id, employee)
    byName.set(key, matches)
  }
  for (const employee of employees) addName(employee.name, employee)
  for (const row of rows) {
    const employee = fromEmail(row[emailColumn])
    if (employee) addName(cellText(row[nameColumn]), employee)
  }

  const saved = new Set(existing.map(pairKey))
  const seen = new Set<string>()
  rows.forEach((row, index) => {
    const rowNumber = typeof row.__rowNum__ === 'number' ? row.__rowNum__ + 1 : index + 2
    const email = cellText(row[emailColumn])
    const evaluatee = fromEmail(email)
    const skip = (column: string, reason: string) => preview.skipped.push({ row: rowNumber, column, reason })
    if (!evaluatee) {
      skip(emailColumn, isEmployeeEmail(email) ? 'Enter the employee’s name to add this email.' : 'Enter a valid email for the employee being evaluated.')
      return
    }
    if (evaluatee.status !== 'active') {
      skip(emailColumn, `${evaluatee.name} is inactive.`)
      return
    }

    for (const column of relationshipColumns) {
      const value = cellText(row[column])
      if (!value) continue
      const matches = value.includes('@') ? [fromEmail(value)] : [...(byName.get(nameKey(value))?.values() ?? [])]
      if (matches.length > 1) {
        skip(column, `More than one employee matches “${value}”. Enter their email address.`)
        continue
      }
      const [evaluator] = matches
      if (!evaluator) {
        skip(column, `Evaluator “${value}” was not found. Add their name and email in a Nama and Email row in this workbook.`)
        continue
      }
      if (evaluator.status !== 'active' || evaluator.id === evaluatee.id) {
        skip(column, evaluator.id === evaluatee.id ? 'An employee cannot evaluate themselves.' : `${evaluator.name} is inactive.`)
        continue
      }
      const pair = { evaluatorId: evaluator.id, evaluateeId: evaluatee.id }
      const key = pairKey(pair)
      if (saved.has(key) || seen.has(key)) {
        skip(column, saved.has(key) ? `${evaluator.name} is already assigned in this period.` : `${evaluator.name} already appears for this employee in the file.`)
        continue
      }
      seen.add(key)
      preview.assignments.push({
        evaluatorEmail: normaliseEmail(evaluator.email), evaluateeEmail: normaliseEmail(evaluatee.email),
        row: rowNumber, column, evaluatorName: evaluator.name, evaluateeName: evaluatee.name,
      })
    }
  })
  return { kind: 'mapping' as const, preview }
}
