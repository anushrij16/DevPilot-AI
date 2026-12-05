export interface HealthResponse {
  status: string
  service: string
}

export interface RepositoryCreate {
  github_url: string
}

export interface RepositoryRead {
  id: string
  full_name: string
  github_url: string
  default_branch: string | null
  created_at: string
}

export interface Page<T> {
  items: T[]
  next_cursor: string | null
}

export type AnalysisStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface AnalysisCreate {
  commit_sha?: string
}

export interface AnalysisRead {
  id: string
  repository_id: string
  status: AnalysisStatus
  commit_sha: string | null
  summary: string | null
  started_at: string | null
  completed_at: string | null
}

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info'

export interface FindingRead {
  id: string
  analysis_id: string
  title: string
  description: string
  category: string
  severity: FindingSeverity
  file_path: string | null
  line_start: number | null
  line_end: number | null
  confidence: number | null
  fingerprint: string
}

export type CodeChangeStatus = 'proposed' | 'accepted' | 'rejected' | 'applied'

export interface CodeChangeRead {
  id: string
  finding_id: string
  patch: string
  status: CodeChangeStatus
  created_at: string
}

export interface ChangeReview {
  decision: 'accepted' | 'rejected'
}

export interface DashboardStats {
  repositories: number
  analyses: number
  completed_analyses: number
  failed_analyses: number
  findings: number
  bugs: number
  security_findings: number
  critical_findings: number
  high_findings: number
}

export interface DashboardRepository {
  repository: RepositoryRead
  latest_analysis: AnalysisRead | null
}

export interface DashboardOverview {
  stats: DashboardStats
  repositories: DashboardRepository[]
  recent_agent_runs: AgentRunRead[]
}

export interface FileTreeNode {
  path: string
  type: 'file' | 'directory'
  size_bytes?: number
}

export interface FilePreview {
  path: string
  content: string
  size_bytes: number
}

export type AIProviderName = 'openai' | 'gemini'

export interface AIConfiguration {
  provider: AIProviderName
  model: string
  providers: Record<AIProviderName, boolean>
}

export type AgentType =
  | 'repository_understanding'
  | 'bug_detection'
  | 'code_fixing'
  | 'security_analysis'
  | 'test_generation'
  | 'code_optimization'
  | 'documentation'
  | 'repository_chat'

export interface AgentDescriptor {
  id: AgentType
  name: string
  description: string
}

export interface AIFinding {
  title: string
  description: string
  category: string
  severity: FindingSeverity
  file_path: string | null
  line_start: number | null
  line_end: number | null
  confidence: number
}

export interface GeneratedTest {
  file_path: string
  content: string
}

export interface AIOutput {
  summary: string
  findings: AIFinding[]
  unified_diff: string | null
  tests: GeneratedTest[]
  documentation: string | null
  recommendations: string[]
  answer: string | null
}

export type AgentRunStatus = 'queued' | 'running' | 'completed' | 'failed'

export interface AgentRunRead {
  id: string
  repository_id: string
  analysis_id: string | null
  finding_id: string | null
  code_change_id: string | null
  agent_type: AgentType
  status: AgentRunStatus
  prompt: string
  result: AIOutput | null
  error: string | null
  provider: AIProviderName
  model: string
  duration_ms: number | null
  prompt_tokens: number | null
  completion_tokens: number | null
  created_at: string
  started_at: string | null
  completed_at: string | null
}

export interface AgentRunCreate {
  agent_type: AgentType
  prompt?: string
  analysis_id?: string
  finding_id?: string
  selected_paths?: string[]
  token_budget?: number
}

export interface TestArtifactRead {
  id: string
  analysis_id: string
  file_path: string
  content: string
  created_at: string
}

export interface PullRequestDraftRead {
  id: string
  change_id: string
  title: string
  body: string
  base_branch: string
  status: string
  created_at: string
  approved_at: string | null
}
