import { useEffect, useState } from 'react'
import { getHealth } from '../../api/client'
import ConnectionBadge from '../../components/ConnectionBadge'
import type { HealthResponse } from '../../types/api'

type ConnectionState =
  | { status: 'checking' }
  | { status: 'connected'; health: HealthResponse }
  | { status: 'error'; message: string }

function OverviewPage() {
  const [connection, setConnection] = useState<ConnectionState>({
    status: 'checking',
  })

  useEffect(() => {
    const controller = new AbortController()

    getHealth(controller.signal)
      .then((health) => setConnection({ status: 'connected', health }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        const message =
          error instanceof Error ? error.message : 'Unexpected API error'
        setConnection({ status: 'error', message })
      })

    return () => controller.abort()
  }, [])

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-8 sm:px-10">
      <header className="flex items-center justify-between">
        <a
          className="flex items-center gap-3 font-semibold tracking-tight text-slate-900"
          href="/"
        >
          <span className="grid size-10 place-items-center rounded-xl bg-indigo-600 text-lg text-white">
            D
          </span>
          <span>DevPilot AI</span>
        </a>
        <ConnectionBadge status={connection.status} />
      </header>

      <section className="flex flex-1 flex-col justify-center py-16">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-indigo-600">
          Autonomous software engineering
        </p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-6xl">
          Understand your codebase. Ship better software.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">
          DevPilot analyzes repositories, explains potential issues, and prepares
          fixes for your review. Connect a repository to begin an analysis.
        </p>

        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          {[
            ['01', 'Analyze', 'Find bugs and security concerns across your code.'],
            ['02', 'Review', 'Inspect clear findings and proposed code changes.'],
            ['03', 'Improve', 'Generate focused tests and documentation.'],
          ].map(([number, title, description]) => (
            <article
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              key={number}
            >
              <span className="text-sm font-semibold text-indigo-600">
                {number}
              </span>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                {title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {description}
              </p>
            </article>
          ))}
        </div>
        {connection.status === 'error' && (
          <p className="mt-6 text-sm text-rose-700" role="alert">
            Could not reach the API: {connection.message}. Start the backend and
            check VITE_API_BASE_URL.
          </p>
        )}
        {connection.status === 'connected' && (
          <p className="mt-6 text-sm text-slate-500">
            Connected to {connection.health.service}.
          </p>
        )}
      </section>

      <footer className="border-t border-slate-200 py-5 text-sm text-slate-500">
        Repository analysis with human-reviewed changes.
      </footer>
    </main>
  )
}

export default OverviewPage
