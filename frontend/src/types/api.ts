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
