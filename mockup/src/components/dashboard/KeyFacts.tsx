import type { Insight } from '@/domain/analytics'
import { cn } from '@/lib/utils'

const DOT = { positive: 'bg-emerald-600', attention: 'bg-amber-600', neutral: 'bg-slate-400' }

/** Three calculated facts in one strip: label, value, number. No narrative. */
export function KeyFacts({ insights }: { insights: Insight[] }) {
  if (!insights.length) return null
  return (
    <dl className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {insights.map((i) => (
        <div key={i.id} className="flex items-center gap-3 p-5">
          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', DOT[i.tone])} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <dt className="text-xs font-medium text-slate-600">{i.title}</dt>
            <dd className="truncate text-base font-semibold text-slate-900">{i.value}</dd>
          </div>
          <dd className="tabular text-xl font-semibold tracking-tight text-slate-900">{i.note}</dd>
        </div>
      ))}
    </dl>
  )
}
