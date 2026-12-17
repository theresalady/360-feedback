import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { completionStats } from '@/domain/analytics'
import { formatDateTime } from '@/lib/utils'
import { useEmployeeSession } from './useEmployeeSession'

export function SubmissionConfirmationPage() {
  const { assignmentId } = useParams()
  const { db, assignments } = useEmployeeSession()
  const assignment = assignments.find((a) => a.id === assignmentId)
  if (!assignment || assignment.status !== 'completed') return <Navigate to="/employee/assessments" replace />

  const person = db.employees.find((e) => e.id === assignment.evaluateeId)
  const completion = completionStats(assignments)
  const next = assignments.find((a) => a.status !== 'completed')
  const nextPerson = next ? db.employees.find((e) => e.id === next.evaluateeId) : null

  return (
    <div className="mx-auto max-w-xl pt-4 sm:pt-10">
      <Card>
        <CardContent className="flex flex-col items-center gap-5 p-8 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Assessment submitted</h1>
            <p className="text-sm text-slate-600">
              Terima kasih. Your feedback for <span className="font-medium text-slate-900">{person?.name}</span> was received on {formatDateTime(assignment.submittedAt)}. It will be reported anonymously together with other responses.
            </p>
          </div>
          <div className="w-full space-y-2 rounded-lg bg-slate-50 p-4 text-left">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-800">Your progress</span>
              <span className="tabular font-semibold text-slate-900">
                {completion.completed} of {completion.total} submitted
              </span>
            </div>
            <Progress value={(completion.rate ?? 0) * 100} label="Your progress" tone="emerald" />
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            {next && nextPerson && (
              <Button asChild>
                <Link to={`/employee/assessments/${next.id}`}>
                  {next.status === 'in_progress' ? 'Resume' : 'Start'} assessment for {nextPerson.name.split(' ')[0]} <ArrowRight />
                </Link>
              </Button>
            )}
            <Button asChild variant={next ? 'outline' : 'default'}>
              <Link to="/employee/assessments">Back to my assessments</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
