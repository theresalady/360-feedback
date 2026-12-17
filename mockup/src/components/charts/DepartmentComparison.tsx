import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BENCHMARK } from '@/data/questionnaire'
import { formatScore, type DepartmentSummary } from '@/domain/analytics'
import { INK, SERIES } from '@/lib/chartTheme'
import { Legend, TooltipCard, TooltipRow } from './ChartTooltip'

export function DepartmentComparison({ departments, colorOf }: { departments: DepartmentSummary[]; colorOf: (departmentId: string) => string }) {
  const withData = departments.filter((d) => d.stats.some((s) => s.average !== null))
  if (!withData.length) return <p className="py-16 text-center text-sm text-muted-foreground">N/A — no submitted responses for this selection.</p>
  const competencies = withData[0].stats
  const data = competencies.map((c, i) => {
    const row: Record<string, string | number | null> = { competency: c.shortTitle }
    withData.forEach((d) => (row[d.departmentId] = d.stats[i]?.average ?? null))
    return row
  })

  return (
    <div className="space-y-3">
      <Legend items={[...withData.map((d) => ({ label: d.name, color: colorOf(d.departmentId) })), { label: 'Benchmark 3.0', color: SERIES.benchmark, shape: 'dash' as const }]} />
      <div className="overflow-x-auto">
        <div style={{ height: 300, minWidth: Math.max(560, competencies.length * withData.length * 15) }} role="img" aria-label={`Average competency score by department. ${withData.map((d) => `${d.name}: ${d.stats.map((s) => `${s.shortTitle} ${formatScore(s.average)}`).join(', ')}`).join('. ')}.`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barCategoryGap="22%" barGap={2}>
              <CartesianGrid vertical={false} stroke={INK.grid} />
              <XAxis dataKey="competency" interval={0} tick={{ fill: INK.primary, fontSize: 11 }} axisLine={{ stroke: INK.axis }} tickLine={false} height={36} />
              <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fill: INK.secondary, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <TooltipCard title={label}>
                      {withData.map((d) => (
                        <TooltipRow key={d.departmentId} color={colorOf(d.departmentId)} label={d.name} value={formatScore(payload[0].payload[d.departmentId] as number | null)} />
                      ))}
                    </TooltipCard>
                  ) : null
                }
              />
              {withData.map((d) => (
                <Bar key={d.departmentId} dataKey={d.departmentId} name={d.name} fill={colorOf(d.departmentId)} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              ))}
              <ReferenceLine y={BENCHMARK} stroke={SERIES.benchmark} strokeDasharray="5 4" strokeWidth={1.5} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
