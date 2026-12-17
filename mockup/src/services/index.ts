import { createMockDataService } from './mockDataService'
import { createSupabaseDataService } from './supabaseDataService'
import type { DataService } from './types'

export const dataSource = import.meta.env.VITE_DATA_SOURCE === 'supabase' ? 'supabase' : 'mock'

export const dataService: DataService =
  dataSource === 'supabase' ? createSupabaseDataService() : createMockDataService()

export type * from './types'
