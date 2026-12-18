import { useMemo, useRef, useState } from 'react'
import { ChevronRight, Download, Loader2, Plus, Search, Trash2, Upload, Wand2, Waypoints } from 'lucide-react'
import { toast } from 'sonner'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Pagination } from '@/components/shared/Pagination'
import { EmptyState, FormField, PageHeader } from '@/components/shared/States'
import { AssignmentStatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getAssessmentCycle } from '@/domain/analytics'
import { exportWorkbook, readSpreadsheet } from '@/lib/excel'
import { cn } from '@/lib/utils'
import type { AssignResult } from '@/services'
import { MAPPING_SHEET_NAME, UNASSIGNED_DEPARTMENT, readAssignmentImport, type MappingPreview } from '@/services/assignmentImport'
import { actions, errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'
import type { Assignment } from '@/types'

const PAGE_SIZE = 8
const evaluatorColumns = 'grid grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-3 px-4 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_1rem] sm:gap-4 sm:px-5'

type SaveResult = AssignResult & { employeesCreated?: number; relationshipsUpdated?: number }
type AssignmentPanel = 'details' | 'add' | 'manual' | 'remove'

const describe = (r: SaveResult) =>
  [
    `${r.created} assignments created`,
    r.relationshipsUpdated ? `${r.relationshipsUpdated} existing assignments updated` : null,
    r.employeesCreated ? `${r.employeesCreated} employees added` : null,
    r.duplicates ? `${r.duplicates} duplicate${r.duplicates === 1 ? '' : 's'} skipped` : null,
    r.invalid ? `${r.invalid} invalid` : null,
  ].filter(Boolean).join(' · ')

export function AssignmentsPage() {
  const db = useDb()
  const cycle = getAssessmentCycle(db.periods)
  const periodId = cycle?.id
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [panel, setPanel] = useState<AssignmentPanel | null>(null)
  const [evaluatorId, setEvaluatorId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [removal, setRemoval] = useState<Assignment | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [mapping, setMapping] = useState<MappingPreview | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)

  const byId = useMemo(() => new Map(db.employees.map((e) => [e.id, e])), [db.employees])
  const deptName = (id?: string) => db.departments.find((d) => d.id === id)?.name ?? '—'
  const inPeriod = useMemo(() => db.assignments.filter((a) => a.periodId === periodId), [db.assignments, periodId])
  const candidates = db.employees.filter((e) => e.status === 'active').sort((a, b) => a.name.localeCompare(b.name))
  const evaluatorCandidates = candidates.filter((employee) => employee.email)
  const leaders = candidates.filter((employee) => employee.isLeader)
  const locked = Boolean(cycle && cycle.status !== 'active')

  const allGroups = useMemo(() => {
    const map = new Map<string, typeof inPeriod>()
    for (const assignment of inPeriod) {
      const list = map.get(assignment.evaluatorId) ?? []
      list.push(assignment)
      map.set(assignment.evaluatorId, list)
    }
    return [...map.entries()].flatMap(([id, assignments]) => {
      const evaluator = byId.get(id)
      if (!evaluator) return []
      const completed = assignments.filter(({ status }) => status === 'completed').length
      return [{ evaluator, assignments, completed }]
    }).sort((a, b) => a.evaluator.name.localeCompare(b.evaluator.name))
  }, [inPeriod, byId])
  const search = query.trim().toLowerCase()
  const groups = allGroups.filter(({ evaluator, assignments }) =>
    evaluator.name.toLowerCase().includes(search) || evaluator.email.toLowerCase().includes(search)
    || assignments.some(({ evaluateeId }) => byId.get(evaluateeId)?.name.toLowerCase().includes(search)))
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(groups.length / PAGE_SIZE)))
  const pageGroups = groups.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE)
  const currentEvaluator = byId.get(evaluatorId)
  const currentAssignments = allGroups.find(({ evaluator }) => evaluator.id === evaluatorId)?.assignments ?? []
  const sortedAssignments = [...currentAssignments].sort((a, b) =>
    (byId.get(a.evaluateeId)?.name ?? '').localeCompare(byId.get(b.evaluateeId)?.name ?? ''))
  const alreadyAssigned = new Set(currentAssignments.map((assignment) => assignment.evaluateeId))
  const availableLeaders = leaders.filter((leader) => leader.id !== evaluatorId && !alreadyAssigned.has(leader.id))
  const mappingUpdates = mapping?.assignments.filter(({ updatesExisting }) => updatesExisting).length ?? 0

  const openPanel = (next: 'manual' | 'details', opener: HTMLButtonElement, id = '') => {
    openerRef.current = opener
    setEvaluatorId(id)
    setSelected([])
    setRemoval(null)
    setPanel(next)
  }

  const run = async (key: string, save: () => Promise<SaveResult>, onDone?: () => void) => {
    if (locked) return
    setBusy(key)
    try {
      const result = await save()
      if (result.created || result.employeesCreated || result.relationshipsUpdated) toast.success(key === 'mapping' ? 'Mapping saved' : 'Assignments saved', { description: describe(result) })
      else toast.info('No new assignments were created', { description: describe(result) })
      onDone?.()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const autoAssign = () => {
    const unassignedId = db.departments.find(({ name }) => name === UNASSIGNED_DEPARTMENT)?.id
    const pairs = evaluatorCandidates
      .filter((employee) => !employee.isLeader && employee.departmentId !== unassignedId)
      .flatMap((employee) => leaders.filter((leader) => leader.departmentId === employee.departmentId)
        .map((leader) => ({ evaluatorId: employee.id, evaluateeId: leader.id })))
    return run('auto', () => actions.createAssignments(pairs))
  }

  const onBulkFile = async (file: File | undefined) => {
    if (!file) return
    setBusy('bulk')
    try {
      const rows = await readSpreadsheet(file, MAPPING_SHEET_NAME)
      if (!rows.length) throw new Error('The file has no data rows.')
      const parsed = readAssignmentImport(rows, db.employees, inPeriod)
      if (parsed.kind === 'pairs') await run('bulk', () => actions.createAssignments(parsed.pairs))
      else setMapping(parsed.preview)
    } catch (e) {
      toast.error(`We couldn’t read that file. ${errorMessage(e)}`)
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const template = () => {
    const relationshipColumns = {
      Superior: '',
      ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`Direct Reports ${i + 1}`, ''])),
      ...Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`Peers ${i + 1}`, ''])),
    }
    const evaluators = evaluatorCandidates.filter((employee) => employee.isLeader)
    const rows = evaluators.map(({ name, email }, i) => ({ No: i + 1, Nama: name, Email: email, ...relationshipColumns }))
    return exportWorkbook('360-feedback-mapping-template', [{
      name: MAPPING_SHEET_NAME,
      rows: rows.length ? rows : [{ No: 1, Nama: '', Email: '', ...relationshipColumns }],
    }])
  }

  const remove = async () => {
    if (locked || busy || !removal) return
    setBusy('remove')
    try {
      await actions.removeAssignment(removal.id)
      toast.success('Assignment removed')
      setRemoval(null)
      setPanel('details')
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessment assignments"
        actions={
          <Button
            disabled={locked || busy !== null}
            aria-haspopup="dialog"
            onClick={(event) => openPanel('manual', event.currentTarget)}
          >
            <Plus /> Assign manually
          </Button>
        }
      />

      {locked && <p className="rounded-lg border bg-slate-100 px-4 py-3 text-sm text-slate-800">Assignments are read-only while assessments are closed.</p>}

      <Card className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
        <CardHeader className="space-y-1 p-0">
          <CardTitle className="text-base">Import mapping</CardTitle>
          <CardDescription>
            List who each employee needs to assess in the Superior, Direct Reports, and Peers columns.
          </CardDescription>
          {candidates.length === 0 && (
            <p className="text-sm text-slate-600">
              Add employee names and email addresses in the workbook’s Nama and Email columns.
            </p>
          )}
        </CardHeader>
        <CardContent className="flex shrink-0 flex-wrap items-center gap-2 p-0">
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="sr-only" aria-label="Choose assignment spreadsheet" onChange={(e) => void onBulkFile(e.target.files?.[0])} />
          <Button variant="outline" disabled={locked || busy !== null} onClick={() => fileRef.current?.click()}>
            {busy === 'bulk' ? <Loader2 className="animate-spin" /> : <Upload />} Upload Excel / CSV
          </Button>
          <Button variant="ghost" onClick={() => void template()}>
            <Download /> Download template
          </Button>
          <Button variant="ghost" title="Assign each team to its department leaders" disabled={locked || busy !== null} onClick={autoAssign}>
            {busy === 'auto' ? <Loader2 className="animate-spin" /> : <Wand2 />} Assign by department
          </Button>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Evaluators</h2>
            <p className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
              {search ? `${groups.length} of ${allGroups.length} evaluators` : `${allGroups.length} evaluators · ${inPeriod.length} assignments`}
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
            <Input
              ref={searchRef}
              placeholder="Search evaluator or evaluatee"
              aria-label="Search assignments"
              className="pl-9"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
            />
          </div>
        </div>
        {groups.length === 0 ? (
          <div className="border-t p-4 sm:p-5">
            <EmptyState icon={Waypoints} title={search ? 'No evaluators match' : 'No assignments yet'} description={search ? 'Try a different name or email.' : 'Upload a mapping or assign an evaluator manually.'} />
          </div>
        ) : (
          <>
            <div aria-hidden="true" className={cn(evaluatorColumns, 'border-y bg-slate-50 py-2.5 text-xs font-medium text-slate-600')}>
              <span>Evaluator</span>
              <span>Assigned</span>
              <span className="hidden sm:block">Completed</span>
            </div>
            <ul className="divide-y" aria-label="Evaluators">
              {pageGroups.map(({ evaluator, assignments, completed }) => (
                <li key={evaluator.id}>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    disabled={busy !== null}
                    onClick={(event) => openPanel('details', event.currentTarget, evaluator.id)}
                    className={cn(evaluatorColumns, 'group w-full py-3 text-left transition-colors hover:bg-teal-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700')}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <EmployeeAvatar name={evaluator.name} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-900">{evaluator.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{evaluator.email}</span>
                      </span>
                    </span>
                    <span className="tabular text-sm font-medium text-slate-900">
                      {assignments.length}<span className="sr-only"> assigned</span>
                    </span>
                    <span className="hidden items-center gap-2.5 sm:flex">
                      <span className="tabular text-sm text-slate-700">{completed} / {assignments.length}<span className="sr-only"> completed</span></span>
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                        <span className="block h-full rounded-full bg-teal-600" style={{ width: `${(completed / assignments.length) * 100}%` }} />
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4 text-slate-500 group-hover:text-teal-700" />
                  </button>
                </li>
              ))}
            </ul>
            {groups.length > PAGE_SIZE && <Pagination page={visiblePage} pageSize={PAGE_SIZE} total={groups.length} onPageChange={setPage} />}
          </>
        )}
      </Card>

      {mapping && (
        <Dialog open onOpenChange={(open) => {
          if (!open && busy !== 'mapping') setMapping(null)
        }}>
          <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Review 360 Feedback mapping</DialogTitle>
              <DialogDescription>The employee on each row assesses the people listed in the Superior, Direct Reports, and Peers columns. This import adds new assignments and updates existing relationships. Saved answers and assignments outside this workbook are kept.</DialogDescription>
            </DialogHeader>
            <p className="text-sm font-medium text-slate-900">
              {mapping.assignments.length - mappingUpdates} to add · {mappingUpdates} to update · {mapping.unchanged} unchanged · {mapping.skipped.length} skipped
            </p>
            {mapping.newEmployees.length > 0 && (
              <details className="rounded-md border p-3 text-sm text-slate-700">
                <summary className="cursor-pointer font-medium">{mapping.newEmployees.length} new employees will be added to Unassigned</summary>
                <ul className="mt-2 max-h-32 space-y-1 overflow-auto">
                  {mapping.newEmployees.map(({ name, email }) => <li key={email}>{name} · {email}</li>)}
                </ul>
              </details>
            )}
            {mapping.newEvaluatees.length > 0 && (
              <details className="rounded-md border p-3 text-sm text-slate-700">
                <summary className="cursor-pointer font-medium">{mapping.newEvaluatees.length} new people to assess, added by name</summary>
                <ul className="mt-2 max-h-32 space-y-1 overflow-auto">
                  {mapping.newEvaluatees.map((name) => <li key={name}>{name}</li>)}
                </ul>
              </details>
            )}
            {mapping.assignments.length > 0 && (
              <div className="max-h-64 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Row</TableHead><TableHead>Evaluator</TableHead><TableHead>Evaluates</TableHead><TableHead>Column</TableHead><TableHead>Action</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {mapping.assignments.map(({ row, column, evaluatorName, evaluateeName, updatesExisting }) => (
                      <TableRow key={`${row}:${column}`}>
                        <TableCell>{row}</TableCell><TableCell>{evaluatorName}</TableCell><TableCell>{evaluateeName}</TableCell><TableCell>{column}</TableCell>
                        <TableCell>{updatesExisting ? 'Update relationship' : 'Create assignment'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {mapping.skipped.length > 0 && (
              <ul className="max-h-40 space-y-1 overflow-auto rounded-md border p-3 text-sm text-slate-700">
                {mapping.skipped.map(({ row, column, reason }) => (
                  <li key={`${row}:${column}`}><strong>Row {row} · {column}</strong> — {reason}</li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button variant="outline" disabled={busy === 'mapping'} onClick={() => setMapping(null)}>Close</Button>
              <Button
                disabled={locked || busy !== null || (mapping.assignments.length === 0 && mapping.newEmployees.length === 0)}
                onClick={() => void run('mapping', () => actions.importFeedbackMapping(mapping), () => setMapping(null))}
              >
                {busy === 'mapping' && <Loader2 className="animate-spin" />}
                {mapping.assignments.length > 0 ? 'Confirm import' : 'Add employees'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={panel !== null} onOpenChange={(open) => {
        if (!open && !busy) setPanel(null)
      }}>
        <DialogContent
          className="max-w-xl data-[state=open]:slide-in-from-left-[50%] data-[state=open]:slide-in-from-top-[50%] data-[state=closed]:slide-out-to-left-[50%] data-[state=closed]:slide-out-to-top-[50%]"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const opener = openerRef.current
            if (opener?.isConnected) opener.focus()
            else searchRef.current?.focus()
          }}
        >
          {panel === 'details' && (
            <>
              <DialogHeader>
                <DialogTitle>Assignments for {currentEvaluator?.name}</DialogTitle>
                <DialogDescription>
                  {currentAssignments.length} assigned · {currentAssignments.filter(({ status }) => status === 'completed').length} completed
                </DialogDescription>
              </DialogHeader>
              {sortedAssignments.length > 0 ? (
                <ul className="min-h-0 divide-y overflow-y-auto rounded-lg border" aria-label="Assigned evaluatees">
                  {sortedAssignments.map((assignment) => {
                    const evaluatee = byId.get(assignment.evaluateeId)
                    const name = evaluatee?.name ?? 'Unknown employee'
                    return (
                      <li key={assignment.id} className="flex items-center gap-3 px-3 py-2.5">
                        <EmployeeAvatar name={name} size="sm" />
                        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                          <p className="break-words text-sm font-medium text-slate-900">{name}</p>
                          <AssignmentStatusBadge status={assignment.status} />
                        </div>
                        {!locked && assignment.status !== 'completed' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 shrink-0 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            aria-label={`Remove assignment for ${name}`}
                            title={`Remove assignment for ${name}`}
                            disabled={busy !== null}
                            onClick={() => {
                              setRemoval(assignment)
                              setPanel('remove')
                            }}
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No evaluatees assigned.</p>}
              <DialogFooter>
                <Button variant="outline" onClick={() => setPanel(null)}>Close</Button>
                {!locked && availableLeaders.length > 0 && (
                  <Button disabled={busy !== null} onClick={() => {
                    setSelected([])
                    setPanel('add')
                  }}>
                    <Plus /> Add evaluatees
                  </Button>
                )}
              </DialogFooter>
            </>
          )}

          {panel === 'remove' && removal && (
            <>
              <DialogHeader>
                <DialogTitle>Remove assignment?</DialogTitle>
                <DialogDescription>
                  {currentEvaluator?.name} will no longer evaluate {byId.get(removal.evaluateeId)?.name ?? 'this employee'}.
                  {removal.status === 'in_progress' && ' The draft answers will also be deleted.'}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" disabled={busy !== null} onClick={() => {
                  setRemoval(null)
                  setPanel('details')
                }}>Cancel</Button>
                <Button variant="destructive" disabled={locked || busy !== null} onClick={() => void remove()}>
                  {busy === 'remove' ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  Remove assignment
                </Button>
              </DialogFooter>
            </>
          )}

          {(panel === 'manual' || panel === 'add') && (
            <>
              <DialogHeader>
                <DialogTitle>{panel === 'manual' ? 'Assign manually' : 'Add evaluatees'}</DialogTitle>
                <DialogDescription>
                  {panel === 'manual' ? 'Choose an evaluator and the people they should evaluate.' : `Choose who else ${currentEvaluator?.name} should evaluate.`}
                </DialogDescription>
              </DialogHeader>
              {panel === 'manual' && (
                <FormField label="Evaluator" htmlFor="asg-evaluator">
                  <Select
                    value={evaluatorId}
                    disabled={busy !== null}
                    onValueChange={(value) => {
                      setEvaluatorId(value)
                      setSelected([])
                    }}
                  >
                    <SelectTrigger id="asg-evaluator">
                      <SelectValue placeholder="Select an employee" />
                    </SelectTrigger>
                    <SelectContent>
                      {evaluatorCandidates.map((candidate) => (
                        <SelectItem key={candidate.id} value={candidate.id}>
                          {candidate.name} · {deptName(candidate.departmentId)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}
              {evaluatorId && (
                <fieldset className="min-h-0 space-y-1.5" disabled={busy !== null}>
                  <legend className="text-[13px] font-medium text-slate-800">Available evaluatees</legend>
                  {availableLeaders.length > 0 ? (
                    <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg border p-2">
                      {availableLeaders.map((leader) => (
                        <li key={leader.id}>
                          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-slate-400 accent-teal-700"
                              checked={selected.includes(leader.id)}
                              onChange={(event) => {
                                const checked = event.target.checked
                                setSelected((ids) => checked ? [...ids, leader.id] : ids.filter((id) => id !== leader.id))
                              }}
                            />
                            <span className="min-w-0">
                              <span className="block font-medium text-slate-900">{leader.name}</span>
                              <span className="block text-xs text-muted-foreground">{deptName(leader.departmentId)}</span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">There are no more eligible evaluatees to add.</p>}
                </fieldset>
              )}
              <DialogFooter>
                <Button variant="outline" disabled={busy !== null} onClick={() => setPanel(panel === 'add' ? 'details' : null)}>
                  {panel === 'add' ? 'Back' : 'Cancel'}
                </Button>
                <Button
                  disabled={locked || !evaluatorId || selected.length === 0 || busy !== null}
                  onClick={() => void run(
                    'manual',
                    () => actions.createAssignments(selected.map((evaluateeId) => ({ evaluatorId, evaluateeId }))),
                    () => setPanel(panel === 'add' ? 'details' : null),
                  )}
                >
                  {busy === 'manual' && <Loader2 className="animate-spin" />}
                  {selected.length ? `Add ${selected.length} assignment${selected.length === 1 ? '' : 's'}` : 'Add assignments'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
