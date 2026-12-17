import { useSearchParams } from 'react-router-dom'
import { useDb } from '@/store/appStore'
import type { AssessmentPeriod } from '@/types'

/** Selected assessment period, kept in the URL (?period=) so links carry it. */
export function usePeriodParam(): { period: AssessmentPeriod | undefined; periodId: string; setPeriodId: (id: string) => void } {
  const db = useDb()
  const [params, setParams] = useSearchParams()
  const fallback = db.periods.find((p) => p.status === 'active') ?? db.periods[0]
  const period = db.periods.find((p) => p.id === params.get('period')) ?? fallback
  return {
    period,
    periodId: period?.id ?? '',
    setPeriodId: (id) => {
      const next = new URLSearchParams(params)
      next.set('period', id)
      setParams(next, { replace: true })
    },
  }
}
