import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RATING_SCALE } from '@/data/questionnaire'
import { SCORES, formatPercent, type CompetencyStat } from '@/domain/analytics'
import { INK, RATING_COLORS } from '@/lib/chartTheme'
import type { RatingScaleItem } from '@/types'
import { TooltipCard, TooltipRow } from './ChartTooltip'

/** 100%-stacked horizontal bars: share of each rating (1–5) per competency. */
export function RatingDistribution({ stats, scale = RATING_SCALE }: { stats: CompetencyStat[]; scale?: RatingScaleItem[] }) {
  const data = stats.map((s) => {
    const row: Record<string, string | number> = { competency: s.shortTitle, count: s.count }
    SCORES.forEach((score, i) => {
      row[`n${score}`] = s.distribution[i]
      row[`p${score}`] = s.count ? s.distribution[i] / s.count : 0
    })
    return row
  })
  if (!stats.some((s) => s.count > 0)) return <p className="py-16 text-center text-sm text-muted-foreground">N/A — no submitted responses yet.</p>
  const labelOf = (score: number) => scale.find((s) => s.score === score)?.label ?? ''

  return (
    <div className="space-y-3">
      <div style={{ height: stats.length * 40 + 30 }} role="img" aria-label={`Rating distribution per competency. ${stats.map((s) => `${s.shortTitle}: ${s.distribution.map((c, i) => `${c} rated ${i + 1}`).join(', ')}`).join('. ')}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" stackOffset="expand" margin={{ top: 0, right: 8, bottom: 0, left: 0 }} barCategoryGap={9}>
            <XAxis type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={{ fill: INK.secondary, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="competency" width={128} tick={{ fill: INK.primary, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.12)' }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                const row = payload[0].payload as Record<string, number>
                return (
                  <TooltipCard title={`${label} · ${row.count} ratings`}>
                    {[...SCORES].reverse().map((score) => (
                      <TooltipRow key={score} color={RATING_COLORS[score].fill} label={`${score} · ${labelOf(score)}`} value={`${row[`n${score}`]} (${formatPercent(row[`p${score}`])})`} />
                    ))}
                  </TooltipCard>
                )
              }}
            />
            {SCORES.map((score) => (
              <Bar key={score} dataKey={`p${score}`} stackId="d" fill={RATING_COLORS[score].fill} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
                <LabelList
                  dataKey={`n${score}`}
                  content={({ x, y, width, height, value }) =>
                    Number(width) >= 22 && Number(value) > 0 ? (
                      <text x={Number(x) + Number(width) / 2} y={Number(y) + Number(height) / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={RATING_COLORS[score].ink}>
                        {value}
                      </text>
                    ) : null
                  }
                />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-700">
        {SCORES.map((score) => (
          <li key={score} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: RATING_COLORS[score].fill }} />
            <span className="tabular font-semibold">{score}</span> {labelOf(score)}
          </li>
        ))}
      </ul>
    </div>
  )
}
