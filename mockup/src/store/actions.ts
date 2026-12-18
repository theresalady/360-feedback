import { dataService } from '@/services'
import type { AssignResult, EmployeeInput, FeedbackMappingInput, ImportResult, PeriodInput } from '@/services'
import type { Answers, AppSettings, ID, Question } from '@/types'
import { appStore } from './appStore'

/** Thin command layer: call the service, then publish the new snapshot. */
export const actions = {
  async saveDraft(id: ID, answers: Answers) {
    appStore.setDb(await dataService.saveDraft(id, answers))
  },
  async submitAssessment(id: ID, answers: Answers) {
    appStore.setDb(await dataService.submitAssessment(id, answers))
  },
  async reopenAssessment(id: ID) {
    appStore.setDb(await dataService.reopenAssessment(id))
  },
  async saveEmployee(input: EmployeeInput) {
    appStore.setDb(await dataService.saveEmployee(input))
  },
  async importEmployees(rows: Array<Record<string, unknown>>): Promise<ImportResult> {
    const { db, result } = await dataService.importEmployees(rows)
    appStore.setDb(db)
    return result
  },
  async savePeriod(input: PeriodInput) {
    appStore.setDb(await dataService.savePeriod(input))
  },
  async publishQuestionnaire(input: { title: string; questions: Question[]; changeNote: string }) {
    appStore.setDb(await dataService.publishQuestionnaire(input))
  },
  async createAssignments(pairs: Array<{ evaluatorId: ID; evaluateeId: ID }>): Promise<AssignResult> {
    const { db, result } = await dataService.createAssignments(pairs)
    appStore.setDb(db)
    return result
  },
  async importFeedbackMapping(input: FeedbackMappingInput) {
    const { db, result } = await dataService.importFeedbackMapping(input)
    appStore.setDb(db)
    return result
  },
  async removeAssignment(id: ID) {
    appStore.setDb(await dataService.removeAssignment(id))
  },
  async updateSettings(patch: Partial<AppSettings>) {
    appStore.setDb(await dataService.updateSettings(patch))
  },
  async resetDemo() {
    appStore.setDb(await dataService.reset())
  },
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')
