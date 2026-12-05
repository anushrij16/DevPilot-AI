type ConnectionStatus = 'checking' | 'connected' | 'error'

interface ConnectionBadgeProps {
  status: ConnectionStatus
  compact?: boolean
}

const labels: Record<ConnectionStatus, { full: string; short: string }> = {
  checking: { full: 'Connecting to API', short: 'Checking API' },
  connected: { full: 'API connected', short: 'API online' },
  error: { full: 'API unavailable', short: 'API offline' },
}

const styles: Record<ConnectionStatus, string> = {
  checking: 'connection-checking',
  connected: 'connection-connected',
  error: 'connection-error',
}

function ConnectionBadge({ status, compact = false }: ConnectionBadgeProps) {
  return (
    <span
      className={`connection-badge ${styles[status]}`}
      role="status"
      title={labels[status].full}
    >
      <span className="connection-dot" />
      {compact ? labels[status].short : labels[status].full}
    </span>
  )
}

export default ConnectionBadge
