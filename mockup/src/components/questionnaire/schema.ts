import { z } from 'zod'
import type { Answers, QuestionnaireVersion } from '@/types'

/** Zod schema generated from a questionnaire version (required flags honoured). */
export function buildAnswerSchema(version: QuestionnaireVersion) {
  const shape: Record<string, z.ZodTypeAny> = {}
  for (const q of version.questions) {
    if (q.type === 'rating') {
      const rating = z.number({ required_error: 'Select a rating for this competency.', invalid_type_error: 'Select a rating for this competency.' }).int().min(1).max(5)
      shape[q.id] = q.required ? rating : rating.optional()
    } else {
      const text = z.string().max(2000, 'Keep your answer under 2,000 characters.')
      shape[q.id] = q.required ? text.trim().min(1, 'Write an answer for this question.') : text.optional()
    }
  }
  return z.object(shape)
}

/** Drops empty values so drafts only store what was actually answered. */
export function cleanAnswers(values: Record<string, unknown>): Answers {
  const out: Answers = {}
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'number' && value >= 1 && value <= 5) out[key] = value
    else if (typeof value === 'string' && value.trim()) out[key] = value.trim()
  }
  return out
}
