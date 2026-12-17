import type { ReactNode } from 'react'

export function TooltipCard({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-[160px] rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-lg">
      <p className="mb-1.5 font-semibold text-slate-900">{title}</p>
      <div className="space-y-1">{children}</div>
    </div>
  )
}

export function TooltipRow({ color, label, value, shape = 'square' }: { color?: string; label: ReactNode; value: ReactNode; shape?: 'square' | 'line' }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1.5 text-slate-600">
        {color && <span className={shape === 'line' ? 'h-0.5 w-3' : 'h-2.5 w-2.5 rounded-sm'} style={{ background: color }} />}
        {label}
      </span>
      <span className="tabular font-semibold text-slate-900">{value}</span>
    </div>
  )
}

export function Legend({ items }: { items: Array<{ label: string; color: string; shape?: 'square' | 'line' | 'dash' }> }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-700">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          {item.shape === 'dash' ? (
            <span className="w-4 border-t-2 border-dashed" style={{ borderColor: item.color }} />
          ) : (
            <span className={item.shape === 'line' ? 'h-0.5 w-4' : 'h-2.5 w-2.5 rounded-sm'} style={{ background: item.color }} />
          )}
          {item.label}
        </li>
      ))}
    </ul>
  )
}
