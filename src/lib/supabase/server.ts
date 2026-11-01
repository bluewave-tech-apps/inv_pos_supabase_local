import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  process.env.VITE_SUPABASE_URL || 'http://localhost:8001'
const supabaseAnonKey =
  process.env.VITE_SUPABASE_KEY ||
  'sb_publishable_9wvcGx0aYDRzN7cHKDBVFx_TNYxDAXp'

export function createServerSupabaseClient() {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}
