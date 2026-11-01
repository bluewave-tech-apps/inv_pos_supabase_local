import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'http://localhost:8001'
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_KEY ||
  'sb_publishable_9wvcGx0aYDRzN7cHKDBVFx_TNYxDAXp'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
})

export default supabase
