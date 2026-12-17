import { cn } from '@/lib/utils'

export function Progress({ value, className, label, tone = 'primary' }: { value: number; className?: string; label: string; tone?: 'primary' | 'emerald' }) {
  const v = Math.min(100, Math.max(0, value))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-slate-200', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500', tone === 'emerald' ? 'bg-emerald-600' : 'bg-primary')} style={{ width: `${v}%` }} />
    </div>
  )
}
