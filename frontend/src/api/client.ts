import type {
  AnalysisCreate,
  AnalysisRead,
  ChangeReview,
  CodeChangeRead,
  FindingRead,
  HealthResponse,
  Page,
  RepositoryCreate,
  RepositoryRead,
} from '../types/api'

const apiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'
).replace(/\/+$/, '')

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  if (!response.ok) {
    let detail = `API returned HTTP ${response.status}`
    try {
      const body: unknown = await response.json()
      if (
        typeof body === 'object' &&
        body !== null &&
        'detail' in body &&
        typeof body.detail === 'string'
      ) {
        detail = body.detail
      }
    } catch (error: unknown) {
      if (!(error instanceof SyntaxError)) throw error
    }
    throw new Error(detail)
  }
  const body: unknown = await response.json()
  return body as T
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('/health', { signal })
}

export function createRepository(
  input: RepositoryCreate,
  signal?: AbortSignal,
): Promise<RepositoryRead> {
  return request<RepositoryRead>('/repositories', {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  })
}

export function getRepositories(
  options: { limit?: number; cursor?: string; signal?: AbortSignal } = {},
): Promise<Page<RepositoryRead>> {
  const query = new URLSearchParams()
  if (options.limit !== undefined) query.set('limit', String(options.limit))
  if (options.cursor) query.set('cursor', options.cursor)
  const suffix = query.size > 0 ? `?${query.toString()}` : ''
  return request<Page<RepositoryRead>>(`/repositories${suffix}`, {
    signal: options.signal,
  })
}

export function createAnalysis(
  repositoryId: string,
  input: AnalysisCreate = {},
  signal?: AbortSignal,
): Promise<AnalysisRead> {
  return request<AnalysisRead>(
    `/repositories/${encodeURIComponent(repositoryId)}/analyses`,
    { method: 'POST', body: JSON.stringify(input), signal },
  )
}

export function getAnalysis(
  analysisId: string,
  signal?: AbortSignal,
): Promise<AnalysisRead> {
  return request<AnalysisRead>(`/analyses/${encodeURIComponent(analysisId)}`, {
    signal,
  })
}

export function getFindings(
  analysisId: string,
  options: { limit?: number; cursor?: string; signal?: AbortSignal } = {},
): Promise<Page<FindingRead>> {
  const query = new URLSearchParams()
  if (options.limit !== undefined) query.set('limit', String(options.limit))
  if (options.cursor) query.set('cursor', options.cursor)
  const suffix = query.size > 0 ? `?${query.toString()}` : ''
  return request<Page<FindingRead>>(
    `/analyses/${encodeURIComponent(analysisId)}/findings${suffix}`,
    { signal: options.signal },
  )
}

export function requestCodeChange(
  findingId: string,
  signal?: AbortSignal,
): Promise<CodeChangeRead> {
  return request<CodeChangeRead>(
    `/findings/${encodeURIComponent(findingId)}/changes`,
    { method: 'POST', signal },
  )
}

export function reviewCodeChange(
  changeId: string,
  review: ChangeReview,
  signal?: AbortSignal,
): Promise<CodeChangeRead> {
  return request<CodeChangeRead>(
    `/changes/${encodeURIComponent(changeId)}/review`,
    { method: 'POST', body: JSON.stringify(review), signal },
  )
}
