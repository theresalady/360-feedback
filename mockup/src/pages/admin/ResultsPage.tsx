import { useEffect, useMemo, useState } from 'react'
import { Download, EyeOff, Loader2 } from 'lucide-react'
import { NavLink, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { IndividualReport } from '@/components/results/IndividualReport'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/shared/States'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { filterAssignments, formatScore, getAssessmentCycle, getVersionForPeriod, leaderSummaries, ratingQuestions, type IndividualReport as Report } from '@/domain/analytics'
import { exportWorkbook } from '@/lib/excel'
import { cn } from '@/lib/utils'
import { dataService, dataSource } from '@/services'
import { errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'

/** Individual results: pick a person on the left, read their averages and feedback on the right. */
export function ResultsPage() {
  const db = useDb()
  const { leaderId } = useParams()
  const period = getAssessmentCycle(db.periods)
  const periodId = period?.id ?? ''

  const leaders = useMemo(() => {
    if (!period) return []
    const questions = ratingQuestions(getVersionForPeriod(db, period.id))
    return leaderSummaries(db, filterAssignments(db, { periodId: period.id }), questions)
  }, [db, period])

  const selectedId = leaders.some((l) => l.leader.id === leaderId) ? leaderId! : leaders[0]?.leader.id
  const [attempt, setAttempt] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<{ key: string; report?: Report | null; error?: string }>()
  const key = JSON.stringify([periodId, period?.questionnaireVersionId, selectedId, attempt])
  const active = result?.key === key ? result : undefined

  useEffect(() => {
    if (!selectedId || !periodId) return
    let cancelled = false
    dataService.loadIndividualReport(selectedId, periodId).then(
      (report) => { if (!cancelled) setResult({ key, report }) },
      (error) => { if (!cancelled) setResult({ key, error: errorMessage(error) }) },
    )
    return () => { cancelled = true }
  }, [selectedId, periodId, key])

  const downloadResults = async () => {
    setExporting(true)
    try {
      const service = dataService
      const reports = new Map<string, Report>()
      for (let index = 0; index < leaders.length; index += 5) {
        await Promise.all(leaders.slice(index, index + 5).map(async ({ leader }) => {
          const report = await service.loadIndividualReport(leader.id, periodId)
          if (!report) throw new Error('A report could not be loaded. Refresh the page and try again.')
          reports.set(leader.id, report)
        }))
      }
      const employees = [...db.employees].sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email))
      const visible = employees.flatMap((employee) => {
        const report = reports.get(employee.id)
        return report?.meetsThreshold ? [report] : []
      })
      await exportWorkbook('360-feedback-all-employee-results', [
        { name: 'Summary', rows: employees.map((employee) => {
          const report = reports.get(employee.id)
          return {
            Employee: employee.name, Email: employee.email,
            Assigned: report?.completion.total ?? 0, Submitted: report?.completion.completed ?? 0,
            'Overall score': report?.meetsThreshold ? report.overall : null,
            Status: !report ? 'No assignments' : report.meetsThreshold ? 'Available' : 'Hidden for anonymity',
          }
        }) },
        { name: 'Competencies', rows: visible.flatMap((report) => report.stats.map((score) => ({
          Employee: report.leader.name, Email: report.leader.email,
          Competency: score.title, 'Average score': score.average, Responses: score.count,
        }))) },
        { name: 'Comments', rows: visible.flatMap((report) => report.comments.flatMap(({ question, items }) =>
          items.map((comment) => ({
            Employee: report.leader.name, Email: report.leader.email, Question: question.title, Comment: comment,
          })))) },
      ])
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Individual results"
        description="Average scores and written feedback each person received from their evaluators."
        actions={<Button variant="outline" disabled={!periodId || !db.employees.length || exporting} onClick={() => void downloadResults()}>
          {exporting ? <Loader2 className="animate-spin" /> : <Download />} Download all results
        </Button>}
      />
      {leaders.length === 0 ? (
        <EmptyState title="No results yet" description="Results appear once assessments are assigned and submitted." />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Card className="overflow-hidden lg:sticky lg:top-20">
            <nav aria-label="People" className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible">
              {leaders.map((l) => {
                const visible = l.responses >= Math.max(3, db.settings.minResponseThreshold)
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
                    {dataSource === 'mock' && (
                      <span className="tabular text-sm font-semibold text-slate-900">{visible ? formatScore(l.overall) : <EyeOff className="h-4 w-4 text-slate-500" aria-label="Hidden" />}</span>
                    )}
                  </NavLink>
                )
              })}
            </nav>
          </Card>
          {active?.error ? (
            <ErrorState title="Couldn’t load the report" description={active.error} onRetry={() => setAttempt((value) => value + 1)} />
          ) : active?.report ? (
            <IndividualReport key={selectedId} report={active.report} />
          ) : active ? <EmptyState title="No report available" /> : <PageSkeleton />}
        </div>
      )}
    </div>
  )
}
