import { ChevronRight, EyeOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatScore, type CompetencyStat, type LeaderSummary } from '@/domain/analytics'
import { HEAT_LEGEND, heatTone } from '@/lib/chartTheme'

/** Leaders × competencies matrix. Cells below the anonymity threshold stay hidden. */
export function LeaderHeatmap({ leaders, competencies, threshold, linkToReports }: {
  leaders: Array<LeaderSummary & { hidden: boolean }>
  competencies: CompetencyStat[]
  threshold: number
  linkToReports: boolean
}) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-[230px] bg-white pb-2 pr-3 text-left align-bottom text-xs font-semibold text-slate-600">
                Leader
              </th>
              <th scope="col" className="w-[76px] pb-2 text-center align-bottom text-xs font-semibold text-slate-600">
                Submitted
              </th>
              {competencies.map((c) => (
                <th key={c.questionId} scope="col" className="px-1 pb-2 text-center align-bottom text-xs font-semibold leading-tight text-slate-600">
                  {c.shortTitle}
                </th>
              ))}
              <th scope="col" className="w-[72px] pb-2 pl-2 text-center align-bottom text-xs font-semibold text-slate-900">
                Overall
              </th>
              {linkToReports && <th scope="col" className="w-8 pb-2"><span className="sr-only">Open report</span></th>}
            </tr>
          </thead>
          <tbody>
            {leaders.map((l) => {
              const profile = (
                <>
                  <EmployeeAvatar name={l.leader.name} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">{l.leader.name}</span>
                  </span>
                </>
              )
              return (
                <tr key={l.leader.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 bg-white py-1 pr-3 text-left font-normal">
                    {linkToReports ? (
                      <Link to={`/admin/results/${l.leader.id}`} className="flex items-center gap-2.5 rounded-md py-1 hover:text-teal-800">{profile}</Link>
                    ) : <div className="flex items-center gap-2.5 py-1">{profile}</div>}
                  </th>
                  <td className="tabular text-center text-slate-700">
                    {l.completion.completed}
                    <span className="text-slate-500">/{l.completion.total}</span>
                  </td>
                  {l.hidden ? (
                    <td colSpan={competencies.length + 1} className="px-1 py-1">
                      <div className="flex h-10 items-center justify-center gap-2 rounded-md bg-slate-50 text-xs text-slate-600">
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Hidden until {threshold} responses are submitted
                      </div>
                    </td>
                  ) : (
                    <>
                      {l.stats.map((s) => {
                        const tone = heatTone(s.average)
                        return (
                          <td key={s.questionId} className="px-0.5 py-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="tabular flex h-10 items-center justify-center rounded-md text-[13px] font-semibold" style={tone} tabIndex={0}>
                                  {formatScore(s.average, 1)}
                                </div>
                              </TooltipTrigger>
                              <TooltipContent>
                                {l.leader.name} · {s.shortTitle}: {formatScore(s.average)} from {s.count} ratings
                              </TooltipContent>
                            </Tooltip>
                          </td>
                        )
                      })}
                      <td className="py-1 pl-2">
                        <div className="tabular flex h-10 items-center justify-center rounded-md border border-slate-300 text-[13px] font-semibold text-slate-900">{formatScore(l.overall)}</div>
                      </td>
                    </>
                  )}
                  {linkToReports && (
                    <td className="text-right">
                      <Link to={`/admin/results/${l.leader.id}`} aria-label={`Open report for ${l.leader.name}`} className="inline-flex h-9 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-700">
        <span className="text-slate-600">Average score</span>
        {HEAT_LEGEND.map((l) => (
          <span key={l.label} className="tabular inline-flex h-6 items-center rounded px-2 font-medium" style={heatTone(l.score)}>
            {l.label}
          </span>
        ))}
      </div>
    </div>
  )
}
