import { getSupabaseClient } from '@/lib/supabase'
import type { DataService } from './types'

/**
 * Supabase implementation — INTEGRATION STUB for the next phase.
 *
 * `requestAccess` shows the intended passwordless flow (magic link / OTP via
 * Supabase Auth). The remaining methods should map 1:1 onto the tables in
 * README → "Supabase schema", relying on Row Level Security so that:
 *   - an evaluator can read/write only their own assignments and responses
 *   - only HR roles can read aggregated results
 *   - nobody can read raw responses without the `hr_admin` role
 */
const notImplemented = (name: string) => () => {
  throw new Error(`[supabase] ${name} is not implemented yet. Set VITE_DATA_SOURCE=mock to use the demo data.`)
}

export function createSupabaseDataService(): DataService {
  return {
    async requestAccess(email) {
      const supabase = await getSupabaseClient()
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: window.location.href },
      })
      if (error) throw error
      // The session arrives after the user follows the link; the employee row
      // is then read with `select * from employees where email = auth.email()`.
      return null
    },
    async adminSignIn(email, password) {
      const supabase = await getSupabaseClient()
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) return false
      // The HR role must come from a server-side claim / table protected by RLS.
      return data.user?.app_metadata?.role === 'hr_admin'
    },
    load: notImplemented('load'),
    reset: notImplemented('reset'),
    saveDraft: notImplemented('saveDraft'),
    submitAssessment: notImplemented('submitAssessment'),
    reopenAssessment: notImplemented('reopenAssessment'),
    saveEmployee: notImplemented('saveEmployee'),
    importEmployees: notImplemented('importEmployees'),
    savePeriod: notImplemented('savePeriod'),
    publishQuestionnaire: notImplemented('publishQuestionnaire'),
    createAssignments: notImplemented('createAssignments'),
    removeAssignment: notImplemented('removeAssignment'),
    updateSettings: notImplemented('updateSettings'),
  } as DataService
}
