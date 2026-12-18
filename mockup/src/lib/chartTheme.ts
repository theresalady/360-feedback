/**
 * Chart colours, assigned by the job they do.
 *  - RATING_COLORS: diverging red → neutral → green around "Memenuhi ekspektasi" (3)
 *  - DEPARTMENT_COLORS: categorical, fixed per department (validated for CVD separation)
 *  - heatTone(): diverging cell tint around the 3.0 benchmark
 */
export const INK = { primary: '#0f172a', secondary: '#475569', grid: '#e2e8f0', axis: '#cbd5e1' }
const POSITIVE = '#166534'

export const SERIES = {
  primary: 'rgb(var(--primary))', // this leader / this period
  comparison: '#8b7d83', // organisation average
  previous: '#d97706', // previous period
  benchmark: '#334155',
}

export const RATING_COLORS: Record<number, { fill: string; ink: string }> = {
  1: { fill: '#b42318', ink: '#ffffff' },
  2: { fill: '#f6a57f', ink: '#0f172a' },
  3: { fill: '#cbd5e1', ink: '#0f172a' },
  4: { fill: '#6cc5a0', ink: '#0f172a' },
  5: { fill: POSITIVE, ink: '#ffffff' },
}

const DEPARTMENT_PALETTE = [SERIES.primary, '#d97706', '#4f46e5', '#ad5c79', '#0284c7', '#64748b']
/** Colour follows the department (by its position in the master list), never its rank. */
export const departmentColor = (index: number) => DEPARTMENT_PALETTE[Math.min(index, DEPARTMENT_PALETTE.length - 1)]

export const STATUS_COLORS = { completed: POSITIVE, in_progress: '#d97706', not_started: '#cbd5e1' }

export function heatTone(score: number | null): { background: string; color: string } {
  if (score === null) return { background: '#f8fafc', color: '#64748b' }
  if (score < 2.5) return { background: '#f4b8a4', color: '#0f172a' }
  if (score < 3) return { background: '#fbe3d8', color: '#0f172a' }
  if (score < 3.5) return { background: '#f1f5f9', color: '#0f172a' }
  if (score < 4) return { background: '#cdeee0', color: '#0f172a' }
  if (score < 4.5) return { background: '#8fd6b8', color: '#0f172a' }
  return { background: POSITIVE, color: '#ffffff' }
}

export const HEAT_LEGEND = [
  { label: '< 2.5', score: 2 },
  { label: '2.5–2.9', score: 2.7 },
  { label: '3.0–3.4', score: 3.2 },
  { label: '3.5–3.9', score: 3.7 },
  { label: '4.0–4.4', score: 4.2 },
  { label: '≥ 4.5', score: 4.7 },
]
