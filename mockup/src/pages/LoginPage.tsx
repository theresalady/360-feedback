import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Loader2, Lock, Mail } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Logo } from '@/components/shared/Logo'
import { FormField } from '@/components/shared/States'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getActivePeriod } from '@/domain/analytics'
import { dataService, dataSource } from '@/services'
import { DEMO_ADMIN, isDemoEmail } from '@/services/mockDataService'
import { errorMessage } from '@/store/actions'
import { appStore, useDb } from '@/store/appStore'

const emailField = z.string().trim().min(1, 'Enter your company email address').email('Enter a valid email address')
const employeeSchema = z.object({ email: emailField })
const adminSchema = z.object({ email: emailField, password: z.string().min(1, 'Enter your password') })

/** Employees sign in with their email only. */
function EmployeeForm() {
  const db = useDb()
  const navigate = useNavigate()
  const [notFound, setNotFound] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const { register, handleSubmit, setValue, formState } = useForm<z.infer<typeof employeeSchema>>({ resolver: zodResolver(employeeSchema), defaultValues: { email: '' } })

  const demoAccounts = useMemo(() => {
    const period = getActivePeriod(db)
    const mine = (id: string) => db.assignments.filter((a) => a.periodId === period?.id && a.evaluatorId === id)
    const evaluators = db.employees.filter((e) => mine(e.id).length > 0)
    const pick = (test: (statuses: string[]) => boolean) => evaluators.find((e) => test(mine(e.id).map((a) => a.status)))
    return [pick((s) => s.includes('in_progress')), pick((s) => s.every((x) => x === 'not_started'))].filter((e) => e !== undefined)
  }, [db])

  const onSubmit = handleSubmit(async ({ email }) => {
    setNotFound(false)
    try {
      const employee = await dataService.requestAccess(email)
      if (dataSource === 'supabase') {
        setSentTo(email)
        return
      }
      if (!employee) return setNotFound(true)
      appStore.signIn(employee.id)
      navigate('/employee/assessments')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  })

  return (
    <div className="space-y-4">
      {sentTo ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          Open the sign-in link sent to {sentTo}.
        </p>
      ) : db.employeeAccessDenied && (
        <p role="alert" className="text-sm text-red-700">This email is not registered as an active employee. Contact HR.</p>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormField label="Company email" htmlFor="email" error={formState.errors.email?.message ?? (notFound ? 'This email is not registered. Contact HR.' : undefined)}>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
            <Input id="email" type="email" autoComplete="email" inputMode="email" placeholder="nama@arunika.example" className="pl-9" aria-invalid={Boolean(formState.errors.email) || notFound} {...register('email', { onChange: () => {
              setNotFound(false)
              setSentTo('')
            } })} />
          </div>
        </FormField>
        <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" /> : null}
          {dataSource === 'supabase' ? 'Email me a sign-in link' : 'Continue'} <ArrowRight />
        </Button>
      </form>
      {dataSource === 'mock' && (
        <div className="rounded-lg border border-dashed border-slate-300 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Demo emails</p>
          {demoAccounts.map((e) => (
            <button key={e.id} type="button" className="block min-h-10 w-full rounded-md px-2 text-left text-sm font-medium text-teal-800 hover:bg-slate-100" onClick={() => setValue('email', e.email, { shouldValidate: true })}>
              {e.email}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** HR Admins sign in with email and password. */
function AdminForm() {
  const navigate = useNavigate()
  const [denied, setDenied] = useState(false)
  const { register, handleSubmit, setValue, formState } = useForm<z.infer<typeof adminSchema>>({ resolver: zodResolver(adminSchema), defaultValues: { email: '', password: '' } })

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setDenied(false)
    try {
      if (isDemoEmail(email)) {
        if (!(await appStore.signInDemo(password))) return setDenied(true)
        navigate('/admin')
        return
      }
      if (!(await dataService.adminSignIn(email, password))) return setDenied(true)
      if (dataSource === 'supabase') await appStore.load()
      else appStore.adminSignIn()
      navigate('/admin')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  })

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormField label="Email" htmlFor="admin-email" error={formState.errors.email?.message}>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
            <Input id="admin-email" type="email" autoComplete="username" className="pl-9" aria-invalid={Boolean(formState.errors.email) || denied} {...register('email', { onChange: () => setDenied(false) })} />
          </div>
        </FormField>
        <FormField label="Password" htmlFor="admin-password" error={formState.errors.password?.message ?? (denied ? 'Wrong email or password.' : undefined)}>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
            <Input id="admin-password" type="password" autoComplete="current-password" className="pl-9" aria-invalid={Boolean(formState.errors.password) || denied} {...register('password', { onChange: () => setDenied(false) })} />
          </div>
        </FormField>
        <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" /> : null}
          Sign in <ArrowRight />
        </Button>
      </form>
      {
        <div className="rounded-lg border border-dashed border-slate-300 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Demo account</p>
          <button
            type="button"
            className="block min-h-10 w-full rounded-md px-2 text-left text-sm font-medium text-teal-800 hover:bg-slate-100"
            onClick={() => {
              setValue('email', DEMO_ADMIN.email)
              setValue('password', DEMO_ADMIN.password)
            }}
          >
            {DEMO_ADMIN.email} · password: {DEMO_ADMIN.password}
          </button>
        </div>
      }
    </div>
  )
}

export function LoginPage() {
  const [params, setParams] = useSearchParams()
  const role = params.get('role') === 'admin' ? 'admin' : 'employee'
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <Link to="/" aria-label="360 Feedback home" className="self-start rounded-md">
        <Logo />
      </Link>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
      <Tabs value={role} onValueChange={(v) => setParams(v === 'admin' ? { role: 'admin' } : {}, { replace: true })} className="mt-5">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="employee">Employee</TabsTrigger>
          <TabsTrigger value="admin">HR Admin</TabsTrigger>
        </TabsList>
        <Card className="mt-4">
          <CardContent className="p-6">
            <TabsContent value="employee" className="mt-0">
              <p className="mb-4 text-sm text-slate-600">Enter your company email. No password needed.</p>
              <EmployeeForm />
            </TabsContent>
            <TabsContent value="admin" className="mt-0">
              <p className="mb-4 text-sm text-slate-600">Sign in with your HR Admin email and password.</p>
              <AdminForm />
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>
      <Button asChild variant="link" className="mt-4 self-start px-0">
        <Link to="/feedback">Isi formulir 360 Feedback</Link>
      </Button>
    </div>
  )
}
