import { createFileRoute } from '@tanstack/react-router'
import { defaultSecurityHeaders } from '@/lib/security/headers'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        const payload = {
          status: 'UP',
          service: 'inv-pos-supabase-local',
          timestamp: new Date().toISOString(),
          environment: process.env.NODE_ENV || 'development',
          supabaseUrl:
            process.env.VITE_SUPABASE_URL || 'http://localhost:8001',
          postgresConfig: 'pooler-6543-direct-5433',
        }

        return new Response(JSON.stringify(payload, null, 2), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ...defaultSecurityHeaders,
          },
        })
      },
    },
  },
})
