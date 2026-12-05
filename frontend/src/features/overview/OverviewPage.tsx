import { useEffect, useState } from 'react'
import {
  getDashboardStats,
  getRepositories,
  getRepositoryAgentRuns,
  getRepositoryAnalyses,
} from '../../api/client'
import Icon from '../../components/Icon'
import type { PageId } from '../workspace/WorkspacePage'
import type {
  AgentRunRead,
  AnalysisRead,
  DashboardStats,
  RepositoryRead,
} from '../../types/api'

interface OverviewPageProps {
  onNavigate: (page: PageId) => void
}

function OverviewPage({ onNavigate }: OverviewPageProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [repositories, setRepositories] = useState<RepositoryRead[]>([])
  const [analyses, setAnalyses] = useState<Record<string, AnalysisRead | undefined>>({})
  const [runs, setRuns] = useState<AgentRunRead[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getDashboardStats(controller.signal), getRepositories({ limit: 25, signal: controller.signal })])
      .then(async ([dashboard, repositoryPage]) => {
        const [analysisPages, runPages] = await Promise.all([
          Promise.all(repositoryPage.items.map((repository) => getRepositoryAnalyses(repository.id, controller.signal))),
          Promise.all(repositoryPage.items.map((repository) => getRepositoryAgentRuns(repository.id, controller.signal))),
        ])
        setStats(dashboard)
        setRepositories(repositoryPage.items)
        setAnalyses(Object.fromEntries(repositoryPage.items.map((repository, index) => [
          repository.id,
          analysisPages[index].items[0],
        ])))
        setRuns(runPages.flatMap((page) => page.items).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5))
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Unable to load workspace data')
      })
    return () => controller.abort()
  }, [])

  return (
    <>
      <div className="page-heading overview-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-pulse" /> LOCAL REPOSITORY WORKSPACE</div>
          <h1>Engineering overview</h1>
          <p>Live repository and analysis data from your local DevPilot API.</p>
        </div>
        <div className="heading-actions">
          <button className="button button-secondary" onClick={() => onNavigate('repositories')} type="button">
            <Icon name="repo" size={16} /> View repositories
          </button>
          <button className="button button-primary" onClick={() => onNavigate('repositories')} type="button">
            <Icon name="plus" size={17} /> Add repository
          </button>
        </div>
      </div>

      <div className="demo-notice">
        <span className="notice-icon"><Icon name="shield-check" size={15} /></span>
        <span><strong>Human-reviewed by design</strong> &mdash; AI output is proposed only. Repository code and generated tests are never executed.</span>
      </div>
      {error && <div className="api-error" role="alert">{error}</div>}

      <section aria-label="Workspace metrics" className="metric-grid">
        <MetricCard icon="repo" label="Repositories" value={stats?.repositories ?? '—'} foot="Registered locally" tone="blue" />
        <MetricCard icon="bug" label="Bug findings" value={stats?.bugs ?? '—'} foot="Static and AI findings" tone="amber" />
        <MetricCard icon="shield" label="Security findings" value={stats?.security_findings ?? '—'} foot="Includes Bandit results" tone="purple" />
        <MetricCard icon="activity" label="Completed analyses" value={stats?.completed_analyses ?? '—'} foot={`${stats?.failed_analyses ?? 0} failed`} tone="green" />
      </section>

      <section className="dashboard-grid">
        <article className="panel repository-panel">
          <div className="panel-heading repository-panel-heading">
            <div><h2>Repositories</h2><p>Registered projects and latest analysis state</p></div>
            <button className="text-link" onClick={() => onNavigate('repositories')} type="button">
              Manage <Icon name="arrow-right" size={14} />
            </button>
          </div>
          <div className="repository-table-wrap">
            <table className="repository-table">
              <thead><tr><th>REPOSITORY</th><th>LAST ANALYSIS</th><th>STATUS</th><th>FINDINGS</th></tr></thead>
              <tbody>
                {repositories.map((repository, index) => {
                  const analysis = analyses[repository.id]
                  return (
                    <tr key={repository.id}>
                      <td><div className="repo-name-cell"><span className={`repo-avatar repo-${['violet', 'cyan', 'orange', 'blue'][index % 4]}`}>{repository.full_name.split('/')[1]?.slice(0, 1) ?? 'R'}</span><span><strong>{repository.full_name}</strong><small><Icon name="git-branch" size={12} /> {repository.default_branch ?? 'default'}</small></span></div></td>
                      <td className="muted-cell">{analysis?.completed_at ? new Date(analysis.completed_at).toLocaleString() : 'Not analyzed'}</td>
                      <td><span className="table-status"><i /> {analysis?.status ?? 'Not analyzed'}</span></td>
                      <td className="muted-cell">{analysis?.summary ?? '—'}</td>
                    </tr>
                  )
                })}
                {repositories.length === 0 && <tr><td className="muted-cell" colSpan={4}>No repositories registered yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </article>
        <article className="panel activity-panel">
          <div className="panel-heading"><div><h2>Recent agent runs</h2><p>Persisted local execution history</p></div></div>
          <div className="activity-list">
            {runs.map((run) => (
              <div className="activity-row" key={run.id}>
                <span className={`activity-icon ${run.status === 'failed' ? 'activity-amber' : 'activity-purple'}`}><Icon name="sparkles" size={15} /></span>
                <div className="activity-copy"><strong>{run.agent_type.replaceAll('_', ' ')}</strong><span>{run.status} · {run.model}</span></div>
                <time>{new Date(run.created_at).toLocaleTimeString()}</time>
              </div>
            ))}
            {runs.length === 0 && <div className="empty-output"><strong>No agent runs yet</strong><p>Choose an analyzed repository to start an AI agent.</p></div>}
          </div>
          <button className="text-link activity-link" onClick={() => onNavigate('agents')} type="button">
            Open agents <Icon name="arrow-right" size={14} />
          </button>
        </article>
      </section>
    </>
  )
}

function MetricCard({
  icon,
  label,
  value,
  foot,
  tone,
}: {
  icon: 'repo' | 'bug' | 'shield' | 'activity'
  label: string
  value: number | string
  foot: string
  tone: 'blue' | 'amber' | 'purple' | 'green'
}) {
  return (
    <article className="metric-card panel">
      <div className="metric-top">
        <span className={`metric-icon metric-${tone}`}><Icon name={icon} size={17} /></span>
        <span className="metric-label">{label}</span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">{foot}</div>
    </article>
  )
}

export default OverviewPage
