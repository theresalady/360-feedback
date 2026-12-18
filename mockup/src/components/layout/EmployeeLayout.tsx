import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Logo } from '@/components/shared/Logo'
import { Button } from '@/components/ui/button'
import { dataSource } from '@/services'
import { errorMessage } from '@/store/actions'
import { appStore, useAppState } from '@/store/appStore'
import { PortalSwitcher } from './PortalSwitcher'

export function EmployeeLayout() {
  const { db, sessionEmployeeId } = useAppState()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const employee = db?.employees.find((e) => e.id === sessionEmployeeId) ?? null
  if (!employee) return <Navigate to="/login" replace />

  return (
    <div className="flex min-h-dvh min-w-0 flex-col">
      <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" aria-label="360 Feedback home" className="rounded-md">
            <span className="sm:hidden">
              <Logo compact />
            </span>
            <span className="hidden sm:inline">
              <Logo />
            </span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            {dataSource === 'mock' && <PortalSwitcher />}
            {employee && (
              <div className="flex items-center gap-2 border-l pl-2 sm:pl-4">
                <EmployeeAvatar name={employee.name} size="sm" />
                <span className="hidden text-sm font-medium text-slate-800 md:inline">{employee.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Sign out"
                  disabled={signingOut}
                  onClick={async () => {
                    setSigningOut(true)
                    try {
                      await appStore.signOut()
                      navigate('/login')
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
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  )
}
