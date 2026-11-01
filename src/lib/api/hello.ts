import { supabase } from '../supabase/client'

export interface HelloResponse {
  message: string
  status: string
  method: string
  timestamp: string
  project: string
}

export interface HelloParams {
  name?: string
}

/**
 * Invoke the hello edge function using Supabase client
 *
 * @param params Optional parameters including recipient name
 * @returns HelloResponse payload
 */
export async function invokeHelloEdgeFunction(params?: HelloParams): Promise<HelloResponse> {
  const { data, error } = await supabase.functions.invoke<HelloResponse>('hello', {
    body: params,
    method: 'POST',
  })

  if (error) {
    throw new Error(`Failed to invoke hello edge function: ${error.message}`)
  }

  if (!data) {
    throw new Error('No data received from hello edge function')
  }

  return data
}

