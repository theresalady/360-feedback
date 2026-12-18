import { useEffect, useMemo, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDown, ArrowUp, ArrowUpDown, Download, FileUp, Loader2, Pencil, Plus, Search, Upload } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Pagination } from '@/components/shared/Pagination'
import { EmptyState, FormField, PageHeader } from '@/components/shared/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { employeeExportSheets } from '@/domain/employeeExport'
import { exportWorkbook, readSpreadsheet } from '@/lib/excel'
import type { ImportResult } from '@/services'
import { actions, errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'
import type { Employee } from '@/types'

const PAGE_SIZE = 10
type SortKey = 'name' | 'position' | 'department' | 'role'

const schema = z.object({
  name: z.string().trim().min(2, 'Enter the employee’s full name'),
  email: z.string().trim().email('Enter a valid email address'),
  position: z.string().trim().min(2, 'Enter a position'),
  departmentId: z.string().min(1, 'Select a department'),
  isLeader: z.boolean(),
  active: z.boolean(),
})
const evaluateeSchema = schema.extend({ email: schema.shape.email.or(z.literal('')) })
type FormValues = z.infer<typeof schema>

function EmployeeDialog({ open, onOpenChange, employee }: { open: boolean; onOpenChange: (o: boolean) => void; employee: Employee | null }) {
  const db = useDb()
  const { register, handleSubmit, control, reset, formState } = useForm<FormValues>({
    resolver: zodResolver(employee && !employee.email ? evaluateeSchema : schema),
  })
  useEffect(() => {
    if (open)
      reset(
        employee
          ? { name: employee.name, email: employee.email, position: employee.position, departmentId: employee.departmentId, isLeader: employee.isLeader, active: employee.status === 'active' }
          : { name: '', email: '', position: '', departmentId: '', isLeader: false, active: true },
      )
  }, [open, employee, reset])

  const onSubmit = handleSubmit(async (v) => {
    try {
      await actions.saveEmployee({ id: employee?.id, name: v.name, email: v.email, position: v.position, departmentId: v.departmentId, isLeader: v.isLeader, status: v.active ? 'active' : 'inactive' })
      toast.success(employee ? 'Employee updated' : 'Employee added')
      onOpenChange(false)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  })
  const e = formState.errors

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{employee ? 'Edit employee' : 'Add employee'}</DialogTitle>
          <DialogDescription>Employees sign in to the Employee Portal with this email address.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <FormField label="Full name" htmlFor="emp-name" error={e.name?.message}>
            <Input id="emp-name" autoComplete="off" aria-invalid={Boolean(e.name)} {...register('name')} />
          </FormField>
          <FormField label="Company email" htmlFor="emp-email" error={e.email?.message}>
            <Input id="emp-email" type="email" autoComplete="off" aria-invalid={Boolean(e.email)} {...register('email')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Position" htmlFor="emp-position" error={e.position?.message}>
              <Input id="emp-position" aria-invalid={Boolean(e.position)} {...register('position')} />
            </FormField>
            <FormField label="Department" htmlFor="emp-dept" error={e.departmentId?.message}>
              <Controller
                control={control}
                name="departmentId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="emp-dept" aria-invalid={Boolean(e.departmentId)}>
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      {db.departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>
          <div className="space-y-3 rounded-lg border bg-slate-50 p-4">
            {(
              [
                { name: 'isLeader', label: 'Evaluated leader', hint: 'Can receive 360° feedback from evaluators.' },
                { name: 'active', label: 'Active', hint: 'Inactive employees can’t sign in or be assigned.' },
              ] as const
            ).map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-4">
                <label htmlFor={`emp-${item.name}`} className="text-sm">
                  <span className="block font-medium text-slate-900">{item.label}</span>
                  <span className="block text-xs text-slate-600">{item.hint}</span>
                </label>
                <Controller control={control} name={item.name} render={({ field }) => <Switch id={`emp-${item.name}`} checked={Boolean(field.value)} onCheckedChange={field.onChange} />} />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={formState.isSubmitting}>
              {formState.isSubmitting && <Loader2 className="animate-spin" />}
              {employee ? 'Save changes' : 'Add employee'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Array<Record<string, unknown>> | null>(null)
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)

  useEffect(() => {
    if (!open) {
      setRows(null)
      setFileName('')
      setError(null)
      setResult(null)
    }
  }, [open])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    setResult(null)
    setRows(null)
    try {
      const parsed = await readSpreadsheet(file)
      if (!parsed.length) throw new Error('The file has no data rows.')
      setRows(parsed)
      setFileName(file.name)
    } catch (e) {
      setError(`We couldn’t read that file. ${errorMessage(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const template = () =>
    exportWorkbook('360-feedback-employee-import-template', [
      {
        name: 'Employees',
        rows: [
          { Name: 'Contoh Karyawan', Email: 'contoh.karyawan@arunika.example', Position: 'Financial Analyst', Department: 'Finance', 'Is Leader': 'No' },
          { Name: 'Contoh Atasan', Email: 'contoh.atasan@arunika.example', Position: 'Finance Manager', Department: 'Finance', 'Is Leader': 'Yes' },
        ],
      },
    ])

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import employees</DialogTitle>
          <DialogDescription>Import the first sheet of an Excel or CSV file. Use the template for column names. Existing emails are updated and new ones are added.</DialogDescription>
        </DialogHeader>
        <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" disabled={busy} className="sr-only" aria-label="Choose spreadsheet file" onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          void onFile(file)
        }} />
        {result ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <span className="font-semibold">Import finished.</span> {result.created} added · {result.updated} updated · {result.skipped.length} skipped
            </div>
            {result.skipped.length > 0 && (
              <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border p-3 text-sm text-slate-700">
                {result.skipped.map((s) => (
                  <li key={s.row}>
                    <span className="tabular font-medium text-slate-900">Row {s.row}:</span> {s.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center hover:border-primary/60 hover:bg-accent/40"
          >
            <FileUp className="h-6 w-6 text-slate-600" aria-hidden="true" />
            {rows ? (
              <>
                <span className="text-sm font-semibold text-slate-900">{fileName}</span>
                <span className="text-sm text-slate-600">{rows.length} rows ready to import · choose another file</span>
              </>
            ) : (
              <>
                <span className="text-sm font-semibold text-slate-900">Choose a file</span>
                <span className="text-sm text-slate-600">.xlsx, .xls or .csv</span>
              </>
            )}
          </button>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" onClick={() => void template()}>
            <Download /> Download template
          </Button>
          {result ? (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          ) : (
            <Button
              disabled={!rows || busy}
              onClick={async () => {
                if (!rows) return
                setBusy(true)
                setError(null)
                try {
                  setResult(await actions.importEmployees(rows))
                } catch (e) {
                  setError(errorMessage(e))
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Upload />} Import {rows ? `${rows.length} rows` : ''}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function EmployeesPage() {
  const db = useDb()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 })
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Employee | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  const downloadExcel = async () => {
    setExporting(true)
    try {
      await exportWorkbook('360-feedback-employees', employeeExportSheets(db))
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  const departmentNames = useMemo(() => new Map(db.departments.map(({ id, name }) => [id, name])), [db.departments])
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const value = (e: Employee) => (sort.key === 'department' ? departmentNames.get(e.departmentId) ?? '—' : sort.key === 'role' ? (e.isLeader ? 'a' : 'b') : e[sort.key])
    return db.employees
      .filter(
        (e) =>
          (role === 'all' || (role === 'leader' ? e.isLeader : !e.isLeader)) &&
          (!q || e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q) || e.position.toLowerCase().includes(q)),
      )
      .sort((a, b) => value(a).localeCompare(value(b)) * sort.dir || a.name.localeCompare(b.name))
  }, [db.employees, departmentNames, query, role, sort])

  useEffect(() => setPage(1), [query, role])
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const SortHead = ({ label, k }: { label: string; k: SortKey }) => (
    <TableHead aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="inline-flex h-8 items-center gap-1 rounded hover:text-slate-900" onClick={() => setSort((s) => ({ key: k, dir: s.key === k && s.dir === 1 ? -1 : 1 }))}>
        {label}
        {sort.key === k ? sort.dir === 1 ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />}
      </button>
    </TableHead>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees"
        description={`${db.employees.length} employees · ${db.employees.filter((e) => e.isLeader).length} evaluated leaders · ${db.departments.length} departments`}
        actions={
          <>
            <Button variant="outline" disabled={exporting} onClick={() => void downloadExcel()}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />} Download all employees
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload /> Import
            </Button>
            <Button
              onClick={() => {
                setEditing(null)
                setDialogOpen(true)
              }}
            >
              <Plus /> Add employee
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
          <Input placeholder="Search name, email or position" aria-label="Search employees" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-[170px]" aria-label="Role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            <SelectItem value="leader">Evaluated leaders</SelectItem>
            <SelectItem value="evaluator">Evaluators</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {db.employees.length === 0 ? (
        <EmptyState
          title="No employees yet"
          description={db.departments.length ? 'Import an employee spreadsheet or add an employee to get started.' : 'Set up departments before importing or adding employees.'}
        />
      ) : rows.length === 0 ? (
        <EmptyState title="No employees match" description="Clear the search or choose a different role." />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortHead label="Employee" k="name" />
                <SortHead label="Position" k="position" />
                <SortHead label="Department" k="department" />
                <SortHead label="Role" k="role" />
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <EmployeeAvatar name={e.name} size="sm" />
                      <div>
                        <span className="block font-medium text-slate-900">{e.name}</span>
                        <span className="block text-xs text-slate-600">{e.email || 'Evaluatee only'}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-700">{e.position}</TableCell>
                  <TableCell className="text-slate-700">{departmentNames.get(e.departmentId) ?? '—'}</TableCell>
                  <TableCell>{e.isLeader ? <Badge>Evaluated leader</Badge> : <Badge variant="outline">Evaluator</Badge>}</TableCell>
                  <TableCell>{e.status === 'active' ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Inactive</Badge>}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${e.name}`}
                      onClick={() => {
                        setEditing(e)
                        setDialogOpen(true)
                      }}
                    >
                      <Pencil />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />
        </Card>
      )}
      <EmployeeDialog open={dialogOpen} onOpenChange={setDialogOpen} employee={editing} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  )
}
