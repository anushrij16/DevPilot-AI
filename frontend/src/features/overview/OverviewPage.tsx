import Icon from '../../components/Icon'
import type { PageId } from '../workspace/WorkspacePage'

interface OverviewPageProps {
  onNavigate: (page: PageId) => void
}

const activities = [
  {
    icon: 'shield' as const,
    tone: 'purple',
    title: 'Security review completed',
    detail: 'acme / storefront',
    time: '12 min ago',
  },
  {
    icon: 'bug' as const,
    tone: 'amber',
    title: '3 potential issues identified',
    detail: 'platform / api-gateway',
    time: '1 hour ago',
  },
  {
    icon: 'git-pull' as const,
    tone: 'green',
    title: 'Fix proposal ready for review',
    detail: 'acme / storefront',
    time: 'Yesterday',
  },
]

const bars = [30, 45, 37, 58, 42, 66, 50, 77, 59, 72, 53, 86, 65, 78, 62, 92, 70, 81, 57, 73, 52, 69, 48, 63]

function OverviewPage({ onNavigate }: OverviewPageProps) {
  return (
    <>
      <div className="page-heading overview-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-pulse" /> YOUR ENGINEERING PULSE</div>
          <h1>Good morning, Jordan <span className="wave">✦</span></h1>
          <p>Here&apos;s what&apos;s happening across your codebase today.</p>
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
        <span className="notice-icon"><Icon name="circle-help" size={15} /></span>
        <span><strong>Preview workspace</strong> &mdash; metrics and activity below are illustrative demo data, not live analysis.</span>
        <button aria-label="Learn about demo data" className="notice-dismiss" type="button"><Icon name="x" size={15} /></button>
      </div>

      <section aria-label="Workspace metrics" className="metric-grid">
        <MetricCard
          icon="repo"
          label="Repositories"
          value="8"
          foot={<><span className="metric-neutral">Across 3 workspaces</span></>}
          tone="blue"
        />
        <MetricCard
          icon="bug"
          label="Potential bugs"
          value="24"
          foot={<><span className="trend-down"><Icon name="arrow-right" size={12} /> 8%</span><span> vs last scan</span></>}
          tone="amber"
        />
        <MetricCard
          icon="shield"
          label="Security findings"
          value="7"
          foot={<><span className="severity-dot severity-high" /> 2 high priority</>}
          tone="purple"
        />
        <MetricCard
          icon="test"
          label="Test coverage"
          value="78.4%"
          foot={<><span className="trend-up"><Icon name="arrow-right" size={12} /> 4.2%</span><span> this month</span></>}
          tone="green"
        />
      </section>

      <section className="dashboard-grid">
        <article className="panel activity-chart-panel">
          <div className="panel-heading">
            <div>
              <h2>Code health</h2>
              <p>Issues found across connected repositories</p>
            </div>
            <button className="select-button" type="button">Last 30 days <Icon name="chevrons-up-down" size={14} /></button>
          </div>
          <div className="chart-legend">
            <span><i className="legend-bug" /> Bugs found <strong>126</strong></span>
            <span><i className="legend-security" /> Security issues <strong>38</strong></span>
          </div>
          <div aria-label="Illustrative code health trend chart" className="chart-wrap" role="img">
            <div className="chart-y-labels"><span>40</span><span>30</span><span>20</span><span>10</span><span>0</span></div>
            <div className="chart-plot">
              <div className="chart-grid-lines"><i /><i /><i /><i /><i /></div>
              <div className="chart-bars">
                {bars.map((height, index) => (
                  <div className="bar-stack" key={`${height}-${index}`}>
                    <span className="bar-bugs" style={{ height: `${height * 0.66}%` }} />
                    <span className="bar-security" style={{ height: `${height * 0.34}%` }} />
                  </div>
                ))}
              </div>
              <div className="chart-x-labels"><span>May 06</span><span>May 13</span><span>May 20</span><span>May 27</span><span>Jun 04</span></div>
            </div>
          </div>
          <div className="chart-caption"><span className="chart-caption-dot" /> Illustrative trend data <span className="chart-caption-separator">·</span> No repository scans have run</div>
        </article>

        <article className="panel activity-panel">
          <div className="panel-heading">
            <div><h2>Recent activity</h2><p>A glimpse of your workspace</p></div>
            <button aria-label="More activity options" className="icon-button subtle-icon-button" type="button"><Icon name="more" size={18} /></button>
          </div>
          <div className="activity-list">
            {activities.map((activity) => (
              <div className="activity-row" key={activity.title}>
                <span className={`activity-icon activity-${activity.tone}`}><Icon name={activity.icon} size={15} /></span>
                <div className="activity-copy">
                  <strong>{activity.title}</strong>
                  <span>{activity.detail}</span>
                </div>
                <time>{activity.time}</time>
              </div>
            ))}
          </div>
          <button className="text-link activity-link" onClick={() => onNavigate('agents')} type="button">
            View activity log <Icon name="arrow-right" size={14} />
          </button>
        </article>
      </section>

      <section className="panel repository-panel">
        <div className="panel-heading repository-panel-heading">
          <div><h2>Your repositories</h2><p>Repositories connected to this demo workspace</p></div>
          <button className="text-link" onClick={() => onNavigate('repositories')} type="button">
            View all <Icon name="arrow-right" size={14} />
          </button>
        </div>
        <div className="repository-table-wrap">
          <table className="repository-table">
            <thead><tr><th>REPOSITORY</th><th>LAST ANALYSIS</th><th>STATUS</th><th>ISSUES</th><th /></tr></thead>
            <tbody>
              <RepositoryRow color="violet" name="storefront" owner="acme" branch="main" last="Not analyzed yet" issues="—" status="Not analyzed" />
              <RepositoryRow color="cyan" name="api-gateway" owner="platform" branch="develop" last="Not analyzed yet" issues="—" status="Not analyzed" />
              <RepositoryRow color="orange" name="design-system" owner="acme" branch="main" last="Not analyzed yet" issues="—" status="Not analyzed" />
            </tbody>
          </table>
        </div>
        <div className="table-footnote"><span className="status-dot status-idle" /> Live repository data becomes available when the API is implemented.</div>
      </section>
    </>
  )
}

interface MetricCardProps {
  icon: 'repo' | 'bug' | 'shield' | 'test'
  label: string
  value: string
  foot: React.ReactNode
  tone: 'blue' | 'amber' | 'purple' | 'green'
}

function MetricCard({ icon, label, value, foot, tone }: MetricCardProps) {
  return (
    <article className="metric-card panel">
      <div className="metric-top">
        <span className={`metric-icon metric-${tone}`}><Icon name={icon} size={17} /></span>
        <span className="metric-label">{label}</span>
        <button aria-label={`More about ${label}`} className="icon-button metric-more" type="button"><Icon name="more" size={17} /></button>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">{foot}</div>
    </article>
  )
}

interface RepositoryRowProps {
  color: string
  name: string
  owner: string
  branch: string
  last: string
  issues: string
  status: string
}

function RepositoryRow({ color, name, owner, branch, last, issues, status }: RepositoryRowProps) {
  return (
    <tr>
      <td><div className="repo-name-cell"><span className={`repo-avatar repo-${color}`}>{name.slice(0, 1)}</span><span><strong>{owner} / {name}</strong><small><Icon name="git-branch" size={12} /> {branch}</small></span></div></td>
      <td className="muted-cell">{last}</td>
      <td><span className="table-status"><i /> {status}</span></td>
      <td className="muted-cell">{issues}</td>
      <td><button aria-label={`Open ${owner}/${name}`} className="icon-button row-open"><Icon name="arrow-up-right" size={16} /></button></td>
    </tr>
  )
}

export default OverviewPage
