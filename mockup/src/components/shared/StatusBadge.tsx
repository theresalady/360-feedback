import { CheckCircle2, CircleDashed, Clock3 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { AssignmentStatus, PeriodStatus } from '@/types'

export const ASSIGNMENT_STATUS_LABEL: Record<AssignmentStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
}

export function AssignmentStatusBadge({ status }: { status: AssignmentStatus }) {
  if (status === 'completed')
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3.5 w-3.5" /> Completed
      </Badge>
    )
  if (status === 'in_progress')
    return (
      <Badge variant="warning">
        <Clock3 className="h-3.5 w-3.5" /> In Progress
      </Badge>
    )
  return (
    <Badge variant="neutral">
      <CircleDashed className="h-3.5 w-3.5" /> Not Started
    </Badge>
  )
}

export function PeriodStatusBadge({ status }: { status: PeriodStatus }) {
  if (status === 'active') return <Badge variant="success">Active</Badge>
  if (status === 'draft') return <Badge variant="warning">Draft</Badge>
  return <Badge variant="neutral">Closed</Badge>
}
