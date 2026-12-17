import { STATUS_COLORS } from '@/lib/chartTheme'
import type { CompletionStat } from '@/domain/analytics'

/** Compact completed / in-progress / not-started bar for one row. */
export function StackedProgress({ completion, label }: { completion: CompletionStat; label: string }) {
  const parts = [
    { key: 'completed', value: completion.completed, color: STATUS_COLORS.completed, name: 'completed' },
    { key: 'in_progress', value: completion.inProgress, color: STATUS_COLORS.in_progress, name: 'in progress' },
    { key: 'not_started', value: completion.notStarted, color: STATUS_COLORS.not_started, name: 'not started' },
  ]
  return (
    <div
      className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full"
      role="img"
      aria-label={`${label}: ${parts.map((p) => `${p.value} ${p.name}`).join(', ')}`}
      title={parts.map((p) => `${p.value} ${p.name}`).join(' · ')}
    >
      {parts.map((p) => (p.value > 0 ? <span key={p.key} style={{ background: p.color, flexGrow: p.value }} className="h-full basis-0" /> : null))}
    </div>
  )
}
