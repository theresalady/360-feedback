import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Eye, History, Loader2, Plus, RotateCcw, Send, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { QuestionCard } from '@/components/questionnaire/QuestionCard'
import { EmptyState, FormField, PageHeader } from '@/components/shared/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { getCurrentVersion } from '@/domain/analytics'
import { formatDateTime, uid } from '@/lib/utils'
import { actions, errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'
import type { Question, QuestionnaireVersion, QuestionType } from '@/types'

function Preview({ version }: { version: Pick<QuestionnaireVersion, 'questions' | 'scale' | 'title'> }) {
  const [answers, setAnswers] = useState<Record<string, number | string>>({})
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <p className="rounded-lg border bg-slate-50 px-4 py-3 text-sm text-slate-700">
        Preview of <span className="font-semibold text-slate-900">{version.title}</span> as evaluators see it. Answers here are not saved.
      </p>
      {version.questions.map((q, i) => (
        <QuestionCard key={q.id} question={q} number={i + 1} scale={version.scale} value={answers[q.id]} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
      ))}
    </div>
  )
}

export function QuestionnairePage() {
  const db = useDb()
  const current = getCurrentVersion(db)
  if (!current) return <EmptyState title="No questionnaire available" description="The assessment questionnaire has not been configured." />
  return <QuestionnaireEditor current={current} />
}

function QuestionnaireEditor({ current }: { current: QuestionnaireVersion }) {
  const db = useDb()
  const [title, setTitle] = useState(current.title)
  const [questions, setQuestions] = useState<Question[]>(current.questions)
  const [baseId, setBaseId] = useState(current.id)
  const [publishOpen, setPublishOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState<QuestionnaireVersion | null>(null)

  // Re-sync the editor when a new version becomes current (e.g. after publishing or a demo reset).
  if (baseId !== current.id) {
    setBaseId(current.id)
    setTitle(current.title)
    setQuestions(current.questions)
  }

  const dirty = useMemo(() => title !== current.title || JSON.stringify(questions) !== JSON.stringify(current.questions), [title, questions, current])
  const invalid = questions.find((q) => !q.title.trim() || !q.description.trim())
  const patch = (id: string, p: Partial<Question>) => setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...p } : q)))
  const move = (index: number, dir: -1 | 1) =>
    setQuestions((qs) => {
      const next = [...qs]
      const target = index + dir
      if (target < 0 || target >= next.length) return qs
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })

  const publish = async () => {
    setBusy(true)
    try {
      await actions.publishQuestionnaire({ title, questions: questions.map((q) => ({ ...q, title: q.title.trim(), description: q.description.trim(), behavioralExamples: q.behavioralExamples.map((b) => b.trim()).filter(Boolean) })), changeNote: note })
      toast.success('New questionnaire version published', { description: 'Assessments that have already started keep their existing questionnaire version.' })
      setPublishOpen(false)
      setNote('')
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Questionnaire"
        description={`Version ${current.version} · every question is required. Publishing creates a new version.`}
        actions={
          <>
            {dirty && (
              <Button
                variant="ghost"
                onClick={() => {
                  setTitle(current.title)
                  setQuestions(current.questions)
                }}
              >
                <RotateCcw /> Discard changes
              </Button>
            )}
            <Button disabled={!dirty || Boolean(invalid) || questions.length === 0} onClick={() => setPublishOpen(true)}>
              <Send /> Publish as v{Math.max(...db.questionnaireVersions.map((v) => v.version)) + 1}
            </Button>
          </>
        }
      />

      <Tabs defaultValue="edit">
        <TabsList>
          <TabsTrigger value="edit">Edit questions</TabsTrigger>
          <TabsTrigger value="preview">
            <Eye className="mr-1.5 h-4 w-4" aria-hidden="true" /> Preview
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="mr-1.5 h-4 w-4" aria-hidden="true" /> Version history
          </TabsTrigger>
        </TabsList>

        <TabsContent value="edit" className="space-y-4">
          {dirty && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">You have unpublished changes. They take effect only after you publish a new version.</p>}
          <Card>
            <CardContent className="grid gap-4 p-5 md:grid-cols-[1fr_auto]">
              <FormField label="Questionnaire title" htmlFor="q-title">
                <Input id="q-title" value={title} onChange={(e) => setTitle(e.target.value)} />
              </FormField>
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-slate-800">Rating scale</p>
                <ul className="flex flex-wrap gap-1.5">
                  {current.scale.map((s) => (
                    <li key={s.score} className="rounded-md border bg-slate-50 px-2 py-1 text-xs text-slate-700">
                      <span className="tabular font-semibold text-slate-900">{s.score}</span> {s.label}
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>

          <ol className="space-y-3">
            {questions.map((q, i) => (
              <li key={q.id}>
                <Card>
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="tabular flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">{i + 1}</span>
                        <Badge variant={q.type === 'rating' ? 'default' : 'outline'}>{q.type === 'rating' ? 'Rating 1–5' : 'Textarea'}</Badge>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                          <ArrowUp />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Move question ${i + 1} down`} disabled={i === questions.length - 1} onClick={() => move(i, 1)}>
                          <ArrowDown />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Delete question ${i + 1}`} onClick={() => setQuestions((qs) => qs.filter((x) => x.id !== q.id))}>
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-[1fr_180px]">
                      <FormField label="Question / competency name" htmlFor={`${q.id}-title`} error={!q.title.trim() ? 'A name is required' : undefined}>
                        <Input id={`${q.id}-title`} value={q.title} onChange={(e) => patch(q.id, { title: e.target.value })} />
                      </FormField>
                      <FormField label="Type" htmlFor={`${q.id}-type`}>
                        <Select value={q.type} onValueChange={(v) => patch(q.id, { type: v as QuestionType })}>
                          <SelectTrigger id={`${q.id}-type`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="rating">Rating 1–5</SelectItem>
                            <SelectItem value="text">Textarea</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormField>
                    </div>
                    <FormField label="Description" htmlFor={`${q.id}-desc`} error={!q.description.trim() ? 'A description is required' : undefined}>
                      <Textarea id={`${q.id}-desc`} className="min-h-[84px] text-sm" value={q.description} onChange={(e) => patch(q.id, { description: e.target.value })} />
                    </FormField>
                    <FormField label="Behavioral examples" htmlFor={`${q.id}-examples`} hint="One example per line. Shown to evaluators as an expandable list. Leave empty for none.">
                      <Textarea id={`${q.id}-examples`} className="min-h-[84px] text-sm" value={q.behavioralExamples.join('\n')} onChange={(e) => patch(q.id, { behavioralExamples: e.target.value.split('\n') })} />
                    </FormField>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
          <Button variant="outline" onClick={() => setQuestions((qs) => [...qs, { id: uid('q'), type: 'rating', title: '', description: '', required: true, behavioralExamples: [] }])}>
            <Plus /> Add question
          </Button>
        </TabsContent>

        <TabsContent value="preview">
          <Preview version={{ title, questions, scale: current.scale }} />
        </TabsContent>

        <TabsContent value="history">
          <ul className="space-y-3">
            {[...db.questionnaireVersions].sort((a, b) => b.version - a.version).map((v) => {
              const usedBy = db.periods.filter((p) => p.questionnaireVersionId === v.id)
              return (
                <li key={v.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-slate-900">
                            v{v.version} · {v.title}
                          </h2>
                          {v.status === 'published' ? <Badge variant="success">Current</Badge> : <Badge variant="neutral">Archived</Badge>}
                        </div>
                        <p className="text-sm text-slate-600">
                          Published {formatDateTime(v.publishedAt)} · {v.questions.filter((q) => q.type === 'rating').length} rating and {v.questions.filter((q) => q.type === 'text').length} text questions
                        </p>
                        <p className="text-sm text-slate-700">{v.changeNote}</p>
                        <p className="text-xs text-slate-600">{usedBy.length ? `Used by: ${usedBy.map((p) => p.name).join(', ')}` : 'Not used by any period yet'}</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => setViewing(v)}>
                        <Eye /> View
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        </TabsContent>
      </Tabs>

      <Dialog open={publishOpen} onOpenChange={(o) => !busy && setPublishOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish a new version?</DialogTitle>
            <DialogDescription>
              The current version is archived. Assessments that have already started keep their existing questionnaire version.
            </DialogDescription>
          </DialogHeader>
          <FormField label="What changed? (optional)" htmlFor="q-note">
            <Input id="q-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Reworded Leadership description" />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={publish} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Publish version
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={viewing !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              v{viewing?.version} · {viewing?.title}
            </DialogTitle>
            <DialogDescription>Read-only copy of this version.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-4">
            {viewing?.questions.map((q, i) => (
              <li key={q.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tabular text-sm font-semibold text-slate-600">{i + 1}.</span>
                  <span className="font-semibold text-slate-900">{q.title}</span>
                  <Badge variant="outline">{q.type === 'rating' ? 'Rating 1–5' : 'Textarea'}</Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">{q.description}</p>
                {q.behavioralExamples.length > 0 && <p className="mt-2 text-xs text-slate-600">Examples: {q.behavioralExamples.join(' · ')}</p>}
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </div>
  )
}
