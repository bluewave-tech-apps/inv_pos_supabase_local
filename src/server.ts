import {
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { createServerEntry } from '@tanstack/react-start/server-entry'
import { applySecurityHeaders } from '@/lib/security/headers'

const handler = createStartHandler(defaultStreamHandler)

export default createServerEntry({
  async fetch(request, opts) {
    const response = await handler(request, opts)
    applySecurityHeaders(response.headers)
    return response
  },
})
