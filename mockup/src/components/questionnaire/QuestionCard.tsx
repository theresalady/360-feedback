import { Check, ChevronDown } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { Question, RatingScaleItem } from '@/types'

interface Props {
  question: Question
  number: number
  scale: RatingScaleItem[]
  value: number | string | undefined
  onChange?: (value: number | string) => void
  readOnly?: boolean
  error?: string
}

/** One questionnaire item: a 1–5 rating group or a free-text answer. */
export function QuestionCard({ question, number, scale, value, onChange, readOnly = false, error }: Props) {
  const id = `question-${question.id}`
  const answered = question.type === 'rating' ? typeof value === 'number' : typeof value === 'string' && value.trim().length > 0
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn('scroll-mt-40 rounded-xl border bg-card p-5 shadow-card sm:p-6', error && 'border-red-400 ring-1 ring-red-200')}
    >
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className={cn('tabular mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold', answered ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700')}
        >
          {answered ? <Check className="h-4 w-4" /> : number}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h2 id={`${id}-title`} className="text-lg font-semibold leading-snug tracking-tight text-slate-900">
              <span className="sr-only">Pertanyaan {number}: </span>
              {question.title}
            </h2>
          </div>
          <p id={`${id}-desc`} className="max-w-3xl text-[15px] leading-relaxed text-slate-700">
            {question.description}
          </p>

          {question.behavioralExamples.length > 0 && (
            <Collapsible>
              <CollapsibleTrigger className="group inline-flex min-h-9 items-center gap-1.5 rounded-md text-sm font-medium text-accent-foreground hover:text-primary-hover">
                <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                Contoh perilaku ({question.behavioralExamples.length})
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mt-2 grid gap-x-6 gap-y-1.5 rounded-lg bg-slate-50 p-4 text-sm text-slate-700 sm:grid-cols-2">
                  {question.behavioralExamples.map((example) => (
                    <li key={example} className="flex items-start gap-2">
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                      {example}
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}

          {question.type === 'rating' ? (
            <fieldset aria-describedby={`${id}-desc`} disabled={readOnly} className="pt-1">
              <legend className="sr-only">Penilaian untuk {question.title}</legend>
              <div className="grid gap-2 sm:grid-cols-5">
                {scale.map((item) => {
                  const selected = value === item.score
                  return (
                    <label
                      key={item.score}
                      className={cn(
                        'relative flex min-h-14 items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors sm:min-h-[104px] sm:flex-col sm:items-start sm:justify-between sm:gap-2',
                        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2',
                        selected ? 'border-primary bg-primary text-white shadow-sm' : 'border-slate-300 bg-white text-slate-800',
                        !readOnly && !selected && 'cursor-pointer hover:border-primary/60 hover:bg-accent/60',
                        readOnly && !selected && 'opacity-60',
                      )}
                    >
                      <input
                        type="radio"
                        name={id}
                        value={item.score}
                        checked={selected}
                        onChange={() => onChange?.(item.score)}
                        className="sr-only"
                        aria-invalid={Boolean(error)}
                      />
                      <span className="flex w-auto items-center justify-between sm:w-full">
                        <span className="tabular text-xl font-semibold leading-none">{item.score}</span>
                        {selected && <Check className="hidden h-4 w-4 sm:block" aria-hidden="true" />}
                      </span>
                      <span className={cn('flex-1 text-[13px] font-medium leading-snug sm:flex-none', selected ? 'text-white' : 'text-slate-700')}>{item.label}</span>
                      {selected && <Check className="h-4 w-4 sm:hidden" aria-hidden="true" />}
                    </label>
                  )
                })}
              </div>
            </fieldset>
          ) : readOnly ? (
            <div className="rounded-lg border bg-slate-50 px-4 py-3 text-[15px] leading-relaxed text-slate-800">
              {answered ? (value as string) : <span className="text-slate-600">—</span>}
            </div>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor={`${id}-input`} className="sr-only">
                Jawaban untuk {question.title}
              </label>
              <Textarea
                id={`${id}-input`}
                rows={5}
                maxLength={2000}
                aria-describedby={`${id}-desc`}
                aria-invalid={Boolean(error)}
                placeholder="Tuliskan jawaban Anda di sini…"
                value={typeof value === 'string' ? value : ''}
                onChange={(e) => onChange?.(e.target.value)}
              />
              <p className="tabular text-right text-xs text-slate-600">{typeof value === 'string' ? value.length : 0} / 2000</p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
