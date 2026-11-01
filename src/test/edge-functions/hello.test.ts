import { describe, it, expect } from 'vitest'

describe('Supabase Edge Function: hello', () => {
  const edgeFunctionUrl = 'http://localhost:8001/functions/v1/hello'

  it('responds with 200 OK and default greeting on GET request', async () => {
    const res = await fetch(edgeFunctionUrl)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json).toMatchObject({
      message: 'Hello World!',
      status: 'ok',
      method: 'GET',
      project: 'inventory-pos-local',
    })
    expect(typeof json.timestamp).toBe('string')
  })

  it('greets using query parameter on GET request', async () => {
    const res = await fetch(`${edgeFunctionUrl}?name=Tester`)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.message).toBe('Hello Tester!')
  })

  it('greets using JSON body on POST request', async () => {
    const res = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'InventoryManager' }),
    })

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.message).toBe('Hello InventoryManager!')
    expect(json.method).toBe('POST')
  })

  it('handles CORS OPTIONS preflight correctly', async () => {
    const res = await fetch(edgeFunctionUrl, {
      method: 'OPTIONS',
    })

    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('access-control-allow-methods')).toContain('GET')
  })

  it('can be invoked via invokeHelloEdgeFunction SDK wrapper', async () => {
    const { invokeHelloEdgeFunction } = await import('../../lib/api/hello')
    const result = await invokeHelloEdgeFunction({ name: 'ClientSDK' })
    expect(result).toMatchObject({
      message: 'Hello ClientSDK!',
      status: 'ok',
      method: 'POST',
      project: 'inventory-pos-local',
    })
  })
})
