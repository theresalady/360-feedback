import { createMockDataService } from './mockDataService'
import { createSupabaseDataService } from './supabaseDataService'
import type { DataService } from './types'

export const defaultDataSource = import.meta.env.VITE_DATA_SOURCE === 'supabase' ? 'supabase' : 'mock'
const DEMO_SESSION_KEY = 'feedback360:demo'
const mockService = createMockDataService()
const supabaseService = createSupabaseDataService()
export const publicFeedbackService = defaultDataSource === 'mock' ? mockService : supabaseService

function readDemoSession() {
  try {
    return sessionStorage.getItem(DEMO_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

export let dataSource = readDemoSession() ? 'mock' : defaultDataSource
export let dataService: DataService = dataSource === 'mock' ? mockService : supabaseService

export function setDemoSession(active: boolean) {
  try {
    if (active) sessionStorage.setItem(DEMO_SESSION_KEY, '1')
    else sessionStorage.removeItem(DEMO_SESSION_KEY)
  } catch {
    // The demo still works in memory when session storage is unavailable.
  }
  dataSource = active ? 'mock' : defaultDataSource
  dataService = dataSource === 'mock' ? mockService : supabaseService
}

export type * from './types'
