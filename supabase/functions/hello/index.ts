const allowedOrigin = Deno.env.get('APP_URL') || 'https://localhost'

const corsHeaders = {
  'Access-Control-Allow-Origin': allowedOrigin,
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const url = new URL(req.url)
    let name = url.searchParams.get('name')

    // If POST or PUT, parse JSON body if provided
    if (req.method === 'POST' || req.method === 'PUT') {
      try {
        const body = await req.json()
        if (body && typeof body.name === 'string' && body.name.trim().length > 0) {
          name = body.name.trim()
        }
      } catch {
        // Body was empty or not JSON, continue with query parameter
      }
    }

    const greetingTarget = name && name.trim().length > 0 ? name.trim() : 'World'

    const payload = {
      message: `Hello ${greetingTarget}!`,
      status: 'ok',
      method: req.method,
      timestamp: new Date().toISOString(),
      project: 'inventory-pos-local',
    }

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
      },
    })
  } catch (error) {
    return new Response(
      JSON.stringify({
        status: 'error',
        message: error instanceof Error ? error.message : String(error),
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    )
  }
})

