import type { HealthResponse } from '../types/api'

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

export async function getHealth(signal: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${apiBaseUrl}/health`, { signal })
  if (!response.ok) {
    throw new Error(`API returned HTTP ${response.status}`)
  }
  return response.json() as Promise<HealthResponse>
}
