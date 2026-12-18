import { ArrowRight, ClipboardCheck, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { EmptyState } from '@/components/shared/States'
import { AssignmentStatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { answerProgress, completionStats, formatPercent, getVersionForPeriod } from '@/domain/analytics'
import { formatDate } from '@/lib/utils'
import type { AssignmentStatus, EvaluateeRelationship } from '@/types'
import { AssessmentGuide } from './AssessmentGuide'
import { useEmployeeSession } from './useEmployeeSession'

const ACTION: Record<AssignmentStatus, string> = {
  not_started: 'Start Assessment',
  in_progress: 'Resume Assessment',
  completed: 'View Submitted Assessment',
}
const STATUS_ORDER: Record<AssignmentStatus, number> = { in_progress: 0, not_started: 1, completed: 2 }
const RELATIONSHIPS = {
  superior: { label: 'Superior', filterLabel: 'Superior', order: 0 },
  peer: { label: 'Peer', filterLabel: 'Peers', order: 1 },
  direct_report: { label: 'Direct Report', filterLabel: 'Direct Reports', order: 2 },
  unspecified: { label: 'Relasi kerja belum ditentukan', filterLabel: 'Unspecified', order: 3 },
} satisfies Record<EvaluateeRelationship | 'unspecified', { label: string; filterLabel: string; order: number }>

function searchName(name: string) {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function MyAssessmentsPage() {
  const { db, employee, period, assignments } = useEmployeeSession()
  const [query, setQuery] = useState('')
  const [relationshipFilter, setRelationshipFilter] = useState('all')
  if (!employee) return null

  if (!period)
    return <EmptyState icon={ClipboardCheck} title="No assessments available" description="Check here when HR assigns your assessments." />

  const completion = completionStats(assignments)
  const version = getVersionForPeriod(db, period.id)
  const firstName = employee.name.split(' ')[0]
  const employeesById = new Map(db.employees.map((person) => [person.id, person]))
  const people = assignments.flatMap((assignment) => {
    const person = employeesById.get(assignment.evaluateeId)
    if (!person) return []
    const relationship: keyof typeof RELATIONSHIPS = assignment.relationship ?? (
      employee.managerId === person.id ? 'superior' : person.managerId === employee.id ? 'direct_report' : 'unspecified'
    )
    return [{ assignment, person, relationship }]
  })
  const nameQuery = searchName(query)
  const filtered = people.filter(({ person, relationship }) =>
    (relationshipFilter === 'all' || relationship === relationshipFilter) && searchName(person.name).includes(nameQuery),
  ).sort((a, b) => RELATIONSHIPS[a.relationship].order - RELATIONSHIPS[b.relationship].order ||
    STATUS_ORDER[a.assignment.status] - STATUS_ORDER[b.assignment.status] || a.person.name.localeCompare(b.person.name),
  )

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Selamat datang, {firstName}</h1>
        <p className="text-sm text-slate-600">
          {completion.total === 0
            ? 'You have no assessments assigned yet.'
            : completion.completed === completion.total
              ? 'You have submitted all of your assessments. Thank you.'
              : `You have ${completion.total - completion.completed} assessment${completion.total - completion.completed === 1 ? '' : 's'} left to submit.`}
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-6 p-5 sm:grid-cols-[1.2fr_1fr] sm:p-6">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-slate-800">Your completion</span>
              <span className="tabular text-2xl font-semibold tracking-tight text-slate-900">{formatPercent(completion.rate ?? 0)}</span>
            </div>
            <Progress value={(completion.rate ?? 0) * 100} label="Your completion" />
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

      <AssessmentGuide />

      <section aria-labelledby="assigned-heading" className="space-y-3">
        <h2 id="assigned-heading" className="text-base font-semibold text-slate-900">
          People you are evaluating
        </h2>
        {people.length > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
              <Input type="search" aria-label="Search by name" placeholder="Search by name" className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
            <Select value={relationshipFilter} onValueChange={setRelationshipFilter}>
              <SelectTrigger className="sm:w-48" aria-label="Filter by relationship">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All relationships</SelectItem>
                {Object.entries(RELATIONSHIPS).map(([value, { filterLabel }]) => (
                  <SelectItem key={value} value={value}>{filterLabel}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {people.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No one to evaluate" description="HR hasn’t assigned anyone to you yet." />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title="No matching assessments" action={
            <Button variant="outline" size="sm" onClick={() => {
              setQuery('')
              setRelationshipFilter('all')
            }}>Clear filters</Button>
          } />
        ) : (
          <ul className="space-y-3">
            {filtered.map(({ assignment: a, person, relationship }) => {
              const progress = answerProgress(version, a.answers)
              return (
                <li key={a.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
                      <EmployeeAvatar name={person.name} size="lg" />
                      <div className="min-w-[180px] flex-1">
                        <p className="font-semibold text-slate-900">{person.name}</p>
                        <p className="text-sm text-slate-600">
                          {RELATIONSHIPS[relationship].label}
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
