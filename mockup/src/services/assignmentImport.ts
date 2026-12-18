import type { Assignment, Employee, EvaluateeRelationship } from '@/types'
import { isEmployeeEmail, normaliseEmail } from './employeeImport'
import type { FeedbackMappingInput } from './types'

type SpreadsheetRow = Record<string, unknown>
type Pair = Pick<Assignment, 'evaluatorId' | 'evaluateeId'>
type ExistingPair = Pair & Pick<Assignment, 'relationship'>
type MappingAssignment = FeedbackMappingInput['assignments'][number] & {
  row: number
  column: string
  evaluatorName: string
  evaluateeName: string
  updatesExisting: boolean
}

export const MAPPING_SHEET_NAME = 'Mapping 360 Feedback'
export const UNASSIGNED_DEPARTMENT = 'Unassigned'

const headerKey = (header: string) => header.trim().toLowerCase().replace(/[\s_-]+/g, '')
const nameKey = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
const cellText = (value: unknown) => String(value ?? '').trim()
const pairKey = ({ evaluatorId, evaluateeId }: Pair) => `${evaluatorId}:${evaluateeId}`

// Each column describes the person being assessed by the employee on the row.
const evaluateeRelationship = (key: string): EvaluateeRelationship | undefined => {
  if (key === 'superior') return 'superior'
  if (/^directreports\d*$/.test(key)) return 'direct_report'
  if (/^peers\d*$/.test(key)) return 'peer'
}

export interface MappingPreview extends FeedbackMappingInput {
  assignments: MappingAssignment[]
  skipped: Array<{ row: number; column: string; reason: string }>
}

export function readAssignmentImport(rows: SpreadsheetRow[], employees: Employee[], existing: ExistingPair[]) {
  const columns = Object.keys(rows[0] ?? {}).map((column) => ({ column, key: headerKey(column) }))
  const findColumn = (...keys: string[]) => columns.find(({ key }) => keys.includes(key))?.column
  const nameColumn = findColumn('nama', 'name', 'fullname')
  const emailColumn = findColumn('email', 'emailaddress')
  const evaluatorColumn = findColumn('evaluatoremail')
  const evaluateeColumn = findColumn('evaluateeemail')
  const relationshipColumns = columns.flatMap(({ column, key }) => {
    const relationship = evaluateeRelationship(key)
    return relationship ? [{ column, relationship }] : []
  })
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

  const saved = new Map(existing.map((assignment) => [pairKey(assignment), assignment]))
  const seen = new Map<string, MappingAssignment | null>()
  rows.forEach((row, index) => {
    const rowNumber = typeof row.__rowNum__ === 'number' ? row.__rowNum__ + 1 : index + 2
    const email = cellText(row[emailColumn])
    const evaluator = fromEmail(email)
    const skip = (column: string, reason: string) => preview.skipped.push({ row: rowNumber, column, reason })
    if (!evaluator) {
      skip(emailColumn, isEmployeeEmail(email) ? 'Enter the evaluator’s name to add this email.' : 'Enter a valid email for the evaluator on this row.')
      return
    }
    if (evaluator.status !== 'active') {
      skip(emailColumn, `${evaluator.name} is inactive.`)
      return
    }

    for (const { column, relationship } of relationshipColumns) {
      const value = cellText(row[column])
      if (!value) continue
      const matches = value.includes('@') ? [fromEmail(value)] : [...(byName.get(nameKey(value))?.values() ?? [])]
      if (matches.length > 1) {
        skip(column, `More than one employee matches “${value}”. Enter their email address.`)
        continue
      }
      const [evaluatee] = matches
      if (!evaluatee) {
        skip(column, `Evaluatee “${value}” was not found. Add their name and email in Employees or in a Nama and Email row in this workbook.`)
        continue
      }
      if (evaluatee.status !== 'active' || evaluator.id === evaluatee.id) {
        skip(column, evaluator.id === evaluatee.id ? 'An employee cannot evaluate themselves.' : `${evaluatee.name} is inactive.`)
        continue
      }
      const pair = { evaluatorId: evaluator.id, evaluateeId: evaluatee.id }
      const key = pairKey(pair)
      const previous = seen.get(key)
      if (previous && previous.relationship !== relationship) {
        const reason = `${evaluatee.name} appears under conflicting relationships on ${evaluator.name}’s row. Keep only the correct column and re-upload.`
        preview.skipped.push({ row: previous.row, column: previous.column, reason })
        skip(column, reason)
        seen.set(key, null)
        continue
      }
      if (previous !== undefined) {
        skip(column, `${evaluatee.name} is already listed for this evaluator in the file.`)
        continue
      }
      seen.set(key, {
        evaluatorEmail: normaliseEmail(evaluator.email), evaluateeEmail: normaliseEmail(evaluatee.email),
        row: rowNumber, column, relationship, evaluatorName: evaluator.name, evaluateeName: evaluatee.name,
        updatesExisting: saved.has(key),
      })
    }
  })
  for (const [key, assignment] of seen) {
    if (!assignment) continue
    if (saved.get(key)?.relationship === assignment.relationship) {
      preview.skipped.push({ row: assignment.row, column: assignment.column, reason: `${assignment.evaluateeName} is already assigned with this relationship.` })
    } else {
      preview.assignments.push(assignment)
    }
  }
  return { kind: 'mapping' as const, preview }
}
