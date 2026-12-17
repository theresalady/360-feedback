import { useMemo } from 'react'
import { EyeOff } from 'lucide-react'
import { NavLink, useParams } from 'react-router-dom'
import { IndividualReport } from '@/components/results/IndividualReport'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { PeriodSelect } from '@/components/shared/Filters'
import { EmptyState, PageHeader } from '@/components/shared/States'
import { Card } from '@/components/ui/card'
import { buildIndividualReport, filterAssignments, formatScore, getVersionForPeriod, leaderSummaries, ratingQuestions } from '@/domain/analytics'
import { usePeriodParam } from '@/hooks/usePeriodParam'
import { cn } from '@/lib/utils'
import { useDb } from '@/store/appStore'

/** Individual results: pick a person on the left, read their averages and feedback on the right. */
export function ResultsPage() {
  const db = useDb()
  const { leaderId } = useParams()
  const { period, periodId, setPeriodId } = usePeriodParam()

  const leaders = useMemo(() => {
    if (!period) return []
    const questions = ratingQuestions(getVersionForPeriod(db, period.id))
    return leaderSummaries(db, filterAssignments(db, { periodId: period.id }), questions)
  }, [db, period])

  const selectedId = leaders.some((l) => l.leader.id === leaderId) ? leaderId! : leaders[0]?.leader.id
  const report = useMemo(() => (selectedId ? buildIndividualReport(db, selectedId, periodId) : null), [db, selectedId, periodId])

  return (
    <div className="space-y-6">
      <PageHeader title="Individual results" description="Average scores and written feedback each person received from their evaluators." actions={<PeriodSelect value={periodId} onChange={setPeriodId} />} />
      {leaders.length === 0 || !report ? (
        <EmptyState title="No results yet" description="Results appear once assessments are assigned and submitted." />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Card className="overflow-hidden lg:sticky lg:top-20">
            <nav aria-label="People" className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible">
              {leaders.map((l) => {
                const visible = l.responses >= db.settings.minResponseThreshold
                return (
                  <NavLink
                    key={l.leader.id}
                    to={`/admin/results/${l.leader.id}`}
                    aria-current={l.leader.id === selectedId ? 'page' : undefined}
                    className={cn(
                      'flex min-h-14 shrink-0 items-center gap-3 rounded-lg px-3 py-2 transition-colors',
                      l.leader.id === selectedId ? 'bg-teal-50 text-teal-900' : 'text-slate-800 hover:bg-slate-50',
                    )}
                  >
                    <EmployeeAvatar name={l.leader.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{l.leader.name}</span>
                      <span className="block truncate text-xs text-slate-600">
                        {l.departmentName} · {l.completion.completed}/{l.completion.total}
                      </span>
                    </span>
                    <span className="tabular text-sm font-semibold text-slate-900">{visible ? formatScore(l.overall) : <EyeOff className="h-4 w-4 text-slate-500" aria-label="Hidden" />}</span>
                  </NavLink>
                )
              })}
            </nav>
          </Card>
          <IndividualReport key={selectedId} report={report} />
        </div>
      )}
    </div>
  )
}
