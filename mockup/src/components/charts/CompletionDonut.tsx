import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatPercent, type CompletionStat } from '@/domain/analytics'
import { STATUS_COLORS } from '@/lib/chartTheme'
import { TooltipCard, TooltipRow } from './ChartTooltip'

export function CompletionDonut({ completion }: { completion: CompletionStat }) {
  const data = [
    { key: 'completed', name: 'Completed', value: completion.completed, color: STATUS_COLORS.completed },
    { key: 'in_progress', name: 'In Progress', value: completion.inProgress, color: STATUS_COLORS.in_progress },
    { key: 'not_started', name: 'Not Started', value: completion.notStarted, color: STATUS_COLORS.not_started },
  ]
  if (!completion.total) return <p className="py-16 text-center text-sm text-muted-foreground">No assignments in this selection.</p>
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
      <div className="relative h-44 w-44 shrink-0" role="img" aria-label={`Completion: ${data.map((d) => `${d.value} ${d.name}`).join(', ')} of ${completion.total}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={84} startAngle={90} endAngle={-270} paddingAngle={2} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.key} fill={d.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipCard title={payload[0].name}>
                    <TooltipRow color={payload[0].payload.color} label="Assignments" value={`${payload[0].value} (${formatPercent(Number(payload[0].value) / completion.total)})`} />
                  </TooltipCard>
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular text-3xl font-semibold tracking-tight text-slate-900">{formatPercent(completion.rate)}</span>
          <span className="text-xs text-muted-foreground">completed</span>
        </div>
      </div>
      <ul className="min-w-[170px] space-y-2.5 text-sm">
        {data.map((d) => (
          <li key={d.key} className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-2 text-slate-700">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
              {d.name}
            </span>
            <span className="tabular font-semibold text-slate-900">
              {d.value} <span className="font-normal text-muted-foreground">· {formatPercent(d.value / completion.total)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
