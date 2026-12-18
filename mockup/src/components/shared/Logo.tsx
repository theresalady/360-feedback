import { cn } from '@/lib/utils'

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <circle cx="16" cy="16" r="4" fill="#fff" />
        <ellipse cx="16" cy="16" rx="11" ry="6" fill="none" className="stroke-accent-border" strokeWidth="2" transform="rotate(-30 16 16)" />
      </svg>
      {!compact && <span className="text-[17px] font-semibold tracking-tight text-slate-900">360 Feedback</span>}
      {compact && <span className="sr-only">360 Feedback</span>}
    </span>
  )
}
