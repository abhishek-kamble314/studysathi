import { useEffect, useRef } from 'react'
import { BookOpen, MessageSquare, Plus, X } from 'lucide-react'

function formatRelativeTime(isoOrSqliteTs) {
  if (!isoOrSqliteTs) return ''
  // SQLite CURRENT_TIMESTAMP produces "YYYY-MM-DD HH:MM:SS" in UTC without timezone suffix
  const normalized = isoOrSqliteTs.includes('T')
    ? isoOrSqliteTs
    : `${isoOrSqliteTs.replace(' ', 'T')}Z`
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return ''

  const diffSec = Math.round((date.getTime() - Date.now()) / 1000)
  const absSec = Math.abs(diffSec)

  if (absSec < 45) return 'just now'
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (absSec < 3600) return rtf.format(Math.round(diffSec / 60), 'minute')
  if (absSec < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour')
  if (absSec < 2592000) return rtf.format(Math.round(diffSec / 86400), 'day')
  return date.toLocaleDateString()
}

function SidebarContent({
  healthStatus,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  onClose,
  isDrawer = false,
}) {
  function handleNewChat() {
    onNewChat()
    if (isDrawer) onClose?.()
  }

  function handleSelect(id) {
    onSelectSession(id)
    if (isDrawer) onClose?.()
  }

  return (
    <div className="flex h-full w-[280px] flex-col border-r border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold tracking-tight">StudySathi</span>
        </div>

        {isDrawer && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            autoFocus
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="shrink-0 p-3 pb-2">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Chat
        </button>
      </div>

      <nav aria-label="Study sessions" className="flex-1 overflow-y-auto px-3 pb-3">
        {sessions.length === 0 ? (
          <div className="mt-2 rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-center dark:border-slate-700 dark:bg-slate-950/40">
            <MessageSquare
              className="mx-auto mb-2 h-5 w-5 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              No study sessions yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Ask a question or click New Chat to start.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {sessions.map((session) => {
              const isActive = session.id === activeSessionId
              return (
                <li key={session.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(session.id)}
                    aria-current={isActive ? 'true' : undefined}
                    className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-950 ring-1 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-100 dark:ring-indigo-800/80'
                        : 'text-slate-700 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <p className="truncate text-xs font-semibold">{session.title}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`max-w-[130px] truncate rounded-md px-1.5 py-0.5 font-medium ${
                          isActive
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200'
                            : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {session.subject || 'General'}
                      </span>
                      <span className="shrink-0 text-slate-400 dark:text-slate-500">
                        {formatRelativeTime(session.created_at)}
                      </span>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </nav>

      <div className="shrink-0 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span
            className={`h-2 w-2 rounded-full ${
              healthStatus === 'connected'
                ? 'bg-emerald-500'
                : healthStatus === 'checking'
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
            }`}
            aria-hidden="true"
          />
          <span>
            Backend:{' '}
            <strong className="font-medium text-slate-700 dark:text-slate-200">
              {healthStatus === 'connected'
                ? 'Online'
                : healthStatus === 'checking'
                  ? 'Checking...'
                  : 'Offline'}
            </strong>
          </span>
        </div>
      </div>
    </div>
  )
}

export default function Sidebar({
  isOpen,
  onClose,
  healthStatus,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
}) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [isOpen])

  function handleDialogClick(event) {
    if (event.target === dialogRef.current) {
      onClose()
    }
  }

  return (
    <>
      {/* Desktop fixed 280px sidebar */}
      <aside className="hidden shrink-0 md:block" aria-label="Sidebar">
        <SidebarContent
          healthStatus={healthStatus}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={onSelectSession}
          onNewChat={onNewChat}
        />
      </aside>

      {/* Mobile slide-in navigation drawer */}
      <dialog
        ref={dialogRef}
        id="mobile-sidebar-drawer"
        aria-label="StudySathi navigation drawer"
        onClose={onClose}
        onClick={handleDialogClick}
        className="mobile-drawer md:hidden"
      >
        <div className="mobile-drawer-panel h-[100dvh] w-[280px] shadow-2xl">
          <SidebarContent
            healthStatus={healthStatus}
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={onSelectSession}
            onNewChat={onNewChat}
            onClose={onClose}
            isDrawer
          />
        </div>
      </dialog>
    </>
  )
}
