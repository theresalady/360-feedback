import type { SheetRow } from '@/lib/excel'
import type { Database } from '@/types'

export function employeeExportSheets(db: Database): Array<{ name: string; rows: SheetRow[] }> {
  const employees = [...db.employees].sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email))
  const byEmployeeId = new Map(employees.map((employee) => [employee.id, employee]))
  const departmentNames = new Map(db.departments.map(({ id, name }) => [id, name]))
  const periodNames = new Map(db.periods.map(({ id, name }) => [id, name]))

  return [
    {
      name: 'Employees',
      rows: employees.map((employee) => ({
        Name: employee.name,
        Email: employee.email,
        Position: employee.position,
        Department: departmentNames.get(employee.departmentId) ?? null,
        'Is Leader': employee.isLeader ? 'Yes' : 'No',
        Status: employee.status,
        'Join Date': employee.joinDate,
        Manager: employee.managerId ? byEmployeeId.get(employee.managerId)?.name ?? null : null,
        'Manager ID': employee.managerId,
        'Employee ID': employee.id,
        'Department ID': employee.departmentId,
      })),
    },
    {
      name: 'Assignments',
      rows: db.assignments.map((assignment) => ({
        Period: periodNames.get(assignment.periodId) ?? null,
        Evaluator: byEmployeeId.get(assignment.evaluatorId)?.name ?? null,
        'Evaluator Email': byEmployeeId.get(assignment.evaluatorId)?.email ?? null,
        Evaluatee: byEmployeeId.get(assignment.evaluateeId)?.name ?? null,
        'Evaluatee Email': byEmployeeId.get(assignment.evaluateeId)?.email ?? null,
        Status: assignment.status,
        'Started At': assignment.startedAt,
        'Updated At': assignment.updatedAt,
        'Submitted At': assignment.submittedAt,
        'Reopened At': assignment.reopenedAt,
        'Assignment ID': assignment.id,
        'Period ID': assignment.periodId,
        'Evaluator ID': assignment.evaluatorId,
        'Evaluatee ID': assignment.evaluateeId,
      })),
    },
  ]
}
