// Supabase Edge Function: verify-turnstile
// Cloudflare Turnstile token-ini SERVER tərəfdə yoxlayır.
//
// TƏHLÜKƏSİZLİK:
//   - Secret key YALNIZ burada (Deno.env.get('TURNSTILE_SECRET_KEY'))
//   - Frontend-də heç vaxt görünmür, bundle-a düşmür
//   - verify_jwt = false — qeydiyyat ANON sessiyada baş verir, JWT yoxdur
//
// Deploy:
//   supabase functions deploy verify-turnstile --no-verify-jwt
//   supabase secrets set TURNSTILE_SECRET_KEY=<secret>
//
// Curl yoxlaması:
//   curl -X POST https://zahacxbgfvvljaapapmw.supabase.co/functions/v1/verify-turnstile \
//     -H 'Content-Type: application/json' -d '{"token":"<tok>"}'
//
// Cavab: { "success": true } | { "success": false, "error": "..." }

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface SiteverifyResponse {
  success: boolean
  'error-codes'?: string[]
  challenge_ts?: string
  hostname?: string
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS })
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ success: false, error: 'method_not_allowed' }),
      { status: 405, headers: { ...CORS, 'Content-Type': 'application/json' } },
    )
  }

  let token: string | undefined
  try {
    const body = await req.json()
    token = typeof body?.token === 'string' ? body.token : undefined
  } catch {
    return new Response(
      JSON.stringify({ success: false, error: 'invalid_body' }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } },
    )
  }

  if (!token) {
    return new Response(
      JSON.stringify({ success: false, error: 'missing_token' }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } },
    )
  }

  const secret = Deno.env.get('TURNSTILE_SECRET_KEY')
  if (!secret) {
    // Secret konfiqurasiya edilməyibsə — təhlükəsizlik səssizcə DEAKTİV
    // edilmir: konfiqurasiya xətası kimi qeydə alınır (503).
    console.error('verify-turnstile: TURNSTILE_SECRET_KEY is not set')
    return new Response(
      JSON.stringify({ success: false, error: 'server_not_configured' }),
      { status: 503, headers: { ...CORS, 'Content-Type': 'application/json' } },
    )
  }

  try {
    const form = new FormData()
    form.append('secret', secret)
    form.append('response', token)
    form.append('remoteip', req.headers.get('x-forwarded-for') ?? '')

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    })

    if (!res.ok) {
      return new Response(
        JSON.stringify({ success: false, error: 'siteverify_unavailable' }),
        { status: 502, headers: { ...CORS, 'Content-Type': 'application/json' } },
      )
    }

    const data: SiteverifyResponse = await res.json()
    return new Response(JSON.stringify({ success: data.success === true }), {
      status: 200,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    })
  } catch {
    return new Response(
      JSON.stringify({ success: false, error: 'verification_error' }),
      { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } },
    )
  }
})
