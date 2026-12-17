import { useMemo, useRef, useState } from 'react'
import { Download, Loader2, Plus, Search, Upload, Wand2, Waypoints, X } from 'lucide-react'
import { toast } from 'sonner'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { PeriodSelect } from '@/components/shared/Filters'
import { Pagination } from '@/components/shared/Pagination'
import { EmptyState, FormField, PageHeader } from '@/components/shared/States'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { usePeriodParam } from '@/hooks/usePeriodParam'
import { exportWorkbook, readSpreadsheet } from '@/lib/excel'
import { cn } from '@/lib/utils'
import type { AssignResult } from '@/services'
import { actions, errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'

const PAGE_SIZE = 8

const describe = (r: AssignResult) =>
  [`${r.created} created`, r.duplicates ? `${r.duplicates} duplicate${r.duplicates === 1 ? '' : 's'} skipped` : null, r.invalid ? `${r.invalid} invalid` : null].filter(Boolean).join(' · ')

export function AssignmentsPage() {
  const db = useDb()
  const { period, periodId, setPeriodId } = usePeriodParam()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [manualOpen, setManualOpen] = useState(false)
  const [evaluatorId, setEvaluatorId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const byId = useMemo(() => new Map(db.employees.map((e) => [e.id, e])), [db.employees])
  const deptName = (id?: string) => db.departments.find((d) => d.id === id)?.name ?? '—'
  const inPeriod = useMemo(() => db.assignments.filter((a) => a.periodId === periodId), [db.assignments, periodId])
  const leaders = db.employees.filter((e) => e.isLeader && e.status === 'active')
  const candidates = db.employees.filter((e) => e.status === 'active').sort((a, b) => a.name.localeCompare(b.name))
  const locked = period?.status === 'closed'

  const groups = useMemo(() => {
    const map = new Map<string, typeof inPeriod>()
    for (const a of inPeriod) map.set(a.evaluatorId, [...(map.get(a.evaluatorId) ?? []), a])
    const q = query.trim().toLowerCase()
    return [...map.entries()]
      .map(([id, list]) => ({ evaluator: byId.get(id), list }))
      .filter((g) => g.evaluator && (!q || g.evaluator.name.toLowerCase().includes(q) || g.list.some((a) => byId.get(a.evaluateeId)?.name.toLowerCase().includes(q))))
      .sort((a, b) => a.evaluator!.name.localeCompare(b.evaluator!.name))
  }, [inPeriod, byId, query])
  const pageGroups = groups.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const alreadyAssigned = new Set(inPeriod.filter((a) => a.evaluatorId === evaluatorId).map((a) => a.evaluateeId))

  const run = async (key: string, pairs: Array<{ evaluatorId: string; evaluateeId: string }>, onDone?: () => void) => {
    if (!period) return
    setBusy(key)
    try {
      const result = await actions.createAssignments(period.id, pairs)
      if (result.created) toast.success('Assignments saved', { description: describe(result) })
      else toast.info('No new assignments were created', { description: describe(result) })
      onDone?.()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const autoAssign = () =>
    run(
      'auto',
      db.employees
        .filter((e) => !e.isLeader && e.status === 'active')
        .flatMap((e) => leaders.filter((l) => l.departmentId === e.departmentId).map((l) => ({ evaluatorId: e.id, evaluateeId: l.id }))),
    )

  const onBulkFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const rows = await readSpreadsheet(file)
      const byEmail = new Map(db.employees.map((e) => [e.email.toLowerCase(), e.id]))
      const cell = (row: Record<string, unknown>, key: string) => {
        const entry = Object.entries(row).find(([k]) => k.toLowerCase().replace(/[\s_-]+/g, '') === key)
        return String(entry?.[1] ?? '').trim().toLowerCase()
      }
      const pairs = rows.map((r) => ({ evaluatorId: byEmail.get(cell(r, 'evaluatoremail')) ?? '', evaluateeId: byEmail.get(cell(r, 'evaluateeemail')) ?? '' }))
      await run('bulk', pairs)
    } catch (e) {
      toast.error(`We couldn’t read that file. ${errorMessage(e)}`)
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const template = () =>
    exportWorkbook('360-feedback-assignment-import-template', [
      { name: 'Assignments', rows: [{ 'Evaluator Email': candidates.find((c) => !c.isLeader)?.email ?? '', 'Evaluatee Email': leaders[0]?.email ?? '' }] },
    ])

  const remove = async (id: string) => {
    setBusy(id)
    try {
      await actions.removeAssignment(id)
      toast.success('Assignment removed')
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  if (!period) return <EmptyState title="No assessment period yet" description="Create a period before assigning evaluators." />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessment assignments"
        description="Decide who evaluates whom. The same evaluator–leader pair can exist only once per period."
        actions={
          <>
            <PeriodSelect value={periodId} onChange={setPeriodId} />
            <Button
              disabled={locked}
              onClick={() => {
                setEvaluatorId('')
                setSelected([])
                setManualOpen(true)
              }}
            >
              <Plus /> Assign manually
            </Button>
          </>
        }
      />

      {locked && <p className="rounded-lg border bg-slate-100 px-4 py-3 text-sm text-slate-800">This period is closed. Assignments can be viewed but not changed.</p>}

      <Card>
        <CardHeader>
          <CardTitle>Bulk assignment</CardTitle>
          <CardDescription>Create many assignments at once. Existing pairs are detected and skipped.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="sr-only" aria-label="Choose assignment spreadsheet" onChange={(e) => void onBulkFile(e.target.files?.[0])} />
          <Button variant="outline" disabled={locked || busy !== null} onClick={() => fileRef.current?.click()}>
            {busy === 'bulk' ? <Loader2 className="animate-spin" /> : <Upload />} Upload Excel / CSV
          </Button>
          <Button variant="outline" disabled={locked || busy !== null} onClick={autoAssign}>
            {busy === 'auto' ? <Loader2 className="animate-spin" /> : <Wand2 />} Assign each team to its department leaders
          </Button>
          <Button variant="ghost" onClick={() => void template()}>
            <Download /> Template
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {inPeriod.length} assignments · {groups.length} evaluators
        </p>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
          <Input
            placeholder="Search evaluator or leader"
            aria-label="Search assignments"
            className="pl-9"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
          />
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState icon={Waypoints} title={inPeriod.length ? 'No assignments match' : 'No assignments in this period'} description={inPeriod.length ? 'Try a different search.' : 'Assign evaluators manually, upload a spreadsheet, or assign each team to its department leaders.'} />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {pageGroups.map(({ evaluator, list }) => (
              <li key={evaluator!.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
                <div className="flex w-full items-center gap-3 sm:w-64">
                  <EmployeeAvatar name={evaluator!.name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{evaluator!.name}</p>
                    <p className="truncate text-xs text-slate-600">
                      {evaluator!.position} · {deptName(evaluator!.departmentId)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-600">evaluates</span>
                  {list.map((a) => (
                    <span key={a.id} className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border pl-3 text-[13px] font-medium', a.status === 'completed' ? 'border-emerald-200 bg-emerald-50 pr-3 text-emerald-900' : 'border-slate-300 bg-white pr-1 text-slate-800')}>
                      {byId.get(a.evaluateeId)?.name ?? '—'}
                      {a.status !== 'completed' && !locked && (
                        <button type="button" aria-label={`Remove ${byId.get(a.evaluateeId)?.name} from ${evaluator!.name}`} disabled={busy !== null} onClick={() => void remove(a.id)} className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200">
                          {busy === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={groups.length} onPageChange={setPage} />
        </Card>
      )}

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign manually</DialogTitle>
            <DialogDescription>Choose one evaluator and the people they should evaluate in {period.name}.</DialogDescription>
          </DialogHeader>
          <FormField label="Evaluator" htmlFor="asg-evaluator">
            <Select
              value={evaluatorId}
              onValueChange={(v) => {
                setEvaluatorId(v)
                setSelected([])
              }}
            >
              <SelectTrigger id="asg-evaluator">
                <SelectValue placeholder="Select an employee" />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} · {deptName(c.departmentId)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <fieldset className="space-y-2" disabled={!evaluatorId}>
            <legend className="text-[13px] font-medium text-slate-800">Evaluatees</legend>
            <ul className={cn('max-h-64 space-y-1 overflow-y-auto rounded-lg border p-2', !evaluatorId && 'opacity-60')}>
              {leaders
                .filter((l) => l.id !== evaluatorId)
                .map((l) => {
                  const exists = alreadyAssigned.has(l.id)
                  return (
                    <li key={l.id}>
                      <label className={cn('flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 text-sm', exists ? 'text-slate-500' : 'cursor-pointer hover:bg-slate-50')}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-400 accent-teal-700"
                          disabled={exists}
                          checked={exists || selected.includes(l.id)}
                          onChange={(e) => setSelected((s) => (e.target.checked ? [...s, l.id] : s.filter((x) => x !== l.id)))}
                        />
                        <span className="flex-1">
                          <span className="block font-medium text-slate-900">{l.name}</span>
                          <span className="block text-xs text-slate-600">
                            {l.position} · {deptName(l.departmentId)}
                          </span>
                        </span>
                        {exists && <span className="text-xs">Already assigned</span>}
                      </label>
                    </li>
                  )
                })}
            </ul>
          </fieldset>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!evaluatorId || selected.length === 0 || busy !== null} onClick={() => void run('manual', selected.map((evaluateeId) => ({ evaluatorId, evaluateeId })), () => setManualOpen(false))}>
              {busy === 'manual' && <Loader2 className="animate-spin" />}
              Create {selected.length || ''} assignment{selected.length === 1 ? '' : 's'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
