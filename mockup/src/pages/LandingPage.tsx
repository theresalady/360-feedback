import { ArrowRight, ShieldCheck, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/shared/Logo'
import { completionStats, formatPercent, getActivePeriod } from '@/domain/analytics'
import { useDb } from '@/store/appStore'

export function LandingPage() {
  const db = useDb()
  const period = getActivePeriod(db)
  const completion = completionStats(db.assignments.filter((a) => a.periodId === period?.id))
  const portals = [
    {
      to: '/feedback',
      icon: UserRound,
      title: 'Formulir 360 Feedback',
      text: 'Masukkan email Anda untuk mengisi dan mengirim respons.',
      cta: 'Isi formulir',
    },
    {
      to: '/employee',
      icon: UserRound,
      title: 'Employee Portal',
      text: 'Sign in with your company email, see who you have been asked to evaluate and complete the 360° questionnaire.',
      cta: 'Open my assessments',
    },
    {
      to: '/admin',
      icon: ShieldCheck,
      title: 'Admin Portal',
      text: 'Manage employees, the questionnaire and assignments, then read results on the dashboard.',
      cta: 'Open admin dashboard',
    },
  ]
  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-center px-4 py-12 sm:px-6">
      <Logo />
      <h1 className="mt-8 max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-4xl">360° feedback for leaders, from the people who work with them.</h1>
      <p className="mt-3 max-w-xl text-base text-slate-600">
        {period ? (
          <>
            {completion.completed} of {completion.total} assessments submitted ({formatPercent(completion.rate)}).
          </>
        ) : (
          'No assessments are available right now.'
        )}
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {portals.map((p) => (
          <Link key={p.to} to={p.to} className="group flex flex-col gap-3 rounded-xl border bg-white p-6 shadow-card transition-colors hover:border-teal-600">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
              <p.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">{p.title}</span>
            <span className="text-sm leading-relaxed text-slate-600">{p.text}</span>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-teal-800">
              {p.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-8 text-xs text-slate-600">Demonstration build. All employees, emails and responses are fictional and stored only in this browser.</p>
    </div>
  )
}
