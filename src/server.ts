import {
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { createServerEntry } from '@tanstack/react-start/server-entry'
import { applyPwaCacheHeaders, applySecurityHeaders } from '@/lib/security/headers'

const handler = createStartHandler(defaultStreamHandler)

export default createServerEntry({
  async fetch(request, opts) {
    const response = await handler(request, opts)
    const pathname = new URL(request.url).pathname
    applySecurityHeaders(response.headers)
    applyPwaCacheHeaders(pathname, response.headers)
    return response
  },
})
