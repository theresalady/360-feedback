import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useDb } from '@/store/appStore'

export function PeriodSelect({ value, onChange, className }: { value: string; onChange: (id: string) => void; className?: string }) {
  const db = useDb()
  if (db.periods.length <= 1) return null
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className ?? 'w-[210px]'} aria-label="Assessment period">
        <SelectValue placeholder="Select period" />
      </SelectTrigger>
      <SelectContent>
        {db.periods.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {p.name} · {p.status === 'active' ? 'Active' : p.status === 'draft' ? 'Draft' : 'Closed'}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function DepartmentSelect({ value, onChange, className, allLabel = 'All departments' }: { value: string; onChange: (id: string) => void; className?: string; allLabel?: string }) {
  const db = useDb()
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className ?? 'w-[190px]'} aria-label="Department">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {db.departments.map((d) => (
          <SelectItem key={d.id} value={d.id}>
            {d.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
