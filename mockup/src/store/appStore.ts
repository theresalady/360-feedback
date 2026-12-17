import { useSyncExternalStore } from 'react'
import { dataService } from '@/services'
import type { Database, ID } from '@/types'

/**
 * Tiny external store: one Database snapshot + demo session. Every mutation
 * goes through the service layer and replaces the snapshot, so all screens
 * (employee list, dashboard, charts, reports) re-derive from the same data.
 */

export interface AppState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  db: Database | null
  /** Demo session: the employee who "signed in" by email. */
  sessionEmployeeId: ID | null
  /** Demo session: HR Admin signed in with email + password. */
  adminSignedIn: boolean
}

const SESSION_KEY = 'feedback360:session'
const ADMIN_KEY = 'feedback360:admin'
const readAdmin = () => {
  try {
    return sessionStorage.getItem(ADMIN_KEY) === '1'
  } catch {
    return false
  }
}
const readSession = (): ID | null => {
  try {
    return sessionStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

let state: AppState = { status: 'idle', error: null, db: null, sessionEmployeeId: readSession(), adminSignedIn: readAdmin() }
const listeners = new Set<() => void>()
const setState = (patch: Partial<AppState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const appStore = {
  getState: () => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  async load() {
    if (state.status === 'loading') return
    setState({ status: 'loading', error: null })
    try {
      setState({ db: await dataService.load(), status: 'ready' })
    } catch (e) {
      setState({ status: 'error', error: e instanceof Error ? e.message : 'Failed to load data.' })
    }
  },
  setDb(db: Database) {
    setState({ db })
  },
  signIn(employeeId: ID) {
    try {
      sessionStorage.setItem(SESSION_KEY, employeeId)
    } catch {
      /* ignore */
    }
    setState({ sessionEmployeeId: employeeId })
  },
  adminSignIn() {
    try {
      sessionStorage.setItem(ADMIN_KEY, '1')
    } catch {
      /* ignore */
    }
    setState({ adminSignedIn: true })
  },
  adminSignOut() {
    try {
      sessionStorage.removeItem(ADMIN_KEY)
    } catch {
      /* ignore */
    }
    setState({ adminSignedIn: false })
  },
  signOut() {
    try {
      sessionStorage.removeItem(SESSION_KEY)
    } catch {
      /* ignore */
    }
    setState({ sessionEmployeeId: null })
  },
}

export function useAppState(): AppState {
  return useSyncExternalStore(appStore.subscribe, appStore.getState, appStore.getState)
}

/** Database snapshot. Only call below <DataGate>, where it is guaranteed loaded. */
export function useDb(): Database {
  const { db } = useAppState()
  if (!db) throw new Error('useDb() used before data was loaded')
  return db
}
