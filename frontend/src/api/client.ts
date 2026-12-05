import type {
  AIConfiguration,
  AIProviderName,
  AgentDescriptor,
  AgentRunCreate,
  AgentRunRead,
  AnalysisCreate,
  AnalysisRead,
  ChangeReview,
  CodeChangeRead,
  DashboardOverview,
  DashboardStats,
  FilePreview,
  FileTreeNode,
  FindingRead,
  HealthResponse,
  Page,
  PullRequestDraftRead,
  RepositoryCreate,
  RepositoryRead,
  TestArtifactRead,
} from '../types/api'

const apiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL
    ?? `${window.location.protocol}//${window.location.hostname}:8000/api/v1`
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
        'detail' in body
      ) {
        const value = body.detail
        detail = typeof value === 'string' ? value : JSON.stringify(value)
      }
    } catch (error: unknown) {
      if (!(error instanceof SyntaxError)) throw error
    }
    throw new Error(detail)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

function queryString(values: Record<string, string | undefined>): string {
  const query = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => {
    if (value) query.set(key, value)
  })
  return query.size ? `?${query.toString()}` : ''
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('/health', { signal })
}

export function getDashboardStats(signal?: AbortSignal): Promise<DashboardStats> {
  return request<DashboardStats>('/dashboard/stats', { signal })
}

export function getDashboardOverview(signal?: AbortSignal): Promise<DashboardOverview> {
  return request<DashboardOverview>('/dashboard/overview', { signal })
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

export function deleteRepository(repositoryId: string): Promise<void> {
  return request<void>(`/repositories/${encodeURIComponent(repositoryId)}`, {
    method: 'DELETE',
  })
}

export function getRepositories(
  options: { limit?: number; cursor?: string; signal?: AbortSignal } = {},
): Promise<Page<RepositoryRead>> {
  return request<Page<RepositoryRead>>(
    `/repositories${queryString({
      limit: options.limit === undefined ? undefined : String(options.limit),
      cursor: options.cursor,
    })}`,
    { signal: options.signal },
  )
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

export function getRepositoryAnalyses(
  repositoryId: string,
  signal?: AbortSignal,
): Promise<Page<AnalysisRead>> {
  return request<Page<AnalysisRead>>(
    `/repositories/${encodeURIComponent(repositoryId)}/analyses`,
    { signal },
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
  return request<Page<FindingRead>>(
    `/analyses/${encodeURIComponent(analysisId)}/findings${queryString({
      limit: options.limit === undefined ? undefined : String(options.limit),
      cursor: options.cursor,
    })}`,
    { signal: options.signal },
  )
}

export function getRepositoryTree(
  repositoryId: string,
  signal?: AbortSignal,
): Promise<FileTreeNode[]> {
  return request<FileTreeNode[]>(
    `/repositories/${encodeURIComponent(repositoryId)}/tree`,
    { signal },
  )
}

export function getRepositoryFile(
  repositoryId: string,
  path: string,
  signal?: AbortSignal,
): Promise<FilePreview> {
  return request<FilePreview>(
    `/repositories/${encodeURIComponent(repositoryId)}/file${queryString({ path })}`,
    { signal },
  )
}

export function getAIConfiguration(signal?: AbortSignal): Promise<AIConfiguration> {
  return request<AIConfiguration>('/ai/config', { signal })
}

export function updateAIConfiguration(
  provider: AIProviderName,
  model: string,
): Promise<AIConfiguration> {
  return request<AIConfiguration>('/ai/config', {
    method: 'PUT',
    body: JSON.stringify({ provider, model }),
  })
}

export function getAgents(signal?: AbortSignal): Promise<AgentDescriptor[]> {
  return request<AgentDescriptor[]>('/agents', { signal })
}

export function createAgentRun(
  repositoryId: string,
  input: AgentRunCreate,
): Promise<AgentRunRead> {
  return request<AgentRunRead>(
    `/repositories/${encodeURIComponent(repositoryId)}/agent-runs`,
    { method: 'POST', body: JSON.stringify(input) },
  )
}

export function getAgentRun(runId: string): Promise<AgentRunRead> {
  return request<AgentRunRead>(`/agent-runs/${encodeURIComponent(runId)}`)
}

export function getRepositoryAgentRuns(
  repositoryId: string,
  signal?: AbortSignal,
): Promise<Page<AgentRunRead>> {
  return request<Page<AgentRunRead>>(
    `/repositories/${encodeURIComponent(repositoryId)}/agent-runs`,
    { signal },
  )
}

export function getTestArtifacts(
  analysisId: string,
  signal?: AbortSignal,
): Promise<TestArtifactRead[]> {
  return request<TestArtifactRead[]>(
    `/analyses/${encodeURIComponent(analysisId)}/tests`,
    { signal },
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
): Promise<CodeChangeRead> {
  return request<CodeChangeRead>(
    `/changes/${encodeURIComponent(changeId)}/review`,
    { method: 'POST', body: JSON.stringify(review) },
  )
}

export function getRepositoryChanges(
  repositoryId: string,
  signal?: AbortSignal,
): Promise<Page<CodeChangeRead>> {
  return request<Page<CodeChangeRead>>(
    `/repositories/${encodeURIComponent(repositoryId)}/changes`,
    { signal },
  )
}

export function getPullRequestDrafts(
  repositoryId: string,
  signal?: AbortSignal,
): Promise<PullRequestDraftRead[]> {
  return request<PullRequestDraftRead[]>(
    `/repositories/${encodeURIComponent(repositoryId)}/pull-request-drafts`,
    { signal },
  )
}

export function createPullRequestDraft(
  changeId: string,
  input: { title: string; body: string; base_branch: string },
): Promise<PullRequestDraftRead> {
  return request<PullRequestDraftRead>(
    `/changes/${encodeURIComponent(changeId)}/pull-request-drafts`,
    { method: 'POST', body: JSON.stringify(input) },
  )
}

export function approvePullRequestDraft(
  draftId: string,
): Promise<PullRequestDraftRead> {
  return request<PullRequestDraftRead>(
    `/pull-request-drafts/${encodeURIComponent(draftId)}/approve`,
    { method: 'POST', body: JSON.stringify({ confirm: true }) },
  )
}
