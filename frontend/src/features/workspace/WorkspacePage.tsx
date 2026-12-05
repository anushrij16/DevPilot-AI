import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  approvePullRequestDraft,
  createAgentRun,
  createAnalysis,
  createPullRequestDraft,
  createRepository,
  getAIConfiguration,
  getAgents,
  getAnalysis,
  getAgentRun,
  getFindings,
  getPullRequestDrafts,
  getRepositories,
  getRepositoryAgentRuns,
  getRepositoryAnalyses,
  getRepositoryChanges,
  getRepositoryFile,
  getRepositoryTree,
  getTestArtifacts,
  reviewCodeChange,
  updateAIConfiguration,
} from '../../api/client'
import Icon from '../../components/Icon'
import type {
  AIConfiguration,
  AgentDescriptor,
  AgentRunCreate,
  AgentRunRead,
  AgentType,
  AnalysisRead,
  CodeChangeRead,
  FilePreview,
  FileTreeNode,
  FindingRead,
  PullRequestDraftRead,
  RepositoryRead,
  TestArtifactRead,
} from '../../types/api'

export type PageId =
  | 'overview'
  | 'repositories'
  | 'explorer'
  | 'bugs'
  | 'security'
  | 'fixes'
  | 'testing'
  | 'agents'
  | 'documentation'
  | 'pull-requests'
  | 'settings'

interface WorkspacePageProps {
  page: Exclude<PageId, 'overview'>
  onNavigate: (page: PageId) => void
}

const pageCopy: Record<Exclude<PageId, 'overview'>, { title: string; eyebrow: string; description: string }> = {
  repositories: { title: 'Repositories', eyebrow: 'LOCAL WORKSPACE', description: 'Register GitHub repositories and inspect their real analysis lifecycle.' },
  explorer: { title: 'Repository explorer', eyebrow: 'SOURCE CODE', description: 'Browse files and inspect bounded source previews from the selected analysis.' },
  bugs: { title: 'Bug detector', eyebrow: 'CODE QUALITY', description: 'Review static and AI-generated findings tied to the selected analysis.' },
  security: { title: 'Security scanner', eyebrow: 'APPLICATION SECURITY', description: 'Review Bandit findings and AI security explanations.' },
  fixes: { title: 'Code fixer', eyebrow: 'HUMAN REVIEW', description: 'Generate, inspect, and accept or reject an unapplied patch proposal.' },
  testing: { title: 'Testing', eyebrow: 'TEST PROPOSALS', description: 'Generate and inspect Pytest files. DevPilot does not execute them.' },
  agents: { title: 'AI agents', eyebrow: 'AGENT ORCHESTRATION', description: 'Run repository-aware agents and review persisted execution status and usage.' },
  documentation: { title: 'Documentation', eyebrow: 'KNOWLEDGE BASE', description: 'Generate repository-specific documentation from selected repository context.' },
  'pull-requests': { title: 'Pull requests', eyebrow: 'LOCAL PREPARATION', description: 'Prepare and explicitly approve local PR drafts. Publishing to GitHub is unavailable.' },
  settings: { title: 'Settings', eyebrow: 'AI PROVIDER', description: 'Choose a server-configured AI provider and model. API credentials never leave the backend.' },
}

function WorkspacePage({ page, onNavigate }: WorkspacePageProps) {
  const [repositories, setRepositories] = useState<RepositoryRead[]>([])
  const [repositoriesLoading, setRepositoriesLoading] = useState(true)
  const [repositoryId, setRepositoryId] = useState('')
  const repository = repositories.find((item) => item.id === repositoryId)
  const [analysis, setAnalysis] = useState<AnalysisRead | null>(null)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [findingsLoading, setFindingsLoading] = useState(false)
  const [findings, setFindings] = useState<FindingRead[]>([])
  const [tree, setTree] = useState<FileTreeNode[]>([])
  const [filePreview, setFilePreview] = useState<FilePreview | null>(null)
  const [runs, setRuns] = useState<AgentRunRead[]>([])
  const [activeRun, setActiveRun] = useState<AgentRunRead | null>(null)
  const [agents, setAgents] = useState<AgentDescriptor[]>([])
  const [aiConfiguration, setAIConfiguration] = useState<AIConfiguration | null>(null)
  const [testArtifacts, setTestArtifacts] = useState<TestArtifactRead[]>([])
  const [changes, setChanges] = useState<CodeChangeRead[]>([])
  const [drafts, setDrafts] = useState<PullRequestDraftRead[]>([])
  const [selectedFile, setSelectedFile] = useState('')
  const [selectedFinding, setSelectedFinding] = useState('')
  const [selectedAgent, setSelectedAgent] = useState<AgentType>('repository_understanding')
  const [selectedPaths, setSelectedPaths] = useState<string[]>([])
  const [prompt, setPrompt] = useState('')
  const [repositoryUrl, setRepositoryUrl] = useState('')
  const [modelInput, setModelInput] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const handleLoadError = (cause: unknown) => {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) showError(cause, setError)
    }
    getRepositories({ limit: 100, signal: controller.signal })
      .then((repositoryPage) => {
        setRepositories(repositoryPage.items)
        setRepositoryId((current) => current || repositoryPage.items[0]?.id || '')
      })
      .catch(handleLoadError)
      .finally(() => {
        if (!controller.signal.aborted) setRepositoriesLoading(false)
      })
    getAgents(controller.signal)
      .then(setAgents)
      .catch(handleLoadError)
    getAIConfiguration(controller.signal)
      .then((config) => {
        setAIConfiguration(config)
        setModelInput(config.model)
      })
      .catch(handleLoadError)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    setActiveRun(null)
    setSelectedFinding('')
    setSelectedPaths([])
    setSelectedFile('')
    if (!repositoryId) {
      setAnalysis(null)
      setAnalysisLoading(false)
      setFindingsLoading(false)
      setFindings([])
      setTree([])
      setRuns([])
      setChanges([])
      setDrafts([])
      return
    }
    const controller = new AbortController()
    setAnalysis(null)
    setAnalysisLoading(true)
    setFindingsLoading(false)
    setFindings([])
    setTree([])
    Promise.all([
      getRepositoryAnalyses(repositoryId, controller.signal),
      getRepositoryTree(repositoryId, controller.signal),
      getRepositoryAgentRuns(repositoryId, controller.signal),
      getRepositoryChanges(repositoryId, controller.signal),
      getPullRequestDrafts(repositoryId, controller.signal),
    ])
      .then(([analysisPage, fileTree, runPage, changePage, draftList]) => {
        const latestAnalysis = analysisPage.items[0] ?? null
        setAnalysis(latestAnalysis)
        setFindingsLoading(latestAnalysis?.status === 'completed')
        setTree(fileTree)
        setRuns(runPage.items)
        setChanges(changePage.items)
        setDrafts(draftList)
      })
      .catch((cause: unknown) => {
        if (!(cause instanceof DOMException && cause.name === 'AbortError')) showError(cause, setError)
      })
      .finally(() => {
        if (!controller.signal.aborted) setAnalysisLoading(false)
      })
    return () => controller.abort()
  }, [repositoryId])

  useEffect(() => {
    if (!analysis || analysis.status !== 'completed') {
      setFindingsLoading(false)
      setFindings([])
      setTestArtifacts([])
      return
    }
    const controller = new AbortController()
    setFindingsLoading(true)
    Promise.all([
      getFindings(analysis.id, { limit: 100, signal: controller.signal }),
      getTestArtifacts(analysis.id, controller.signal),
      repositoryId ? getRepositoryTree(repositoryId, controller.signal) : Promise.resolve([]),
    ])
      .then(([findingPage, artifacts, fileTree]) => {
        setFindings(findingPage.items)
        setTestArtifacts(artifacts)
        setTree(fileTree)
      })
      .catch((cause: unknown) => {
        if (!(cause instanceof DOMException && cause.name === 'AbortError')) showError(cause, setError)
      })
      .finally(() => {
        if (!controller.signal.aborted) setFindingsLoading(false)
      })
    return () => controller.abort()
  }, [analysis?.id, analysis?.status, repositoryId])

  useEffect(() => {
    if (!analysis || !['queued', 'running'].includes(analysis.status)) return
    const timer = window.setInterval(() => {
      getAnalysis(analysis.id)
        .then(setAnalysis)
        .catch((cause: unknown) => showError(cause, setError))
    }, 1200)
    return () => window.clearInterval(timer)
  }, [analysis?.id, analysis?.status])

  useEffect(() => {
    if (!activeRun || !['queued', 'running'].includes(activeRun.status)) return
    const timer = window.setInterval(() => {
      getAgentRun(activeRun.id)
        .then((updated) => {
          setActiveRun(updated)
          setRuns((current) => [updated, ...current.filter((run) => run.id !== updated.id)])
          if (updated.status === 'completed') refreshAgentArtifacts(updated)
        })
        .catch((cause: unknown) => showError(cause, setError))
    }, 1200)
    return () => window.clearInterval(timer)
  }, [activeRun?.id, activeRun?.status])

  function refreshAgentArtifacts(run: AgentRunRead) {
    if (!run.analysis_id) return
    Promise.all([
      getFindings(run.analysis_id, { limit: 100 }),
      getTestArtifacts(run.analysis_id),
    ])
      .then(([findingPage, artifacts]) => {
        setFindings(findingPage.items)
        setTestArtifacts(artifacts)
        if (!repositoryId) return
        return Promise.all([
          getRepositoryChanges(repositoryId),
          getRepositoryAgentRuns(repositoryId),
        ]).then(([changePage, runPage]) => {
          setChanges(changePage.items)
          setRuns(runPage.items)
        })
      })
      .catch((cause: unknown) => showError(cause, setError))
  }

  async function handleRegisterRepository(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const created = await createRepository({ github_url: repositoryUrl.trim() })
      setRepositories((current) => [created, ...current])
      setRepositoryId(created.id)
      setRepositoryUrl('')
      setNotice(`${created.full_name} registered. Start an analysis to inspect its source.`)
    } catch (cause: unknown) {
      showError(cause, setError)
    } finally {
      setBusy(false)
    }
  }

  async function handleStartAnalysis() {
    if (!repository) return
    setBusy(true)
    setError('')
    try {
      const created = await createAnalysis(repository.id)
      setAnalysis(created)
      setNotice('Repository analysis queued. The backend performs static inspection only.')
    } catch (cause: unknown) {
      showError(cause, setError)
    } finally {
      setBusy(false)
    }
  }

  async function handleRunAgent(
    agentType: AgentType,
    customPrompt = prompt,
    findingId?: string,
  ) {
    if (!repository) {
      setError('Register or select a repository first.')
      return
    }
    setSelectedAgent(agentType)
    setBusy(true)
    setError('')
    try {
      const request: AgentRunCreate = {
        agent_type: agentType,
        prompt: customPrompt.trim() || undefined,
        analysis_id: analysis?.id,
        finding_id: findingId,
        selected_paths: selectedPaths,
      }
      const created = await createAgentRun(repository.id, request)
      setActiveRun(created)
      setRuns((current) => [created, ...current.filter((run) => run.id !== created.id)])
      setNotice(`${agents.find((agent) => agent.id === agentType)?.name ?? 'Agent'} queued.`)
      if (agentType === 'repository_chat') setPrompt('')
    } catch (cause: unknown) {
      showError(cause, setError)
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveAIConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!aiConfiguration) return
    setBusy(true)
    setError('')
    try {
      const updated = await updateAIConfiguration(aiConfiguration.provider, modelInput.trim())
      setAIConfiguration(updated)
      setNotice(`Using ${updated.provider} / ${updated.model}. Credentials remain server-side.`)
    } catch (cause: unknown) {
      showError(cause, setError)
    } finally {
      setBusy(false)
    }
  }

  async function handleChangeReview(changeId: string, decision: 'accepted' | 'rejected') {
    setBusy(true)
    setError('')
    try {
      const updated = await reviewCodeChange(changeId, { decision })
      setChanges((current) => current.map((change) => change.id === updated.id ? updated : change))
      setNotice(`Proposal ${decision}. No repository files were changed.`)
    } catch (cause: unknown) {
      showError(cause, setError)
    } finally {
      setBusy(false)
    }
  }

  async function handlePrepareDraft(change: CodeChangeRead) {
    const finding = findings.find((item) => item.id === change.finding_id)
    setBusy(true)
    setError('')
    try {
      const draft = await createPullRequestDraft(change.id, {
        title: `DevPilot: ${finding?.title ?? 'reviewed code proposal'}`.slice(0, 256),
        body: `Prepared locally for human review.\n\nFinding: ${finding?.description ?? 'No finding description available.'}\n\nThis draft is not published to GitHub.`,
        base_branch: repository?.default_branch ?? 'main',
      })
      setDrafts((current) => [draft, ...current])
      setNotice('Local pull-request draft prepared. Nothing was sent to GitHub.')
    } catch (cause: unknown) {
      showError(cause, setError)
    } finally {
      setBusy(false)
    }
  }

  async function handleApproveDraft(draftId: string) {
    setBusy(true)
    setError('')
    try {
      const approved = await approvePullRequestDraft(draftId)
      setDrafts((current) => current.map((draft) => draft.id === approved.id ? approved : draft))
      setNotice('Human approval recorded locally; the draft was not published.')
    } catch (cause: unknown) {
      showError(cause, setError)
    } finally {
      setBusy(false)
    }
  }

  async function handleSelectFile(path: string) {
    setSelectedFile(path)
    if (!repository) return
    setFilePreview(null)
    try {
      setFilePreview(await getRepositoryFile(repository.id, path))
    } catch (cause: unknown) {
      showError(cause, setError)
    }
  }

  const visibleFindings = useMemo(
    () => findings.filter((finding) => page === 'security'
      ? finding.category === 'security'
      : page === 'bugs'
        ? finding.category === 'bug'
        : true),
    [findings, page],
  )
  const heading = pageCopy[page]

  return (
    <>
      <PageHeading
        title={heading.title}
        eyebrow={heading.eyebrow}
        description={heading.description}
        repository={repositories}
        repositoryId={repositoryId}
        onRepositoryChange={setRepositoryId}
        analysis={analysis}
        onStartAnalysis={handleStartAnalysis}
        busy={busy}
      />
      {error && <div className="api-error" role="alert">{error}<button onClick={() => setError('')} type="button">Dismiss</button></div>}
      {notice && <div className="inline-notice" role="status"><Icon name="circle-help" size={16} /> {notice}<button aria-label="Dismiss notice" onClick={() => setNotice('')} type="button"><Icon name="x" size={15} /></button></div>}
      <div className="page-demo-note"><span className="demo-pill">LIVE API</span><span>Backend-backed local data. External AI requests require configured server credentials.</span></div>

      {page === 'repositories' && (
        <RepositoriesPage
          error={error}
          busy={busy}
          onSubmit={handleRegisterRepository}
          url={repositoryUrl}
          setUrl={setRepositoryUrl}
          repositories={repositories}
          selectedId={repositoryId}
          onSelect={setRepositoryId}
          analysis={analysis}
          onAnalyze={handleStartAnalysis}
        />
      )}
      {page === 'explorer' && (
        <ExplorerPage
          tree={tree}
          filePreview={filePreview}
          selectedFile={selectedFile}
          onSelectFile={handleSelectFile}
          selectedPaths={selectedPaths}
          onToggleContext={(path) => setSelectedPaths((current) => current.includes(path) ? current.filter((item) => item !== path) : [...current, path])}
        />
      )}
      {(page === 'bugs' || page === 'security') && (
        repositoriesLoading || analysisLoading || findingsLoading ? (
          <Panel className="findings-panel">
            <div className="empty-output" role="status">
              <strong>{repositoriesLoading ? 'Loading repositories' : analysisLoading ? 'Loading repository analysis' : 'Loading findings'}</strong>
              <p>Retrieving the latest persisted analysis results.</p>
            </div>
          </Panel>
        ) : analysis?.status !== 'completed' ? (
          <Panel className="findings-panel">
            <div className="empty-output" role="status">
              <strong>{analysis?.status === 'failed' ? 'Analysis failed' : repositories.length === 0 ? 'No repositories registered' : 'No completed analysis'}</strong>
              <p>{analysis?.status === 'failed' ? 'Review the analysis error and retry when ready.' : repositories.length === 0 ? 'Register a GitHub repository to start analysis.' : 'Select a repository and complete a static scan to view findings.'}</p>
            </div>
          </Panel>
        ) : (
          <FindingsPage
            findings={visibleFindings}
            type={page === 'security' ? 'security' : 'bug'}
            onRunAgent={(finding) => handleRunAgent(page === 'security' ? 'security_analysis' : 'bug_detection', `Explain this finding and identify evidence or likely false-positive concerns: ${finding.title}`, finding.id)}
            onFix={(finding) => {
              setSelectedFinding(finding.id)
              onNavigate('fixes')
            }}
            busy={busy}
          />
        )
      )}
      {page === 'fixes' && (
        <FixesPage
          findings={findings}
          changes={changes}
          activeRun={activeRun?.agent_type === 'code_fixing' ? activeRun : null}
          selectedFinding={selectedFinding}
          onSelectFinding={setSelectedFinding}
          onGenerate={() => handleRunAgent('code_fixing', prompt, selectedFinding || undefined)}
          onPromptChange={setPrompt}
          prompt={prompt}
          onReview={handleChangeReview}
          busy={busy}
        />
      )}
      {page === 'testing' && (
        <TestingPage
          artifacts={testArtifacts}
          run={activeRun?.agent_type === 'test_generation' ? activeRun : null}
          busy={busy}
          onGenerate={() => handleRunAgent('test_generation')}
        />
      )}
      {page === 'agents' && (
        <AgentsPage
          agents={agents}
          runs={runs}
          activeRun={activeRun}
          selectedPaths={selectedPaths}
          selectedAgent={selectedAgent}
          onSelectAgent={setSelectedAgent}
          onRun={() => handleRunAgent(selectedAgent)}
          onChat={() => handleRunAgent('repository_chat')}
          prompt={prompt}
          setPrompt={setPrompt}
          busy={busy}
        />
      )}
      {page === 'documentation' && (
        <DocumentationPage
          run={activeRun?.agent_type === 'documentation' ? activeRun : runs.find((run) => run.agent_type === 'documentation') ?? null}
          busy={busy}
          onGenerate={() => handleRunAgent('documentation', prompt || 'Generate a concise README and technical summary from this repository.')}
          prompt={prompt}
          onPromptChange={setPrompt}
        />
      )}
      {page === 'pull-requests' && (
        <PullRequestsPage
          changes={changes}
          drafts={drafts}
          findings={findings}
          busy={busy}
          onPrepare={handlePrepareDraft}
          onApprove={handleApproveDraft}
        />
      )}
      {page === 'settings' && (
        <SettingsPage
          config={aiConfiguration}
          model={modelInput}
          onModelChange={setModelInput}
          onProviderChange={(provider) => {
            const model = provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'
            setModelInput(model)
            setAIConfiguration((current) => current ? { ...current, provider, model } : current)
          }}
          onSave={handleSaveAIConfig}
          busy={busy}
        />
      )}
    </>
  )
}

function showError(cause: unknown, setError: (message: string) => void) {
  setError(cause instanceof Error ? cause.message : 'Unexpected API error')
}

function PageHeading({
  title,
  eyebrow,
  description,
  repository,
  repositoryId,
  onRepositoryChange,
  analysis,
  onStartAnalysis,
  busy,
}: {
  title: string
  eyebrow: string
  description: string
  repository: RepositoryRead[]
  repositoryId: string
  onRepositoryChange: (id: string) => void
  analysis: AnalysisRead | null
  onStartAnalysis: () => void
  busy: boolean
}) {
  return (
    <div className="page-heading">
      <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
      <div className="heading-actions">
        <label className="sr-only" htmlFor="active-repository">Selected repository</label>
        <select id="active-repository" className="select-button" value={repositoryId} onChange={(event) => onRepositoryChange(event.target.value)}>
          <option value="">Select repository</option>
          {repository.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
        </select>
        {repositoryId && (
          <button className="button button-secondary" disabled={busy || analysis?.status === 'queued' || analysis?.status === 'running'} onClick={onStartAnalysis} type="button">
            <Icon name="refresh" size={15} /> {analysis?.status === 'queued' || analysis?.status === 'running' ? analysis.status : 'Analyze'}
          </button>
        )}
      </div>
    </div>
  )
}

function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`panel content-panel ${className}`}>{children}</section>
}

function PanelTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}

function RepositoriesPage({
  error,
  busy,
  onSubmit,
  url,
  setUrl,
  repositories,
  selectedId,
  onSelect,
  analysis,
  onAnalyze,
}: {
  error: string
  busy: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  url: string
  setUrl: (value: string) => void
  repositories: RepositoryRead[]
  selectedId: string
  onSelect: (id: string) => void
  analysis: AnalysisRead | null
  onAnalyze: () => void
}) {
  return (
    <>
      <Panel className="connect-panel">
        <div className="connect-copy"><span className="connect-icon"><Icon name="git-branch" size={20} /></span><div><h2>Connect a repository</h2><p>Register an authorized GitHub repository. The backend clones source for static analysis.</p></div></div>
        <form className="repo-connect-form" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="repository-url">GitHub repository URL</label>
          <div className={`input-wrap ${error ? 'input-error' : ''}`}><Icon name="external" size={16} /><input id="repository-url" onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/owner/repository" value={url} /><button className="button button-primary" disabled={busy} type="submit"><Icon name="plus" size={16} /> Add repository</button></div>
          <span className="form-help">Repository code is treated as untrusted data and is never executed.</span>
        </form>
      </Panel>
      <div className="section-title-row"><div><h2>Registered repositories <span className="count-chip">{repositories.length}</span></h2><p>Choose a repository to inspect its analysis and agent results.</p></div></div>
      <div className="repository-cards">
        {repositories.map((item, index) => (
          <article className={`panel repo-card ${selectedId === item.id ? 'repo-card-selected' : ''}`} key={item.id}>
            <div className="repo-card-top"><span className={`repo-avatar repo-${['violet', 'cyan', 'orange', 'blue'][index % 4]}`}>{item.full_name.split('/')[1]?.slice(0, 1) ?? 'R'}</span><button aria-label={`Select ${item.full_name}`} className="icon-button" onClick={() => onSelect(item.id)} type="button"><Icon name="arrow-up-right" size={16} /></button></div>
            <h3>{item.full_name}</h3><p className="repo-url">{item.github_url}</p>
            <div className="repo-meta"><span><Icon name="git-branch" size={14} /> {item.default_branch ?? 'default'}</span><span className="status-tag status-tag-neutral"><i /> {selectedId === item.id && analysis ? analysis.status : 'Registered'}</span></div>
            <div className="repo-card-bottom"><span>Added {new Date(item.created_at).toLocaleDateString()}</span><button className="button button-secondary button-small" disabled={busy || selectedId !== item.id || analysis?.status === 'running'} onClick={() => { onSelect(item.id); onAnalyze() }} type="button">Analyze</button></div>
          </article>
        ))}
        {repositories.length === 0 && <Panel><div className="empty-output"><strong>No repositories registered</strong><p>Use a GitHub URL above to add one.</p></div></Panel>}
      </div>
    </>
  )
}

function ExplorerPage({
  tree,
  filePreview,
  selectedFile,
  onSelectFile,
  selectedPaths,
  onToggleContext,
}: {
  tree: FileTreeNode[]
  filePreview: FilePreview | null
  selectedFile: string
  onSelectFile: (path: string) => void
  selectedPaths: string[]
  onToggleContext: (path: string) => void
}) {
  const files = tree.filter((node) => node.type === 'file')
  return (
    <div className="explorer-layout">
      <Panel className="file-tree-panel">
        <PanelTitle title="Repository files" subtitle={`${files.length} files in the latest completed analysis`} />
        <div className="file-tree">
          {files.map((file) => <div className="tree-entry" key={file.path}>
            <button className={`tree-file ${selectedFile === file.path ? 'tree-file-active' : ''}`} onClick={() => onSelectFile(file.path)} type="button"><Icon name="code" size={14} /> {file.path}</button>
            <label className="context-checkbox" title="Include this file in agent context"><input checked={selectedPaths.includes(file.path)} onChange={() => onToggleContext(file.path)} type="checkbox" /><span>AI context</span></label>
          </div>)}
          {files.length === 0 && <div className="empty-output"><strong>No analyzed files</strong><p>Register a repository and complete a static analysis first.</p></div>}
        </div>
      </Panel>
      <Panel className="source-panel">
        <div className="source-toolbar"><div><span className="source-file-dot" /> {filePreview?.path ?? (selectedFile || 'Select a file')}</div><span className="source-demo-label">{filePreview ? `${filePreview.size_bytes} bytes` : 'No preview loaded'}</span></div>
        <pre className="code-viewer"><code>{filePreview?.content ?? 'Choose a file from the repository tree.'}</code></pre>
        <div className="source-footnote"><Icon name="shield-check" size={14} /> Read-only source preview. Files selected as AI context are redacted and token-budgeted.</div>
      </Panel>
    </div>
  )
}

function FindingsPage({
  findings,
  type,
  onRunAgent,
  onFix,
  busy,
}: {
  findings: FindingRead[]
  type: 'bug' | 'security'
  onRunAgent: (finding: FindingRead) => void
  onFix: (finding: FindingRead) => void
  busy: boolean
}) {
  return (
    <>
      <div className="finding-summary-grid">
        <SummaryTile label={type === 'security' ? 'Security findings' : 'Bug findings'} value={String(findings.length)} note="Persisted from current analysis" tone={type === 'security' ? 'purple' : 'amber'} />
        <SummaryTile label="High / critical" value={String(findings.filter((item) => item.severity === 'high' || item.severity === 'critical').length)} note="Review recommended" tone="red" />
        <SummaryTile label="Analysis state" value={findings.length ? 'Completed' : 'No findings'} note="Persisted scan results" tone="blue" />
      </div>
      <Panel className="findings-panel">
        <PanelTitle title={type === 'security' ? 'Security findings' : 'Bug findings'} subtitle="Static analysis and AI-generated findings are stored with the analysis." />
        <div className="finding-list">
          {findings.map((finding) => (
            <article className="finding-row" key={finding.id}>
              <span className={`severity-badge severity-${finding.severity}`}><i /> {finding.severity}</span>
              <div className="finding-main"><h3>{finding.title}</h3><p>{finding.description}</p><div className="finding-location"><Icon name="code" size={14} /> {finding.file_path ?? 'Repository'}{finding.line_start ? `:${finding.line_start}` : ''}</div><div className="finding-solution"><span>{finding.category} · confidence {finding.confidence === null ? 'unavailable' : `${Math.round(finding.confidence * 100)}%`}</span></div></div>
              <div className="finding-actions"><button className="button button-secondary button-small" disabled={busy} onClick={() => onRunAgent(finding)} type="button">Explain</button><button className="button button-primary button-small" disabled={busy} onClick={() => onFix(finding)} type="button">Propose fix</button></div>
            </article>
          ))}
          {findings.length === 0 && <div className="empty-output"><strong>No {type} findings in this analysis</strong><p>Select a completed analysis or start a new static scan.</p></div>}
        </div>
      </Panel>
    </>
  )
}

function SummaryTile({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) {
  return <div className="panel summary-tile"><span className={`summary-mark summary-${tone}`} /><span className="summary-label">{label}</span><strong>{value}</strong><small>{note}</small></div>
}

function FixesPage({
  findings,
  changes,
  activeRun,
  selectedFinding,
  onSelectFinding,
  onGenerate,
  onPromptChange,
  prompt,
  onReview,
  busy,
}: {
  findings: FindingRead[]
  changes: CodeChangeRead[]
  activeRun: AgentRunRead | null
  selectedFinding: string
  onSelectFinding: (id: string) => void
  onGenerate: () => void
  onPromptChange: (value: string) => void
  prompt: string
  onReview: (id: string, decision: 'accepted' | 'rejected') => void
  busy: boolean
}) {
  const change = changes.find((item) => item.id === activeRun?.code_change_id)
    ?? changes.find((item) => item.finding_id === selectedFinding)
    ?? changes[0]
  const finding = findings.find((item) => item.id === (change?.finding_id ?? selectedFinding))
  return (
    <>
      <Panel>
        <PanelTitle title="Generate a proposed fix" subtitle="Select an existing finding. The generated diff is stored for review and never applied." />
        <div className="agent-form">
          <label>Finding<select className="select-button" value={selectedFinding} onChange={(event) => onSelectFinding(event.target.value)}><option value="">Choose a finding</option>{findings.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>Additional instructions<textarea rows={3} onChange={(event) => onPromptChange(event.target.value)} value={prompt} placeholder="Optional constraints for a minimal correction" /></label>
          <button className="button button-primary" disabled={busy || !selectedFinding} onClick={onGenerate} type="button"><Icon name="sparkles" size={15} /> Generate diff</button>
        </div>
      </Panel>
      {activeRun && <RunStatus run={activeRun} />}
      {change ? (
        <Panel className="diff-panel">
          <PanelTitle title={finding?.title ?? 'Proposed code change'} subtitle={`${finding?.file_path ?? 'Repository'} · ${change.status}`} />
          <pre className="proposal-diff"><code>{change.patch}</code></pre>
          <div className="proposal-footer"><div><span className="proposal-safe-icon"><Icon name="shield-check" size={16} /></span><span><strong>Nothing is applied automatically</strong><small>Approval records your review; it does not edit the repository.</small></span></div><div className="proposal-actions"><button className="button button-secondary" disabled={busy || change.status === 'rejected'} onClick={() => onReview(change.id, 'rejected')} type="button">Reject</button><button className="button button-primary" disabled={busy || change.status === 'accepted'} onClick={() => onReview(change.id, 'accepted')} type="button"><Icon name="check" size={15} /> Approve proposal</button></div></div>
        </Panel>
      ) : <Panel><div className="empty-output"><strong>No AI-generated patch yet</strong><p>Choose a finding and ask the Code Fixing Agent to propose a unified diff.</p></div></Panel>}
      {changes.length > 1 && <Panel><PanelTitle title="Other proposals" /><div className="finding-list">{changes.map((item) => <div className="test-case-row" key={item.id}><strong>{findings.find((entry) => entry.id === item.finding_id)?.title ?? item.id}</strong><span className="test-result">{item.status}</span><button className="text-link" onClick={() => onSelectFinding(item.finding_id)} type="button">Inspect</button></div>)}</div></Panel>}
    </>
  )
}

function RunStatus({ run }: { run: AgentRunRead }) {
  return <div className={`run-status run-${run.status}`} role="status">
    <strong>{run.status.toUpperCase()}</strong>
    {run.result && <span>{run.result.summary}</span>}
    {run.error && <span role="alert">{run.error}</span>}
    <small>{run.provider} / {run.model} · {run.duration_ms === null ? 'timing unavailable' : `${run.duration_ms} ms`} · tokens {run.prompt_tokens ?? '—'} in / {run.completion_tokens ?? '—'} out</small>
  </div>
}

function TestingPage({ artifacts, run, busy, onGenerate }: { artifacts: TestArtifactRead[]; run: AgentRunRead | null; busy: boolean; onGenerate: () => void }) {
  return (
    <>
      <Panel className="testing-overview"><div className="test-overview-copy"><span className="metric-icon metric-green"><Icon name="test" size={18} /></span><div><h2>Generated Pytest proposals</h2><p>Files are saved as unapplied artifacts. Tests are never executed by this app.</p></div></div><button className="button button-primary" disabled={busy} onClick={onGenerate} type="button"><Icon name="sparkles" size={15} /> Generate tests</button></Panel>
      {run && <RunStatus run={run} />}
      <Panel className="test-cases-panel"><PanelTitle title="Persisted test artifacts" subtitle={`${artifacts.length} generated files`} />
        {artifacts.map((artifact) => <details className="artifact-details" key={artifact.id}><summary><Icon name="code" size={14} /> {artifact.file_path}</summary><pre className="code-viewer"><code>{artifact.content}</code></pre></details>)}
        {artifacts.length === 0 && <div className="empty-output"><strong>No test proposals</strong><p>Run the Test Generation Agent to create reviewable Pytest files.</p></div>}
      </Panel>
    </>
  )
}

function AgentsPage({
  agents,
  runs,
  activeRun,
  selectedPaths,
  selectedAgent,
  onSelectAgent,
  onRun,
  onChat,
  prompt,
  setPrompt,
  busy,
}: {
  agents: AgentDescriptor[]
  runs: AgentRunRead[]
  activeRun: AgentRunRead | null
  selectedPaths: string[]
  selectedAgent: AgentType
  onSelectAgent: (id: AgentType) => void
  onRun: () => void
  onChat: () => void
  prompt: string
  setPrompt: (value: string) => void
  busy: boolean
}) {
  return (
    <>
      <div className="agent-grid">
        {agents.map((agent) => <button className={`panel agent-card ${selectedAgent === agent.id ? 'agent-card-selected' : ''}`} key={agent.id} onClick={() => onSelectAgent(agent.id)} type="button">
          <span className="agent-icon agent-purple"><Icon name="sparkles" size={19} /></span><h3>{agent.name}</h3><p>{agent.description}</p><div className="agent-card-foot">Select agent <Icon name="arrow-right" size={14} /></div>
        </button>)}
      </div>
      <Panel>
        <PanelTitle title={selectedAgent === 'repository_chat' ? 'Repository chat' : 'Run selected agent'} subtitle="Only selected, bounded repository context is transmitted after secret redaction." />
        <div className="agent-form"><label>{selectedAgent === 'repository_chat' ? 'Ask about this repository' : 'Optional agent instructions'}<textarea rows={4} onChange={(event) => setPrompt(event.target.value)} value={prompt} placeholder={selectedAgent === 'repository_chat' ? 'Ask a repository-specific question…' : 'Add a focused instruction or leave blank for the default objective'} /></label><small>Context files: {selectedPaths.length ? selectedPaths.join(', ') : 'automatic repository selection'} · backend-configured estimated token budget</small><button className="button button-primary" disabled={busy} onClick={selectedAgent === 'repository_chat' ? onChat : onRun} type="button"><Icon name="play" size={15} /> {selectedAgent === 'repository_chat' ? 'Send question' : 'Start agent'}</button></div>
      </Panel>
      {activeRun && <RunStatus run={activeRun} />}
      {activeRun?.result?.answer && <Panel className="chat-answer"><PanelTitle title="Repository answer" subtitle="Generated from the selected repository context" /><p>{activeRun.result.answer}</p></Panel>}
      <Panel className="agent-activity"><PanelTitle title="Execution history" subtitle="Persisted agent run status, duration, and provider token usage" />
        {runs.map((run) => <div className="log-row" key={run.id}><span className={`log-indicator ${run.status === 'failed' ? 'log-neutral' : ''}`} /><span className="log-time">{new Date(run.created_at).toLocaleString()}</span><p><strong>{run.agent_type.replaceAll('_', ' ')}</strong><span> · {run.status} · {run.duration_ms ?? '—'} ms · {run.prompt_tokens ?? '—'}/{run.completion_tokens ?? '—'} tokens</span></p><span className="log-badge">{run.provider}</span></div>)}
        {runs.length === 0 && <div className="empty-output"><strong>No agent executions yet</strong><p>Configure a provider and complete a repository analysis first.</p></div>}
      </Panel>
    </>
  )
}

function DocumentationPage({
  run,
  busy,
  onGenerate,
  prompt,
  onPromptChange,
}: {
  run: AgentRunRead | null
  busy: boolean
  onGenerate: () => void
  prompt: string
  onPromptChange: (value: string) => void
}) {
  return (
    <>
      <Panel><PanelTitle title="Generate technical documentation" subtitle="AI-generated Markdown is a proposal; it is not written into the repository." />
        <div className="agent-form"><label>Documentation request<textarea rows={3} onChange={(event) => onPromptChange(event.target.value)} value={prompt} placeholder="README, API overview, architecture summary…" /></label><button className="button button-primary" disabled={busy} onClick={onGenerate} type="button"><Icon name="sparkles" size={15} /> Generate documentation</button></div>
      </Panel>
      {run && <RunStatus run={run} />}
      <Panel className="docs-preview">
        <div className="docs-toolbar"><span><Icon name="book" size={15} /> AI documentation proposal</span><span className="demo-pill">{run?.status ?? 'NOT GENERATED'}</span></div>
        <article className="markdown-preview"><h2>{run?.result?.summary ?? 'No generated document'}</h2><pre className="document-content"><code>{run?.result?.documentation ?? 'Run the Documentation Agent to generate a README or technical summary from repository context.'}</code></pre>
          {run?.result?.recommendations.map((recommendation) => <p key={recommendation}>• {recommendation}</p>)}
        </article>
      </Panel>
    </>
  )
}

function PullRequestsPage({
  changes,
  drafts,
  findings,
  busy,
  onPrepare,
  onApprove,
}: {
  changes: CodeChangeRead[]
  drafts: PullRequestDraftRead[]
  findings: FindingRead[]
  busy: boolean
  onPrepare: (change: CodeChangeRead) => void
  onApprove: (id: string) => void
}) {
  return (
    <>
      <div className="demo-warning"><Icon name="circle-help" size={16} /><span>PR publishing to GitHub is unavailable. Preparing or approving a draft only records local intent; it does not create a remote pull request.</span></div>
      <Panel><PanelTitle title="Accepted code proposals" subtitle="Only individually accepted code changes can be prepared as local drafts." />
        {changes.map((change) => <div className="pr-card-row" key={change.id}><div><strong>{findings.find((finding) => finding.id === change.finding_id)?.title ?? 'Code change proposal'}</strong><small>{change.status} · {change.finding_id}</small></div>{change.status === 'accepted' && <button className="button button-secondary button-small" disabled={busy} onClick={() => onPrepare(change)} type="button">Prepare draft</button>}</div>)}
        {changes.length === 0 && <div className="empty-output"><strong>No reviewed changes</strong><p>Generate and accept a code proposal first.</p></div>}
      </Panel>
      <Panel><PanelTitle title="Local pull-request drafts" subtitle="Human approval is explicit and recorded without publishing to GitHub." />
        {drafts.map((draft) => <article className="pr-draft" key={draft.id}><div className="pr-title-row"><h3>{draft.title}</h3><span className="status-tag status-tag-neutral"><i /> {draft.status}</span></div><p>Base branch: {draft.base_branch}</p><pre>{draft.body}</pre>{draft.status === 'prepared' && <button className="button button-primary button-small" disabled={busy} onClick={() => onApprove(draft.id)} type="button"><Icon name="shield-check" size={14} /> I approve this local draft</button>}</article>)}
        {drafts.length === 0 && <div className="empty-output"><strong>No local PR drafts</strong><p>Accepted proposals can be packaged for later human review.</p></div>}
      </Panel>
    </>
  )
}

function SettingsPage({
  config,
  model,
  onModelChange,
  onProviderChange,
  onSave,
  busy,
}: {
  config: AIConfiguration | null
  model: string
  onModelChange: (value: string) => void
  onProviderChange: (provider: 'openai' | 'gemini') => void
  onSave: (event: FormEvent<HTMLFormElement>) => void
  busy: boolean
}) {
  return (
    <div className="settings-layout">
      <div className="settings-main">
        <Panel className="settings-panel"><PanelTitle title="AI provider configuration" subtitle="Provider choice and model are stored locally; API keys remain environment-only on the backend." />
          <form onSubmit={onSave}>
            <div className="settings-form-grid">
              <label>Provider<select value={config?.provider ?? 'openai'} onChange={(event) => onProviderChange(event.target.value as 'openai' | 'gemini')}><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option></select></label>
              <label>Model<input value={model} onChange={(event) => onModelChange(event.target.value)} placeholder="Provider model id" required /></label>
            </div>
            <div className="settings-save-row"><span>Selected provider credentials: {config?.providers[config.provider] ? 'configured on backend' : 'not configured'}</span><button className="button button-primary button-small" disabled={busy || !config} type="submit">Save provider and model</button></div>
          </form>
        </Panel>
        <Panel className="settings-panel"><PanelTitle title="Safety and execution limits" subtitle="Current local development guardrails" />
          <div className="settings-facts"><p><strong>Request timeout:</strong> configured on backend (default 60 seconds)</p><p><strong>Retries:</strong> bounded provider retries; invalid structured output is reported</p><p><strong>Context:</strong> estimated token budget, path selection, secret redaction</p><p><strong>Execution:</strong> repository and AI-generated code are never run or automatically applied</p></div>
        </Panel>
      </div>
      <div className="settings-aside">
        <Panel className="integration-panel"><PanelTitle title="Provider credentials" subtitle="Backend-only status" />
          <IntegrationRow name="OpenAI" description="OPENAI_API_KEY" icon="sparkles" status={config?.providers.openai ? 'Configured' : 'Not configured'} online={Boolean(config?.providers.openai)} />
          <IntegrationRow name="Gemini" description="GEMINI_API_KEY" icon="sparkles" status={config?.providers.gemini ? 'Configured' : 'Not configured'} online={Boolean(config?.providers.gemini)} />
        </Panel>
        <Panel className="token-panel"><div className="token-icon"><Icon name="shield" size={17} /></div><h3>Local single-user mode</h3><p>API requests are restricted to loopback clients until authentication and authorization are implemented. Never expose this service to a network.</p></Panel>
      </div>
    </div>
  )
}

function IntegrationRow({ name, description, icon, status, online = false }: { name: string; description: string; icon: 'git-branch' | 'sparkles' | 'activity'; status: string; online?: boolean }) {
  return <div className="integration-row"><span className="integration-icon"><Icon name={icon} size={16} /></span><span className="integration-copy"><strong>{name}</strong><small>{description}</small></span><span className={`integration-status ${online ? 'integration-online' : ''}`}><i /> {status}</span></div>
}

export default WorkspacePage
