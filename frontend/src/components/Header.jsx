import { useState } from 'react'
import { Check, FileUp, Menu, Plus, X } from 'lucide-react'

const NEW_SUBJECT_OPTION = '__new_subject__'

export default function Header({
  isSidebarOpen,
  onOpenSidebar,
  healthStatus,
  subjects,
  activeSubject,
  onSelectSubject,
  onAddSubject,
  documentCount,
  onOpenUpload,
}) {
  const [isAddingSubject, setIsAddingSubject] = useState(false)
  const [newSubjectName, setNewSubjectName] = useState('')

  function handleSubjectChange(event) {
    const val = event.target.value
    if (val === NEW_SUBJECT_OPTION) {
      setIsAddingSubject(true)
      setNewSubjectName('')
      return
    }
    onSelectSubject(val)
  }

  function handleCreateSubject(event) {
    event.preventDefault()
    if (onAddSubject(newSubjectName)) {
      setIsAddingSubject(false)
      setNewSubjectName('')
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
          aria-expanded={isSidebarOpen}
          aria-controls="mobile-sidebar-drawer"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 md:hidden dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <h1 className="hidden truncate text-sm font-semibold text-slate-900 sm:block sm:text-base dark:text-slate-100">
          StudySathi
        </h1>

        {isAddingSubject ? (
          <form onSubmit={handleCreateSubject} className="flex items-center gap-1.5">
            <label htmlFor="new-subject-input" className="visually-hidden">
              New subject name
            </label>
            <input
              id="new-subject-input"
              type="text"
              autoFocus
              maxLength={80}
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
              placeholder="e.g. DBMS"
              className="h-8 w-32 rounded-lg border border-indigo-400 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:w-44 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              aria-label="Save subject"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsAddingSubject(false)}
              aria-label="Cancel new subject"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-1.5">
            <label htmlFor="subject-select" className="visually-hidden">
              Active subject
            </label>
            <select
              id="subject-select"
              value={activeSubject}
              onChange={handleSubjectChange}
              className="h-9 max-w-[160px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-indigo-500 focus:outline-none sm:max-w-[200px] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
              <option value={NEW_SUBJECT_OPTION}>+ New subject</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setIsAddingSubject(true)
                setNewSubjectName('')
              }}
              aria-label="Add new subject"
              title="Add new subject"
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 sm:inline-flex dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FileUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span>PDFs</span>
          <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {documentCount}
          </span>
        </button>

        <span
          className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${
            healthStatus === 'connected'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : healthStatus === 'checking'
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              healthStatus === 'connected'
                ? 'bg-emerald-500'
                : healthStatus === 'checking'
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
            }`}
            aria-hidden="true"
          />
          {healthStatus === 'connected'
            ? 'API Ready'
            : healthStatus === 'checking'
              ? 'Connecting'
              : 'API Offline'}
        </span>
      </div>
    </header>
  )
}
