import { useEffect, useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CheckCircle2, ClipboardList, Loader2, Lock, PencilLine, Save, Send, ShieldCheck } from 'lucide-react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { QuestionCard } from '@/components/questionnaire/QuestionCard'
import { buildAnswerSchema, cleanAnswers } from '@/components/questionnaire/schema'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { EmptyState } from '@/components/shared/States'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { answerProgress, getVersionForPeriod } from '@/domain/analytics'
import { formatDateTime } from '@/lib/utils'
import { actions, errorMessage } from '@/store/actions'
import { useEmployeeSession } from './useEmployeeSession'

type FormValues = Record<string, number | string | undefined>

export function AssessmentFormPage() {
  const { assignmentId } = useParams()
  const navigate = useNavigate()
  const { db, employee } = useEmployeeSession()
  const assignment = db.assignments.find((a) => a.id === assignmentId && a.evaluatorId === employee?.id)
  const period = db.periods.find((p) => p.id === assignment?.periodId)
  const version = useMemo(() => (assignment ? getVersionForPeriod(db, assignment.periodId) : null), [db, assignment])
  const schema = useMemo(() => (version ? buildAnswerSchema(version) : null), [version])

  const [mode, setMode] = useState<'edit' | 'review'>('edit')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null)

  const { control, handleSubmit, getValues, formState, reset } = useForm<FormValues>({
    resolver: schema ? zodResolver(schema) : undefined,
    defaultValues: assignment?.answers ?? {},
    shouldFocusError: false,
  })
  const values = useWatch({ control }) as FormValues

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!formState.isDirty) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [formState.isDirty])

  if (!assignment || !version || !period)
    return (
      <EmptyState
        icon={ClipboardList}
        title="Assessment not found"
        description="This assessment isn’t assigned to you, or it has been removed."
        action={
          <Button asChild variant="outline">
            <Link to="/employee/assessments">Back to my assessments</Link>
          </Button>
        }
      />
    )

  const person = db.employees.find((e) => e.id === assignment.evaluateeId)!
  const department = db.departments.find((d) => d.id === person.departmentId)?.name
  const submitted = assignment.status === 'completed'
  const locked = submitted || period.status !== 'active'
  const progress = answerProgress(version, locked ? assignment.answers : values)

  const saveDraft = async () => {
    setBusy('draft')
    try {
      const answers = cleanAnswers(getValues())
      await actions.saveDraft(assignment.id, answers)
      reset(answers)
      toast.success('Draft saved', { description: 'You can return to finish the assessment later.' })
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const goToReview = handleSubmit(
    () => {
      setMode('review')
      window.scrollTo({ top: 0 })
    },
    (errors) => {
      const firstId = version.questions.find((q) => errors[q.id])?.id
      const count = Object.keys(errors).length
      toast.error(`${count} question${count === 1 ? '' : 's'} still need${count === 1 ? 's' : ''} an answer`)
      if (firstId) document.getElementById(`question-${firstId}`)?.scrollIntoView({ block: 'start' })
    },
  )

  const submit = async () => {
    setBusy('submit')
    try {
      await actions.submitAssessment(assignment.id, cleanAnswers(getValues()))
      navigate(`/employee/assessments/${assignment.id}/submitted`, { replace: true })
    } catch (e) {
      toast.error(errorMessage(e))
      setBusy(null)
      setConfirmOpen(false)
    }
  }

  return (
    <div className="space-y-5">
      <Link to="/employee/assessments" className="inline-flex min-h-9 items-center gap-1.5 rounded-md text-sm font-medium text-slate-700 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My assessments
      </Link>

      {/* Sticky context: who is being evaluated + progress */}
      <div className="sticky top-16 z-20 -mx-4 border-b bg-background/95 px-4 pb-4 pt-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <EmployeeAvatar name={person.name} size="md" />
          <div className="min-w-[160px] flex-1">
            <p className="text-xs font-medium text-slate-600">{version.title} · Anda menilai</p>
            <p className="truncate text-base font-semibold leading-tight text-slate-900">{person.name}</p>
            <p className="truncate text-sm text-slate-600">
              {person.position} · {department}
            </p>
          </div>
          <div className="w-full space-y-1.5 sm:w-64">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-medium text-slate-800">
                {progress.requiredAnswered} of {progress.requiredTotal} answered
              </span>
              <span className="tabular font-semibold text-slate-900">{progress.percent}%</span>
            </div>
            <Progress value={progress.percent} label="Questionnaire progress" />
          </div>
        </div>
      </div>

      {!locked && (
        <aside className="flex items-start gap-3 rounded-xl border border-accent-border bg-accent p-4 text-sm text-accent-foreground">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Reports omit your name and email</p>
            <p className="mt-1">Submitted feedback can appear in reports from the first response. Please leave out names and details that could identify you in written feedback.</p>
          </div>
        </aside>
      )}

      {submitted && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            <span className="font-semibold">Submitted {formatDateTime(assignment.submittedAt)}.</span> This is a read-only copy of your answers. Contact HR if something needs to be corrected.
          </p>
        </div>
      )}
      {!submitted && locked && (
        <div className="flex items-start gap-3 rounded-xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-800">
          <Lock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            <span className="font-semibold">Assessments are closed.</span> Answers can no longer be changed.
          </p>
        </div>
      )}
      {assignment.reopenedAt && !submitted && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">HR reopened this assessment on {formatDateTime(assignment.reopenedAt)}. Review your answers and submit again.</div>
      )}

      {mode === 'review' && !locked ? (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-5 shadow-card sm:p-6">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">Review your answers</h1>
            <p className="mt-1 text-sm text-slate-600">Check everything once more. After you submit, your answers can’t be edited.</p>
            <dl className="mt-5 divide-y">
              {version.questions.map((q, i) => {
                const v = values[q.id]
                const label = typeof v === 'number' ? version.scale.find((s) => s.score === v)?.label : null
                return (
                  <div key={q.id} className="grid gap-1 py-3.5 sm:grid-cols-[220px_1fr] sm:gap-6">
                    <dt className="text-sm font-medium text-slate-800">
                      <span className="tabular text-slate-600">{i + 1}.</span> {q.title}
                    </dt>
                    <dd className="text-[15px] leading-relaxed text-slate-900">
                      {typeof v === 'number' ? (
                        <span>
                          <span className="tabular font-semibold">{v}</span> — {label}
                        </span>
                      ) : typeof v === 'string' && v.trim() ? (
                        v
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button variant="outline" onClick={() => setMode('edit')}>
              <PencilLine /> Edit answers
            </Button>
            <Button onClick={() => setConfirmOpen(true)}>
              <Send /> Submit assessment
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={goToReview} noValidate className="space-y-4">
          {version.questions.map((q, i) => (
            <Controller
              key={q.id}
              control={control}
              name={q.id}
              render={({ field, fieldState }) => (
                <QuestionCard question={q} number={i + 1} scale={version.scale} value={locked ? assignment.answers[q.id] : field.value} onChange={field.onChange} readOnly={locked} error={fieldState.error?.message} />
              )}
            />
          ))}
          {!locked && (
            <div className="sticky bottom-0 -mx-4 flex flex-col-reverse gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="hidden text-sm text-slate-600 sm:block">{progress.missingRequired.length ? `${progress.missingRequired.length} question${progress.missingRequired.length === 1 ? '' : 's'} left` : 'All questions answered'}</p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="outline" onClick={saveDraft} disabled={busy !== null}>
                  {busy === 'draft' ? <Loader2 className="animate-spin" /> : <Save />} Save draft
                </Button>
                <Button type="submit" disabled={busy !== null}>
                  Review answers
                </Button>
              </div>
            </div>
          )}
        </form>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Submit this assessment?"
        description={
          <>
            Your feedback for <span className="font-medium text-slate-900">{person.name}</span> will appear in reports without your name or email. You won’t be able to change it after submitting.
          </>
        }
        confirmLabel="Yes, submit"
        onConfirm={submit}
        busy={busy === 'submit'}
      />
    </div>
  )
}
