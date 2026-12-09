// "Delete all my data": removes every per-learner row, then the sign-in account
// (which cascades the identity mapping). Runs with the service role; the caller is
// identified only from their own JWT.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors })

  const url = Deno.env.get('SUPABASE_URL')!
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: who, error: whoErr } = await admin.auth.getUser(jwt)
  if (whoErr || !who.user) return new Response('Unauthorized', { status: 401, headers: cors })

  const { error: delErr } = await admin.rpc('delete_learner_by_auth', { uid: who.user.id })
  if (delErr) return new Response(delErr.message, { status: 500, headers: cors })
  // TODO(milestone 3): delete personal audio in R2 and send the confirmation email before erasing the address.
  await admin.auth.admin.signOut(jwt, 'global').catch(() => {})
  const { error: userErr } = await admin.auth.admin.deleteUser(who.user.id)
  if (userErr) return new Response(userErr.message, { status: 500, headers: cors })
  return new Response(JSON.stringify({ deleted: true }), { headers: { ...cors, 'Content-Type': 'application/json' } })
})
