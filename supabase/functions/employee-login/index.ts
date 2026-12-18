// Direct employee sign-in: an active employee email gets a session without any inbox step.
// WARNING: no ownership check on the email. Anyone who knows an employee's email can sign in as them.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'METHOD_NOT_ALLOWED' })

  const { email: raw } = await req.json().catch(() => ({}))
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!email) return reply(400, { error: 'EMAIL_REQUIRED' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: employee, error: lookupError } = await admin
    .from('employees').select('id').ilike('email', email).eq('status', 'active').maybeSingle()
  if (lookupError) return reply(500, { error: lookupError.message })
  if (!employee) return reply(404, { error: 'NOT_REGISTERED' })

  // Create the Auth user on first sign-in; an existing user is fine.
  const { error: createError } = await admin.auth.admin.createUser({ email, email_confirm: true })
  if (createError && createError.status !== 422) return reply(500, { error: createError.message })

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (linkError || !link.user) return reply(500, { error: linkError?.message ?? 'LINK_FAILED' })

  // Never hand out HR accounts through this path.
  const { data: hr } = await admin.from('hr_users').select('auth_user_id').eq('auth_user_id', link.user.id).maybeSingle()
  if (hr) return reply(403, { error: 'NOT_REGISTERED' })

  return reply(200, { token_hash: link.properties.hashed_token })
})
