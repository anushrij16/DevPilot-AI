type ConnectionStatus = 'checking' | 'connected' | 'error'

interface ConnectionBadgeProps {
  status: ConnectionStatus
}

const labels: Record<ConnectionStatus, string> = {
  checking: 'Checking API',
  connected: 'API connected',
  error: 'API unavailable',
}

const styles: Record<ConnectionStatus, string> = {
  checking: 'bg-amber-50 text-amber-700',
  connected: 'bg-emerald-50 text-emerald-700',
  error: 'bg-rose-50 text-rose-700',
}

function ConnectionBadge({ status }: ConnectionBadgeProps) {
  return (
    <span
      className={`rounded-full px-3 py-1.5 text-xs font-medium ${styles[status]}`}
      role="status"
    >
      {labels[status]}
    </span>
  )
}

export default ConnectionBadge
