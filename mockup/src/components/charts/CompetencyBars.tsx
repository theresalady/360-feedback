import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BENCHMARK } from '@/data/questionnaire'
import { formatScore, type CompetencyStat } from '@/domain/analytics'
import { INK, SERIES } from '@/lib/chartTheme'
import { Legend, TooltipCard, TooltipRow } from './ChartTooltip'

const BELOW = '#b45309'

export interface BarComparison {
  name: string
  color: string
  stats: CompetencyStat[]
}

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`

/** Horizontal bars of average score per competency, with the 3.0 benchmark line. */
export function CompetencyBars({ stats, name = 'Average', comparisons = [] }: { stats: CompetencyStat[]; name?: string; comparisons?: BarComparison[] }) {
  const data = stats.map((s, i) => {
    const row: Record<string, string | number | null> = { competency: s.shortTitle, value: s.average, count: s.count }
    comparisons.forEach((c, ci) => (row[`c${ci}`] = c.stats[i]?.average ?? null))
    return row
  })
  if (!stats.some((s) => s.average !== null)) return <p className="py-16 text-center text-sm text-muted-foreground">N/A — no submitted responses yet.</p>
  const rowHeight = comparisons.length ? 30 + comparisons.length * 16 : 40

  return (
    <div className="space-y-3">
      <div style={{ height: stats.length * rowHeight + 44 }} role="img" aria-label={`Average score per competency. ${stats.map((s) => `${s.shortTitle} ${formatScore(s.average)}`).join(', ')}. Benchmark 3.0.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 18, right: 86, bottom: 0, left: 0 }} barCategoryGap={comparisons.length ? 10 : 12} barGap={2}>
            <CartesianGrid horizontal={false} stroke={INK.grid} />
            <XAxis type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fill: INK.secondary, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="competency" width={128} tick={{ fill: INK.primary, fontSize: 12 }} axisLine={{ stroke: INK.axis }} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.12)' }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                const row = payload[0].payload as Record<string, number | null>
                return (
                  <TooltipCard title={label}>
                    <TooltipRow color={SERIES.primary} label={name} value={formatScore(row.value)} />
                    {comparisons.map((c, ci) => (
                      <TooltipRow key={c.name} color={c.color} label={c.name} value={formatScore(row[`c${ci}`])} />
                    ))}
                    {row.value !== null && <TooltipRow label="vs benchmark 3.0" value={signed((row.value as number) - BENCHMARK)} />}
                    <TooltipRow label="Responses" value={row.count ?? 0} />
                  </TooltipCard>
                )
              }}
            />
            <Bar dataKey="value" name={name} radius={[0, 4, 4, 0]} barSize={comparisons.length ? 12 : 16} isAnimationActive={false}>
              {data.map((d, i) => (
                <Cell key={i} fill={comparisons.length ? SERIES.primary : (d.value as number | null) !== null && (d.value as number) < BENCHMARK ? BELOW : SERIES.primary} />
              ))}
              <LabelList
                dataKey="value"
                position="right"
                content={({ x, y, width, height, value }) => {
                  if (value === null || value === undefined) return null
                  const v = Number(value)
                  return (
                    <text x={Number(x) + Number(width) + 6} y={Number(y) + Number(height) / 2 + 4} fontSize={12} fill={INK.primary}>
                      <tspan fontWeight={600}>{v.toFixed(2)}</tspan>
                      {!comparisons.length && <tspan fill={INK.secondary}> ({signed(v - BENCHMARK)})</tspan>}
                    </text>
                  )
                }}
              />
            </Bar>
            {comparisons.map((c, ci) => (
              <Bar key={c.name} dataKey={`c${ci}`} name={c.name} fill={c.color} radius={[0, 4, 4, 0]} barSize={8} isAnimationActive={false} />
            ))}
            <ReferenceLine x={BENCHMARK} stroke={SERIES.benchmark} strokeDasharray="5 4" strokeWidth={1.5} label={{ value: 'Benchmark 3.0', position: 'top', fill: INK.secondary, fontSize: 11 }} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {comparisons.length > 0 ? (
        <Legend items={[{ label: name, color: SERIES.primary }, ...comparisons.map((c) => ({ label: c.name, color: c.color })), { label: 'Benchmark 3.0', color: SERIES.benchmark, shape: 'dash' as const }]} />
      ) : (
        <Legend items={[{ label: 'At or above benchmark', color: SERIES.primary }, { label: 'Below benchmark', color: BELOW }, { label: 'Benchmark 3.0', color: SERIES.benchmark, shape: 'dash' as const }]} />
      )}
    </div>
  )
}
