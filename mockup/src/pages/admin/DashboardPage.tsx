import { useMemo, useState } from 'react'
import { ArrowRight, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { CompetencyBars } from '@/components/charts/CompetencyBars'
import { CompetencyRadar } from '@/components/charts/CompetencyRadar'
import { CompletionDonut } from '@/components/charts/CompletionDonut'
import { DepartmentComparison } from '@/components/charts/DepartmentComparison'
import { RatingDistribution } from '@/components/charts/RatingDistribution'
import { StackedProgress } from '@/components/charts/StackedProgress'
import { KeyFacts } from '@/components/dashboard/KeyFacts'
import { LeaderHeatmap } from '@/components/dashboard/LeaderHeatmap'
import { DepartmentSelect, PeriodSelect } from '@/components/shared/Filters'
import { EmptyState, PageHeader } from '@/components/shared/States'
import { AssignmentStatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  buildInsights, competencyStats, completionByEvaluatorDepartment, completionStats, departmentSummaries, filterAssignments, formatPercent, formatScore,
  getVersionForPeriod, leaderSummaries, overallScore, ratingQuestions, totalRatings,
} from '@/domain/analytics'
import { usePeriodParam } from '@/hooks/usePeriodParam'
import { SERIES, departmentColor } from '@/lib/chartTheme'
import { exportWorkbook } from '@/lib/excel'
import { cn, formatDate } from '@/lib/utils'
import { errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'

export function DashboardPage() {
  const db = useDb()
  const { period, periodId, setPeriodId } = usePeriodParam()
  const [departmentId, setDepartmentId] = useState('all')
  const [hiddenDepartments, setHiddenDepartments] = useState<string[]>([])

  const view = useMemo(() => {
    if (!period) return null
    const version = getVersionForPeriod(db, period.id)
    const questions = ratingQuestions(version)
    const assignments = filterAssignments(db, { periodId: period.id, departmentId })
    const allAssignments = filterAssignments(db, { periodId: period.id })
    const stats = competencyStats(assignments, questions)
    const leaders = leaderSummaries(db, assignments, questions)
    return {
      version,
      assignments,
      stats,
      leaders,
      overall: overallScore(stats),
      completion: completionStats(assignments),
      departments: departmentSummaries(db, allAssignments, questions),
      completionByDept: completionByEvaluatorDepartment(db, assignments),
      insights: buildInsights(assignments, version),
      employees: db.employees.filter((e) => e.status === 'active' && (departmentId === 'all' || e.departmentId === departmentId)).length,
      outstanding: assignments.filter((a) => a.status !== 'completed'),
    }
  }, [db, period, departmentId])

  if (!period || !view)
    return (
      <div className="space-y-6">
        <PageHeader title="Executive dashboard" />
        <EmptyState title="No assessment period yet" description="Create an assessment period to start collecting 360° feedback." />
      </div>
    )

  const colorOf = (id: string) => departmentColor(db.departments.findIndex((d) => d.id === id))
  const departmentName = departmentId === 'all' ? 'All departments' : db.departments.find((d) => d.id === departmentId)?.name
  const nameOf = (id: string) => db.employees.find((e) => e.id === id)?.name ?? '—'

  const metrics = [
    { label: 'Employees', value: String(view.employees), hint: departmentName },
    { label: 'Evaluated leaders', value: String(view.leaders.length), hint: 'receiving feedback' },
    { label: 'Assignments', value: String(view.completion.total), hint: 'evaluator → leader' },
    { label: 'Completed', value: String(view.completion.completed), hint: `${view.completion.inProgress} in progress · ${view.completion.notStarted} not started` },
    { label: 'Completion rate', value: formatPercent(view.completion.rate), hint: `${view.completion.completed} of ${view.completion.total}` },
    { label: 'Overall competency score', value: formatScore(view.overall), hint: `${totalRatings(view.stats)} ratings · scale 1–5` },
  ]

  const exportSummary = async () => {
    try {
      await exportWorkbook(`360-feedback-dashboard-${period.name.replace(/\s+/g, '-').toLowerCase()}`, [
        { name: 'Competencies', rows: view.stats.map((s) => ({ Competency: s.title, Average: s.average === null ? null : Number(s.average.toFixed(2)), Responses: s.count, 'Rated 1': s.distribution[0], 'Rated 2': s.distribution[1], 'Rated 3': s.distribution[2], 'Rated 4': s.distribution[3], 'Rated 5': s.distribution[4] })) },
        {
          name: 'Leaders',
          rows: view.leaders.map((l) => {
            const visible = l.responses >= db.settings.minResponseThreshold
            return {
              Leader: l.leader.name, Department: l.departmentName, Submitted: l.completion.completed, Assigned: l.completion.total,
              Overall: visible && l.overall !== null ? Number(l.overall.toFixed(2)) : null,
              ...Object.fromEntries(l.stats.map((s) => [s.shortTitle, visible && s.average !== null ? Number(s.average.toFixed(2)) : null])),
            }
          }),
        },
      ])
      toast.success('Dashboard summary exported')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive dashboard"
        description={`${period.name} · ${formatDate(period.startDate)} – ${formatDate(period.deadline)} · submitted assessments only`}
        actions={
          <>
            <PeriodSelect value={periodId} onChange={setPeriodId} />
            <DepartmentSelect value={departmentId} onChange={setDepartmentId} />
            <Button variant="outline" onClick={exportSummary}>
              <Download /> Export
            </Button>
          </>
        }
      />

      {/* 8.1 Overview metrics — one strip rather than six separate cards */}
      <Card>
        <dl className="grid grid-cols-2 divide-slate-200 md:grid-cols-3 xl:grid-cols-6 xl:divide-x">
          {metrics.map((m, i) => (
            <div key={m.label} className={cn('p-5', i === metrics.length - 1 && 'bg-teal-50/60 xl:rounded-r-xl')}>
              <dt className="text-xs font-medium text-slate-600">{m.label}</dt>
              <dd className="tabular mt-1 text-[28px] font-semibold leading-none tracking-tight text-slate-900">{m.value}</dd>
              <dd className="mt-1.5 text-xs text-slate-600">{m.hint}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card aria-label="Key facts">
        <KeyFacts insights={view.insights} />
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Competency overview</CardTitle>
            <CardDescription>Average score, 0–5, against the 3.0 benchmark.</CardDescription>
          </CardHeader>
          <CardContent>
            <CompetencyRadar series={[{ name: departmentName ?? 'Average', color: SERIES.primary, stats: view.stats }]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Competency performance</CardTitle>
            <CardDescription>Average score and difference from 3.0.</CardDescription>
          </CardHeader>
          <CardContent>
            <CompetencyBars stats={view.stats} />
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Rating distribution</CardTitle>
            <CardDescription>Number of ratings 1–5 per competency.</CardDescription>
          </CardHeader>
          <CardContent>
            <RatingDistribution stats={view.stats} scale={view.version.scale} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Assessment completion</CardTitle>
            <CardDescription>{view.completion.total} assignments.</CardDescription>
          </CardHeader>
          <CardContent>
            <CompletionDonut completion={view.completion} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Department comparison</CardTitle>
            <CardDescription>Average score of the leaders in each department.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Departments shown">
            {view.departments.map((d) => {
              const on = !hiddenDepartments.includes(d.departmentId)
              return (
                <button
                  key={d.departmentId}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setHiddenDepartments((h) => (on ? [...h, d.departmentId] : h.filter((x) => x !== d.departmentId)))}
                  className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors', on ? 'border-slate-300 bg-white text-slate-900' : 'border-transparent bg-slate-100 text-slate-500 line-through')}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: on ? colorOf(d.departmentId) : '#94a3b8' }} />
                  {d.name}
                </button>
              )
            })}
          </div>
        </CardHeader>
        <CardContent>
          <DepartmentComparison departments={view.departments.filter((d) => !hiddenDepartments.includes(d.departmentId))} colorOf={colorOf} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Leadership competency heatmap</CardTitle>
          <CardDescription>Average score per leader. Select a leader to open their results.</CardDescription>
        </CardHeader>
        <CardContent>
          {view.leaders.length ? (
            <LeaderHeatmap leaders={view.leaders} competencies={view.stats} threshold={db.settings.minResponseThreshold} />
          ) : (
            <EmptyState title="No leaders in this selection" description="Add assignments for this period to see results here." />
          )}
        </CardContent>
      </Card>

      {/* 8.7 Assessment completion */}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Completion by evaluator department</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {view.completionByDept.map((d) => (
                <li key={d.departmentId} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium text-slate-800">{d.name}</span>
                    <span className="tabular text-slate-600">
                      <span className="font-semibold text-slate-900">{formatPercent(d.rate)}</span> · {d.completed}/{d.total}
                    </span>
                  </div>
                  <StackedProgress completion={d} label={d.name} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Responses received per leader</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {[...view.leaders].sort((a, b) => (a.completion.rate ?? 0) - (b.completion.rate ?? 0)).map((l) => (
                <li key={l.leader.id} className="grid grid-cols-[minmax(0,1fr)_90px_44px] items-center gap-3 text-sm">
                  <Link to={`/admin/results/${l.leader.id}`} className="truncate rounded font-medium text-slate-800 hover:text-teal-800">
                    {l.leader.name}
                  </Link>
                  <StackedProgress completion={l.completion} label={l.leader.name} />
                  <span className="tabular text-right text-slate-700">
                    {l.completion.completed}/{l.completion.total}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Outstanding assignments</CardTitle>
            <CardDescription>
              {view.outstanding.length} of {view.completion.total} not submitted yet.
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to={`/admin/monitoring?period=${period.id}`}>
              Open monitoring <ArrowRight />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {view.outstanding.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-600">Every assignment has been submitted.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
              {view.outstanding.slice(0, 8).map((a) => (
                <li key={a.id} className="flex min-w-0 items-center justify-between gap-3 border-b py-2.5 text-sm">
                  <span className="min-w-0 truncate">
                    <span className="font-medium text-slate-900">{nameOf(a.evaluatorId)}</span>
                    <span className="text-slate-600"> → {nameOf(a.evaluateeId)}</span>
                  </span>
                  <AssignmentStatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          )}
          {view.outstanding.length > 8 && <p className="pt-3 text-xs text-slate-600">Showing 8 of {view.outstanding.length}. Open monitoring for the full list.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
