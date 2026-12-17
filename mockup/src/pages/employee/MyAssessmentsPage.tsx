import { ArrowRight, CalendarClock, CalendarOff, ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { EmptyState } from '@/components/shared/States'
import { AssignmentStatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { answerProgress, completionStats, formatPercent, getVersionForPeriod } from '@/domain/analytics'
import { cn, daysUntil, formatDate } from '@/lib/utils'
import type { AssignmentStatus } from '@/types'
import { useEmployeeSession } from './useEmployeeSession'

const ACTION: Record<AssignmentStatus, string> = {
  not_started: 'Start Assessment',
  in_progress: 'Resume Assessment',
  completed: 'View Submitted Assessment',
}
const ORDER: Record<AssignmentStatus, number> = { in_progress: 0, not_started: 1, completed: 2 }

export function MyAssessmentsPage() {
  const { db, employee, period, assignments } = useEmployeeSession()
  if (!employee) return null

  if (!period)
    return <EmptyState icon={CalendarOff} title="No active assessment period" description="There is nothing to complete right now. You’ll be notified when the next 360° cycle opens." />

  const completion = completionStats(assignments)
  const version = getVersionForPeriod(db, period.id)
  const days = daysUntil(period.deadline)
  const firstName = employee.name.split(' ')[0]
  const sorted = [...assignments].sort((a, b) => ORDER[a.status] - ORDER[b.status])

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Selamat datang, {firstName}</h1>
        <p className="text-sm text-slate-600">
          {completion.total === 0
            ? 'You have not been assigned any assessments in this period.'
            : completion.completed === completion.total
              ? 'You have submitted all of your assessments. Thank you.'
              : `You have ${completion.total - completion.completed} assessment${completion.total - completion.completed === 1 ? '' : 's'} left to submit.`}
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-6 p-5 sm:grid-cols-[1.2fr_1fr] sm:p-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Active period</p>
                <p className="font-semibold text-slate-900">{period.name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Deadline</p>
                <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <CalendarClock className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  {formatDate(period.deadline)}
                  <span className={cn('font-normal', days < 0 ? 'text-red-700' : days <= 7 ? 'text-amber-800' : 'text-slate-600')}>
                    · {days < 0 ? `${Math.abs(days)} days overdue` : days === 0 ? 'due today' : `${days} days left`}
                  </span>
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-slate-800">Your completion</span>
                <span className="tabular text-2xl font-semibold tracking-tight text-slate-900">{formatPercent(completion.rate ?? 0)}</span>
              </div>
              <Progress value={(completion.rate ?? 0) * 100} label="Your completion" />
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-3 sm:border-l sm:pl-6">
            {[
              { label: 'Assigned', value: completion.total },
              { label: 'Completed', value: completion.completed },
              { label: 'Outstanding', value: completion.total - completion.completed },
            ].map((s) => (
              <div key={s.label} className="flex flex-col justify-center">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="tabular text-2xl font-semibold tracking-tight text-slate-900">{s.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <section aria-labelledby="assigned-heading" className="space-y-3">
        <h2 id="assigned-heading" className="text-base font-semibold text-slate-900">
          People you are evaluating
        </h2>
        {sorted.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No one to evaluate" description="HR hasn’t assigned anyone to you for this period. If you think this is a mistake, contact your HR Business Partner." />
        ) : (
          <ul className="space-y-3">
            {sorted.map((a) => {
              const person = db.employees.find((e) => e.id === a.evaluateeId)
              if (!person) return null
              const dept = db.departments.find((d) => d.id === person.departmentId)?.name
              const progress = answerProgress(version, a.answers)
              return (
                <li key={a.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
                      <EmployeeAvatar name={person.name} size="lg" />
                      <div className="min-w-[180px] flex-1">
                        <p className="font-semibold text-slate-900">{person.name}</p>
                        <p className="text-sm text-slate-600">
                          {person.position} · {dept}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <AssignmentStatusBadge status={a.status} />
                          {a.status === 'in_progress' && (
                            <span className="text-xs text-slate-600">
                              {progress.requiredAnswered} of {progress.requiredTotal} answered
                            </span>
                          )}
                          {a.status === 'completed' && <span className="text-xs text-slate-600">Submitted {formatDate(a.submittedAt)}</span>}
                        </div>
                      </div>
                      <Button asChild variant={a.status === 'completed' ? 'outline' : 'default'} className="w-full sm:w-auto">
                        <Link to={`/employee/assessments/${a.id}`}>
                          {ACTION[a.status]} <ArrowRight />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
