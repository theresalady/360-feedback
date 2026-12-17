import { ShieldCheck, UserRound } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'

/** Demo-only switch between the two portals. In production each role signs in separately. */
export function PortalSwitcher() {
  const item = ({ isActive }: { isActive: boolean }) =>
    cn('inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors', isActive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')
  return (
    <nav aria-label="Demo portal switcher" className="flex items-center gap-2">
      <span className="hidden rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900 sm:inline">Demo</span>
      <div className="inline-flex rounded-lg bg-slate-100 p-1">
        <NavLink to="/employee" className={item}>
          <UserRound className="h-4 w-4" aria-hidden="true" /> Employee
        </NavLink>
        <NavLink to="/admin" className={item}>
          <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Admin
        </NavLink>
      </div>
    </nav>
  )
}
