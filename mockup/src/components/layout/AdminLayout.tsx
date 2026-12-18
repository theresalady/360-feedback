import { useState } from 'react'
import {
  BarChart3, ClipboardCheck, ClipboardList, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings2, Waypoints, type LucideIcon,
} from 'lucide-react'
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Logo } from '@/components/shared/Logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { dataSource } from '@/services'
import { errorMessage } from '@/store/actions'
import { appStore, useAppState, useDb } from '@/store/appStore'
import { AdminSettingsDialog } from './AdminSettingsDialog'
import { PortalSwitcher } from './PortalSwitcher'

const NAV: Array<{ group: string; items: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }> }> = [
  {
    group: 'Insights',
    items: [
      { to: '/admin', label: 'Executive dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/results', label: 'Individual results', icon: BarChart3 },
    ],
  },
  {
    group: 'Cycle',
    items: [
      { to: '/admin/monitoring', label: 'Monitoring', icon: ClipboardCheck },
      { to: '/admin/assignments', label: 'Assignments', icon: Waypoints },
    ],
  },
  {
    group: 'Master data',
    items: [
      { to: '/admin/questionnaire', label: 'Questionnaire', icon: ClipboardList },
    ],
  },
]

const navigation = NAV

const COLLAPSE_KEY = 'feedback360:sidebar-collapsed'
const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Admin" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {navigation.map((section) => (
        <div key={section.group} className="space-y-1">
          {collapsed ? (
            <div className="mx-2 mb-2 border-t" />
          ) : (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{section.group}</p>
          )}
          {section.items.map((item) => {
            const link = (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                aria-label={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                    collapsed && 'justify-center px-0',
                    isActive ? 'bg-accent text-accent-foreground' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            )
            return collapsed ? (
              <Tooltip key={item.to}>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            )
          })}
        </div>
      ))}
    </nav>
  )
}

export function AdminLayout() {
  const isDemo = dataSource === 'mock'
  const db = useDb()
  const { adminSignedIn } = useAppState()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1')
      } catch {
        /* ignore */
      }
      return !c
    })
  }

  if (!adminSignedIn) return <Navigate to="/login?role=admin" replace />

  return (
    <div className="flex min-h-dvh">
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-white transition-[width] duration-200 lg:flex', collapsed ? 'w-[68px]' : 'w-64')}>
        <div className={cn('flex h-16 items-center border-b px-4', collapsed && 'justify-center px-0')}>
          <Link to="/" aria-label="360 Feedback home" className="rounded-md">
            <Logo compact={collapsed} />
          </Link>
        </div>
        <SidebarNav collapsed={collapsed} />
        <div className={cn('border-t p-3', collapsed && 'flex justify-center')}>
          <Button variant="ghost" size={collapsed ? 'icon' : 'default'} className={cn(!collapsed && 'w-full justify-start text-slate-700')} onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            {!collapsed && 'Collapse'}
          </Button>
        </div>
      </aside>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent side="left" className="flex flex-col p-0" aria-describedby={undefined}>
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <DialogDescription className="sr-only">Admin portal navigation</DialogDescription>
          <div className="flex h-16 items-center border-b px-4">
            <Logo />
          </div>
          <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </DialogContent>
      </Dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu />
            </Button>
            <span className="lg:hidden">
              <Logo compact />
            </span>
            <Badge variant={db.settings.adminRole === 'hr_admin' ? 'default' : 'neutral'} className="hidden sm:inline-flex">
              {db.settings.adminRole === 'hr_admin' ? 'HR Admin' : 'HR Viewer'}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            {isDemo && (
              <>
                <PortalSwitcher />
                <Button variant="outline" size="icon" onClick={() => setSettingsOpen(true)} aria-label="Demo and privacy settings">
                  <Settings2 />
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              disabled={signingOut}
              onClick={async () => {
                setSigningOut(true)
                try {
                  await appStore.adminSignOut()
                  navigate('/login?role=admin')
                } catch (error) {
                  toast.error(errorMessage(error))
                } finally {
                  setSigningOut(false)
                }
              }}
            >
              <LogOut />
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
      {isDemo && <AdminSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />}
    </div>
  )
}
