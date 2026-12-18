import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { QuestionCard } from '@/components/questionnaire/QuestionCard'
import { buildAnswerSchema, cleanAnswers } from '@/components/questionnaire/schema'
import { Logo } from '@/components/shared/Logo'
import { FormField } from '@/components/shared/States'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { publicFeedbackService, type PublicQuestionnaire } from '@/services'
import { isEmployeeEmail } from '@/services/employeeImport'

type FeedbackForm = { email: string; questionnaire: PublicQuestionnaire }
type FormValues = Record<string, number | string | undefined>

function FeedbackAnswers({ email, questionnaire, onSent, onReload }: FeedbackForm & { onSent: () => void; onReload: () => void }) {
  const [submissionId] = useState(() => crypto.randomUUID())
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const { control, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(buildAnswerSchema(questionnaire)),
    shouldFocusError: false,
  })

  const submit = handleSubmit(async (values) => {
    setError('')
    try {
      await publicFeedbackService.submitPublicFeedback({
        id: submissionId,
        questionnaireId: questionnaire.id,
        email,
        answers: cleanAnswers(values),
      })
      onSent()
    } catch (e) {
      if (e instanceof Error && e.message === 'QUESTIONNAIRE_CHANGED') {
        setChanged(true)
        setError('Kuesioner sudah diperbarui. Buka versi terbaru untuk mengisi ulang.')
      } else {
        setError('Respons belum bisa dikirim. Silakan coba lagi.')
      }
    }
  }, (errors) => {
    const first = questionnaire.questions.find((question) => errors[question.id])
    if (first) document.getElementById(`question-${first.id}`)?.scrollIntoView({ block: 'start' })
  })

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{questionnaire.title}</h1>
        <p className="break-all text-sm text-slate-600">{email}</p>
      </div>
      <fieldset disabled={formState.isSubmitting} className="min-w-0 space-y-4">
        {questionnaire.questions.map((question, index) => (
          <Controller key={question.id} control={control} name={question.id} render={({ field, fieldState }) => (
            <QuestionCard
              question={question}
              number={index + 1}
              scale={questionnaire.scale}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )} />
        ))}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {changed ? (
        <Button onClick={onReload}>Buka kuesioner terbaru</Button>
      ) : (
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          Kirim respons
        </Button>
      )}
    </form>
  )
}

export function PublicFeedbackPage() {
  const [form, setForm] = useState<FeedbackForm | null>(null)
  const [sent, setSent] = useState(false)
  const [loadError, setLoadError] = useState('')
  const { register, handleSubmit, formState } = useForm<{ email: string }>({ defaultValues: { email: '' } })

  const start = handleSubmit(async ({ email }) => {
    setLoadError('')
    try {
      const questionnaire = await publicFeedbackService.loadPublicQuestionnaire()
      if (questionnaire?.questions?.length) setForm({ email: email.trim(), questionnaire })
      else setLoadError('Kuesioner belum tersedia.')
    } catch {
      setLoadError('Kuesioner belum bisa dibuka. Silakan coba lagi.')
    }
  })

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-12" lang="id">
      <Logo />
      {sent ? (
        <div role="status" className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h1 className="font-semibold">Terima kasih. Respons Anda sudah dikirim.</h1>
        </div>
      ) : form ? (
        <FeedbackAnswers {...form} onSent={() => {
          setSent(true)
          setForm(null)
          window.scrollTo(0, 0)
        }} onReload={() => {
          setForm(null)
          window.scrollTo(0, 0)
        }} />
      ) : (
        <form onSubmit={start} noValidate className="max-w-md space-y-4 rounded-xl border bg-card p-5 shadow-card sm:p-6">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Isi 360 Feedback</h1>
          <FormField label="Email" htmlFor="feedback-email" error={formState.errors.email?.message}>
            <Input
              id="feedback-email" type="email" autoComplete="email" maxLength={254}
              aria-invalid={Boolean(formState.errors.email)} readOnly={formState.isSubmitting}
              {...register('email', {
                validate: (value) => isEmployeeEmail(value.trim()) || 'Masukkan alamat email yang valid.',
              })}
            />
          </FormField>
          {loadError && <p role="alert" className="text-sm text-red-700">{loadError}</p>}
          <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
            Lanjut
          </Button>
        </form>
      )}
    </main>
  )
}
