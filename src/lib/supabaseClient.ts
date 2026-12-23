

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Supabase .env dəyərləri tapılmadı (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY)'
  )
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    // PKCE axını — Google OAuth üçün təhlükəsiz və etibarlı standart.
    // googleAuth.ts signInWithOAuth bu axınla işləyir: callback URL-də
    // ?code= gəlir, client localStorage-dəki verifier ilə session yaradır.
    flowType: 'pkce',
    // Sessiya localStorage-da saxlanılır və token avtomatik yenilənir
    persistSession: true,
    autoRefreshToken: true,
    // OAuth / recovery qayıdışında URL-dən sessioni aşkarla
    detectSessionInUrl: true,
  },
})
