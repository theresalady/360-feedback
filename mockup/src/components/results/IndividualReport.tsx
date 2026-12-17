import { useState } from 'react'
import { Download, EyeOff, FileSpreadsheet, Lock, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { CompetencyBars } from '@/components/charts/CompetencyBars'
import { CompetencyRadar } from '@/components/charts/CompetencyRadar'
import { RatingDistribution } from '@/components/charts/RatingDistribution'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { EmptyState } from '@/components/shared/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatPercent, formatScore, isSubmitted, type IndividualReport as Report } from '@/domain/analytics'
import { SERIES } from '@/lib/chartTheme'
import { exportCsv, exportWorkbook, type SheetRow } from '@/lib/excel'
import { cn, formatDateTime } from '@/lib/utils'
import { errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'

const round = (n: number | null) => (n === null ? null : Number(n.toFixed(2)))
const signed = (n: number | null) => (n === null ? '—' : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`)

function competencyRows(report: Report): SheetRow[] {
  return report.stats.map((s, i) => ({
    Competency: s.title,
    'Average score': round(s.average),
    Responses: s.count,
    'Organisation average': round(report.orgStats[i]?.average ?? null),
    'Rated 1': s.distribution[0],
    'Rated 2': s.distribution[1],
    'Rated 3': s.distribution[2],
    'Rated 4': s.distribution[3],
    'Rated 5': s.distribution[4],
  }))
}

function Comments({ title, items, featured = false }: { title: string; items: string[]; featured?: boolean }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-baseline justify-between gap-3 text-[15px] font-semibold text-slate-900">
        {title}
        <span className="tabular text-xs font-normal text-slate-600">{items.length}</span>
      </h3>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">No comments.</p>
      ) : (
        <ul className={cn('grid gap-3', featured && 'md:grid-cols-2')}>
          {items.map((text, i) => (
            <li key={i} className={cn('rounded-lg border bg-card p-4 text-[14px] leading-relaxed text-slate-800 shadow-card', featured && 'border-emerald-200 bg-emerald-50/40')}>
              {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** One person's results: average scores from their evaluators and the written feedback. */
export function IndividualReport({ report }: { report: Report }) {
  const db = useDb()
  const [showRaw, setShowRaw] = useState(false)
  const isAdmin = db.settings.adminRole === 'hr_admin'
  const { leader, period, stats, orgStats } = report
  const department = db.departments.find((d) => d.id === leader.departmentId)?.name
  const vsOrg = report.overall !== null && report.orgOverall !== null ? report.overall - report.orgOverall : null
  const fileBase = `360-feedback-${leader.name.replace(/\s+/g, '-').toLowerCase()}`
  const raw = db.assignments.filter((a) => a.periodId === period.id && a.evaluateeId === leader.id && isSubmitted(a))
  const [strengths, ...otherComments] = report.comments

  const doExport = async (kind: 'xlsx' | 'csv') => {
    try {
      if (kind === 'csv') await exportCsv(fileBase, competencyRows(report))
      else
        await exportWorkbook(fileBase, [
          {
            name: 'Summary',
            rows: [
              { Field: 'Employee', Value: leader.name },
              { Field: 'Position', Value: leader.position },
              { Field: 'Department', Value: department ?? '' },
              { Field: 'Overall score', Value: round(report.overall) },
              { Field: 'Organisation average', Value: round(report.orgOverall) },
              { Field: 'Assessments received', Value: report.completion.completed },
              { Field: 'Assessments assigned', Value: report.completion.total },
            ],
          },
          { name: 'Competencies', rows: competencyRows(report) },
          { name: 'Comments', rows: report.comments.flatMap((c) => c.items.map((text) => ({ Question: c.question.title, Comment: text }))) },
        ])
      toast.success(`Exported as ${kind.toUpperCase()}`)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <EmployeeAvatar name={leader.name} size="lg" />
          <div>
            <h2 className="text-xl font-semibold leading-tight tracking-tight text-slate-900">{leader.name}</h2>
            <p className="text-sm text-slate-600">
              {leader.position} · {department}
            </p>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" disabled={!report.meetsThreshold}>
              <Download /> Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void doExport('xlsx')}>
              <FileSpreadsheet /> Excel workbook (.xlsx)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void doExport('csv')}>
              <Download /> Competency scores (.csv)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Card>
        <dl className="grid grid-cols-2 divide-slate-200 lg:grid-cols-4 lg:divide-x">
          {[
            { label: 'Average score', value: report.meetsThreshold ? formatScore(report.overall) : 'N/A', hint: 'scale 1–5' },
            { label: 'vs organisation', value: report.meetsThreshold ? signed(vsOrg) : 'N/A', hint: `organisation ${formatScore(report.orgOverall)}` },
            { label: 'Responses', value: String(report.completion.completed), hint: `of ${report.completion.total} assigned` },
            { label: 'Completion', value: formatPercent(report.completion.rate), hint: `${report.completion.total - report.completion.completed} outstanding` },
          ].map((m) => (
            <div key={m.label} className="p-5">
              <dt className="text-xs font-medium text-slate-600">{m.label}</dt>
              <dd className="tabular mt-1 text-[28px] font-semibold leading-none tracking-tight text-slate-900">{m.value}</dd>
              <dd className="mt-1.5 text-xs text-slate-600">{m.hint}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {!report.meetsThreshold ? (
        <EmptyState icon={EyeOff} title="Results hidden" description={`${report.completion.completed} of the ${report.threshold} responses needed to keep respondents anonymous.`} />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Average score per competency</CardTitle>
              <CardDescription>
                From {report.completion.completed} evaluators, compared with the organisation average.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid items-center gap-6 2xl:grid-cols-2">
              <CompetencyBars stats={stats} name={leader.name} comparisons={[{ name: 'Organisation average', color: SERIES.comparison, stats: orgStats }]} />
              <div className="hidden 2xl:block">
                <CompetencyRadar
                  height={320}
                  series={[
                    { name: leader.name, color: SERIES.primary, stats },
                    { name: 'Organisation average', color: SERIES.comparison, stats: orgStats, filled: false },
                  ]}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold tracking-tight text-slate-900">Written feedback</h3>
            <Badge variant="neutral">
              <EyeOff className="h-3.5 w-3.5" /> Anonymous
            </Badge>
          </div>
          {strengths && <Comments title={strengths.question.title} items={strengths.items} featured />}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {otherComments.map((c) => (
              <Comments key={c.question.id} title={c.question.title} items={c.items} />
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Rating distribution</CardTitle>
            </CardHeader>
            <CardContent>
              <RatingDistribution stats={stats} scale={report.version.scale} />
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Score table</CardTitle>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Competency</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">Responses</TableHead>
                  <TableHead className="text-right">Organisation</TableHead>
                  <TableHead className="text-right">Difference</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.map((s, i) => {
                  const org = orgStats[i]?.average ?? null
                  return (
                    <TableRow key={s.questionId}>
                      <TableCell className="font-medium text-slate-900">{s.title}</TableCell>
                      <TableCell className="tabular text-right font-semibold text-slate-900">{formatScore(s.average)}</TableCell>
                      <TableCell className="tabular text-right text-slate-700">{s.count}</TableCell>
                      <TableCell className="tabular text-right text-slate-700">{formatScore(org)}</TableCell>
                      <TableCell className="tabular text-right text-slate-900">{signed(s.average === null || org === null ? null : s.average - org)}</TableCell>
                    </TableRow>
                  )
                })}
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableCell className="font-semibold text-slate-900">Overall</TableCell>
                  <TableCell className="tabular text-right font-semibold text-slate-900">{formatScore(report.overall)}</TableCell>
                  <TableCell className="tabular text-right text-slate-700">{report.completion.completed}</TableCell>
                  <TableCell className="tabular text-right text-slate-700">{formatScore(report.orgOverall)}</TableCell>
                  <TableCell className="tabular text-right font-semibold text-slate-900">{signed(vsOrg)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-700" aria-hidden="true" /> Raw responses (HR Admin only)
              </CardTitle>
              {isAdmin ? (
                <Button variant="outline" size="sm" onClick={() => setShowRaw((s) => !s)} aria-expanded={showRaw}>
                  {showRaw ? 'Hide' : 'Show'}
                </Button>
              ) : (
                <Badge variant="neutral">
                  <Lock className="h-3.5 w-3.5" /> No access
                </Badge>
              )}
            </CardHeader>
            {isAdmin && showRaw && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Respondent</TableHead>
                    <TableHead>Submitted</TableHead>
                    {stats.map((s) => (
                      <TableHead key={s.questionId} className="text-center">
                        {s.shortTitle}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {raw.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="whitespace-nowrap font-medium text-slate-900">{db.employees.find((e) => e.id === a.evaluatorId)?.name ?? '—'}</TableCell>
                      <TableCell className="whitespace-nowrap text-slate-700">{formatDateTime(a.submittedAt)}</TableCell>
                      {stats.map((s) => (
                        <TableCell key={s.questionId} className="tabular text-center text-slate-900">
                          {typeof a.answers[s.questionId] === 'number' ? (a.answers[s.questionId] as number) : '—'}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
