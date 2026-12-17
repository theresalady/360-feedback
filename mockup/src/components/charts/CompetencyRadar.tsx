import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts'
import { BENCHMARK } from '@/data/questionnaire'
import { formatScore, type CompetencyStat } from '@/domain/analytics'
import { INK, SERIES } from '@/lib/chartTheme'
import { Legend, TooltipCard, TooltipRow } from './ChartTooltip'

export interface RadarSeries {
  name: string
  color: string
  stats: CompetencyStat[]
  filled?: boolean
}

function AngleTick({ x, y, payload, cx, cy }: { x?: number; y?: number; cx?: number; cy?: number; payload?: { value: string } }) {
  const words = (payload?.value ?? '').split(' ')
  const lines: string[] = []
  for (const w of words) {
    const last = lines[lines.length - 1]
    if (last && `${last} ${w}`.length <= 14) lines[lines.length - 1] = `${last} ${w}`
    else lines.push(w)
  }
  const px = x ?? 0
  const py = y ?? 0
  const anchor = Math.abs(px - (cx ?? 0)) < 12 ? 'middle' : px > (cx ?? 0) ? 'start' : 'end'
  const dy = py < (cy ?? 0) - 10 ? -(lines.length - 1) * 13 - 2 : py > (cy ?? 0) + 10 ? 12 : 4
  return (
    <text x={px} y={py + dy} textAnchor={anchor} fill={INK.primary} fontSize={12} fontWeight={500}>
      {lines.map((line, i) => (
        <tspan key={i} x={px} dy={i === 0 ? 0 : 13}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

export function CompetencyRadar({ series, height = 360 }: { series: RadarSeries[]; height?: number }) {
  const base = series[0]?.stats ?? []
  const data = base.map((s, i) => {
    const row: Record<string, number | string | null> = { competency: s.shortTitle, benchmark: BENCHMARK }
    series.forEach((sr, si) => (row[`s${si}`] = sr.stats[i]?.average ?? null))
    return row
  })
  const hasData = series.some((s) => s.stats.some((c) => c.average !== null))
  if (!hasData) return <p className="py-16 text-center text-sm text-muted-foreground">N/A — no submitted responses yet.</p>

  return (
    <div className="space-y-3">
      <div style={{ height }} role="img" aria-label={`Radar chart of ${base.length} competencies on a 0 to 5 scale. ${series.map((s) => `${s.name}: ${s.stats.map((c) => `${c.shortTitle} ${formatScore(c.average)}`).join(', ')}`).join('. ')}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="70%" margin={{ top: 26, right: 40, bottom: 26, left: 40 }}>
            <PolarGrid stroke={INK.grid} />
            <PolarAngleAxis dataKey="competency" tick={<AngleTick />} />
            <PolarRadiusAxis domain={[0, 5]} tickCount={6} angle={90} tick={{ fill: INK.secondary, fontSize: 10 }} axisLine={false} />
            <Radar name="Benchmark" dataKey="benchmark" stroke={SERIES.benchmark} strokeDasharray="5 4" strokeWidth={1.5} fill="none" isAnimationActive={false} dot={false} />
            {series.map((s, i) => (
              <Radar
                key={s.name}
                name={s.name}
                dataKey={`s${i}`}
                stroke={s.color}
                strokeWidth={2}
                fill={s.color}
                fillOpacity={s.filled === false ? 0 : 0.14}
                dot={{ r: 3, fill: s.color, stroke: '#fff', strokeWidth: 1.5 }}
                connectNulls
              />
            ))}
            <Tooltip
              content={({ active, label, payload }) =>
                active && payload?.length ? (
                  <TooltipCard title={label}>
                    {series.map((s, i) => (
                      <TooltipRow key={s.name} color={s.color} label={s.name} value={formatScore(payload[0]?.payload?.[`s${i}`] as number | null)} />
                    ))}
                    <TooltipRow color={SERIES.benchmark} shape="line" label="Benchmark" value={BENCHMARK.toFixed(1)} />
                  </TooltipCard>
                ) : null
              }
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex justify-center">
        <Legend items={[...series.map((s) => ({ label: s.name, color: s.color })), { label: 'Benchmark 3.0 (Memenuhi ekspektasi)', color: SERIES.benchmark, shape: 'dash' as const }]} />
      </div>
    </div>
  )
}
