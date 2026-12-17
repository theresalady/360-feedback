import { getActivePeriod } from '@/domain/analytics'
import { useAppState } from '@/store/appStore'

/** Signed-in employee plus their assignments in the active period. */
export function useEmployeeSession() {
  const { db, sessionEmployeeId } = useAppState()
  if (!db) throw new Error('data not loaded')
  const employee = db.employees.find((e) => e.id === sessionEmployeeId)
  const period = getActivePeriod(db)
  const assignments = employee && period ? db.assignments.filter((a) => a.periodId === period.id && a.evaluatorId === employee.id) : []
  return { db, employee, period, assignments }
}
