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
export const employeeNameKey = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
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
  newEvaluatees: string[]
  unchanged: number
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
  const byEmail = new Map<string, Person>(employees.filter(({ email }) => email).map((employee) => [normaliseEmail(employee.email), employee]))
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

  const preview: MappingPreview = { newEmployees: [], assignments: [], newEvaluatees: [], unchanged: 0, skipped: [] }
  const byName = new Map<string, Map<string, Person>>()
  const addName = (name: string, employee: Person) => {
    const key = employeeNameKey(name)
    if (!key) return
    const matches = byName.get(key) ?? new Map<string, Person>()
    matches.set(employee.id, employee)
    byName.set(key, matches)
  }
  for (const employee of employees) addName(employee.name, employee)
  const newEmailsByName = new Map<string, Set<string>>()
  const newProfiles: FeedbackMappingInput['newEmployees'] = []
  for (const row of rows) {
    const email = normaliseEmail(cellText(row[emailColumn]))
    const name = cellText(row[nameColumn])
    const employee = fromEmail(email)
    if (employee) {
      addName(name, employee)
    } else if (isEmployeeEmail(email) && Array.from(name).length >= 2) {
      const key = employeeNameKey(name)
      const emails = newEmailsByName.get(key) ?? new Set<string>()
      emails.add(email)
      newEmailsByName.set(key, emails)
      newProfiles.push({ name, email })
    }
  }
  for (const { name, email } of newProfiles) {
    const key = employeeNameKey(name)
    if (byName.has(key) || newEmailsByName.get(key)?.size !== 1 || byEmail.has(email)) continue
    preview.newEmployees.push({ name, email })
    byEmail.set(email, { id: email, name, email, status: 'active' })
  }
  for (const row of rows) {
    const employee = fromEmail(row[emailColumn])
    if (employee) addName(cellText(row[nameColumn]), employee)
  }

  const saved = new Map(existing.map((assignment) => [pairKey(assignment), assignment]))
  const seen = new Map<string, MappingAssignment | null>()
  const newEvaluatees = new Set<string>()
  rows.forEach((row, index) => {
    const rowNumber = typeof row.__rowNum__ === 'number' ? row.__rowNum__ + 1 : index + 2
    const email = cellText(row[emailColumn])
    const evaluator = fromEmail(email)
    const skip = (column: string, reason: string) => preview.skipped.push({ row: rowNumber, column, reason })
    if (!evaluator) {
      const name = cellText(row[nameColumn])
      const key = employeeNameKey(name)
      if ([...(byName.get(key)?.values() ?? [])].some((person) => !person.email) && isEmployeeEmail(email)) {
        skip(emailColumn, `Add this email to the existing profile for “${name}” in Employees before assigning them as an evaluator.`)
      } else if (byName.has(key) || (newEmailsByName.get(key)?.size ?? 0) > 1) {
        skip(emailColumn, `“${name}” is listed with a different email. Use the registered email or verify the name and email in Employees.`)
      } else {
        skip(emailColumn, isEmployeeEmail(email) ? 'Enter the evaluator’s name to add this email.' : 'Enter a valid email for the evaluator on this row.')
      }
      return
    }
    if (evaluator.status !== 'active') {
      skip(emailColumn, `${evaluator.name} is inactive.`)
      return
    }

    for (const { column, relationship } of relationshipColumns) {
      const value = cellText(row[column])
      if (!value) continue
      const keyByName = employeeNameKey(value)
      const matches = value.includes('@') ? [fromEmail(value)] : [...(byName.get(keyByName)?.values() ?? [])]
      if (matches.length > 1) {
        skip(column, `More than one employee matches “${value}”. Enter their email address.`)
        continue
      }
      let [evaluatee] = matches
      if (!evaluatee && !value.includes('@') && Array.from(value).length >= 2 && !newEmailsByName.has(keyByName)) {
        evaluatee = { id: `name:${keyByName}`, name: value, email: '', status: 'active' }
        addName(value, evaluatee)
        newEvaluatees.add(value)
      }
      if (!evaluatee) {
        skip(column, `Could not match “${value}”. Enter a name or a registered email.`)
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
        evaluatorEmail: normaliseEmail(evaluator.email), evaluateeEmail: normaliseEmail(evaluatee.email) || null,
        row: rowNumber, column, relationship, evaluatorName: evaluator.name, evaluateeName: evaluatee.name,
        updatesExisting: saved.has(key),
      })
    }
  })
  for (const [key, assignment] of seen) {
    if (!assignment) continue
    if (saved.get(key)?.relationship === assignment.relationship) {
      preview.unchanged += 1
    } else {
      preview.assignments.push(assignment)
    }
  }
  preview.newEvaluatees = [...new Set(preview.assignments.map(({ evaluateeName }) => evaluateeName))].filter((name) => newEvaluatees.has(name))
  return { kind: 'mapping' as const, preview }
}
