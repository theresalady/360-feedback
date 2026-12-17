import type { SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null
const url = import.meta.env.VITE_SUPABASE_URL
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = () => Boolean(url && publicKey)

export async function getSupabaseClient(): Promise<SupabaseClient> {
  if (client) return client
  if (!url || !publicKey) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to configure Supabase.')
  }
  const { createClient } = await import('@supabase/supabase-js')
  client = createClient(url, publicKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
  return client
}
