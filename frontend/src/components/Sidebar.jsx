import { useEffect, useRef } from 'react'
import { BookOpen, MessageSquare, X } from 'lucide-react'

function SidebarContent({ healthStatus, onClose, isDrawer = false }) {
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

      <nav aria-label="Study sessions" className="flex-1 overflow-y-auto p-3">
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-center dark:border-slate-700 dark:bg-slate-950/40">
          <MessageSquare
            className="mx-auto mb-2 h-5 w-5 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            No study sessions yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Your saved Q&amp;A threads will appear here.
          </p>
        </div>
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

export default function Sidebar({ isOpen, onClose, healthStatus }) {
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
        <SidebarContent healthStatus={healthStatus} />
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
          <SidebarContent healthStatus={healthStatus} onClose={onClose} isDrawer />
        </div>
      </dialog>
    </>
  )
}
