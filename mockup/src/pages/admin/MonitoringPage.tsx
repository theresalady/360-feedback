import { useEffect, useMemo, useState } from 'react'
import { Download, RotateCcw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DepartmentSelect, PeriodSelect } from '@/components/shared/Filters'
import { Pagination } from '@/components/shared/Pagination'
import { EmptyState, PageHeader } from '@/components/shared/States'
import { ASSIGNMENT_STATUS_LABEL, AssignmentStatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { completionStats, formatPercent } from '@/domain/analytics'
import { usePeriodParam } from '@/hooks/usePeriodParam'
import { exportWorkbook } from '@/lib/excel'
import { formatDateTime } from '@/lib/utils'
import { actions, errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'
import type { Assignment } from '@/types'

const PAGE_SIZE = 12

export function MonitoringPage() {
  const db = useDb()
  const { period, periodId, setPeriodId } = usePeriodParam()
  const [departmentId, setDepartmentId] = useState('all')
  const [leaderId, setLeaderId] = useState('all')
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [reopenTarget, setReopenTarget] = useState<Assignment | null>(null)
  const [busy, setBusy] = useState(false)
  const isAdmin = db.settings.adminRole === 'hr_admin'

  const byId = useMemo(() => new Map(db.employees.map((e) => [e.id, e])), [db.employees])
  const deptName = (id?: string) => db.departments.find((d) => d.id === id)?.name ?? '—'
  const inPeriod = useMemo(() => db.assignments.filter((a) => a.periodId === periodId), [db.assignments, periodId])
  const leaders = useMemo(() => [...new Set(inPeriod.map((a) => a.evaluateeId))].map((id) => byId.get(id)).filter((e) => e !== undefined).sort((a, b) => a.name.localeCompare(b.name)), [inPeriod, byId])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return inPeriod.filter((a) => {
      const evaluator = byId.get(a.evaluatorId)
      return (
        (departmentId === 'all' || evaluator?.departmentId === departmentId) &&
        (leaderId === 'all' || a.evaluateeId === leaderId) &&
        (status === 'all' || a.status === status) &&
        (!q || evaluator?.name.toLowerCase().includes(q) || evaluator?.email.toLowerCase().includes(q))
      )
    })
  }, [inPeriod, byId, departmentId, leaderId, status, query])

  useEffect(() => setPage(1), [departmentId, leaderId, status, query, periodId])
  const stats = completionStats(rows)
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const reopen = async () => {
    if (!reopenTarget) return
    setBusy(true)
    try {
      await actions.reopenAssessment(reopenTarget.id)
      toast.success('Assessment reopened', { description: 'It is back to In Progress and no longer counts towards results.' })
      setReopenTarget(null)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const doExport = async () => {
    try {
      await exportWorkbook(`360-feedback-monitoring-${period?.name.replace(/\s+/g, '-').toLowerCase() ?? 'period'}`, [
        {
          name: 'Assignments',
          rows: rows.map((a) => ({
            Evaluator: byId.get(a.evaluatorId)?.name ?? '', 'Evaluator email': byId.get(a.evaluatorId)?.email ?? '', 'Evaluator department': deptName(byId.get(a.evaluatorId)?.departmentId),
            Leader: byId.get(a.evaluateeId)?.name ?? '', Status: ASSIGNMENT_STATUS_LABEL[a.status], 'Started at': a.startedAt ?? '', 'Submitted at': a.submittedAt ?? '',
          })),
        },
      ])
      toast.success('Monitoring list exported')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessment monitoring"
        description="Track every assignment, see when it was completed and reopen a submitted assessment when a correction is needed."
        actions={
          <>
            <PeriodSelect value={periodId} onChange={setPeriodId} />
            <Button variant="outline" onClick={doExport}>
              <Download /> Export
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
          <Input placeholder="Search evaluator name or email" aria-label="Search evaluator" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Select value={leaderId} onValueChange={setLeaderId}>
          <SelectTrigger className="w-[200px]" aria-label="Leader">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All leaders</SelectItem>
            {leaders.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DepartmentSelect value={departmentId} onChange={setDepartmentId} allLabel="All evaluator departments" className="w-[230px]" />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[160px]" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="not_started">Not Started</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <p className="text-sm text-slate-600" aria-live="polite">
        {rows.length} assignment{rows.length === 1 ? '' : 's'} · {stats.completed} completed ({formatPercent(stats.rate)}) · {stats.inProgress} in progress · {stats.notStarted} not started
      </p>

      {rows.length === 0 ? (
        <EmptyState title="No assignments match these filters" description="Adjust the filters, or create assignments for this period." />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Evaluator</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Evaluating</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Completed</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((a) => {
                const evaluator = byId.get(a.evaluatorId)
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <span className="block font-medium text-slate-900">{evaluator?.name ?? '—'}</span>
                      <span className="block text-xs text-slate-600">{evaluator?.email}</span>
                    </TableCell>
                    <TableCell className="text-slate-700">{deptName(evaluator?.departmentId)}</TableCell>
                    <TableCell className="text-slate-900">{byId.get(a.evaluateeId)?.name ?? '—'}</TableCell>
                    <TableCell>
                      <AssignmentStatusBadge status={a.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-slate-700">{formatDateTime(a.startedAt)}</TableCell>
                    <TableCell className="whitespace-nowrap text-slate-700">{formatDateTime(a.submittedAt)}</TableCell>
                    <TableCell className="text-right">
                      {a.status === 'completed' ? (
                        isAdmin ? (
                          <Button variant="outline" size="sm" onClick={() => setReopenTarget(a)}>
                            <RotateCcw /> Reopen
                          </Button>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span tabIndex={0} className="inline-block rounded-md">
                                <Button variant="outline" size="sm" disabled>
                                  <RotateCcw /> Reopen
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>Only HR Admins can reopen submitted assessments.</TooltipContent>
                          </Tooltip>
                        )
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />
        </Card>
      )}

      <ConfirmDialog
        open={reopenTarget !== null}
        onOpenChange={(o) => !o && setReopenTarget(null)}
        title="Reopen this assessment?"
        description={
          reopenTarget ? (
            <>
              <span className="font-medium text-slate-900">{byId.get(reopenTarget.evaluatorId)?.name}</span>’s assessment of <span className="font-medium text-slate-900">{byId.get(reopenTarget.evaluateeId)?.name}</span> will return to In Progress. Its ratings are removed from results until it is submitted again.
            </>
          ) : null
        }
        confirmLabel="Reopen assessment"
        onConfirm={reopen}
        busy={busy}
      />
    </div>
  )
}
