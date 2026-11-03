import { createBrowserClient } from '@supabase/ssr'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'http://localhost:8001'
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_KEY ||
  'sb_publishable_9wvcGx0aYDRzN7cHKDBVFx_TNYxDAXp'

export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey, {
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
})

export default supabase
