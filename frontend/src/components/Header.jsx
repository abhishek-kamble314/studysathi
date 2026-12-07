import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Download,
  FileUp,
  Languages,
  Menu,
  Moon,
  Plus,
  Sun,
  Trash2,
  X,
} from 'lucide-react'

const NEW_SUBJECT_OPTION = '__new_subject__'

export const LANGUAGES = [
  'English',
  'Hindi',
  'Kannada',
  'Marathi',
  'Tamil',
  'Telugu',
  'Auto-detect',
]

const EXPORT_FORMATS = [
  { id: 'md', label: 'Markdown (.md)' },
  { id: 'txt', label: 'Plain Text (.txt)' },
  { id: 'pdf', label: 'PDF (.pdf)' },
]

export default function Header({
  isSidebarOpen,
  onOpenSidebar,
  healthStatus,
  subjects,
  activeSubject,
  onSelectSubject,
  onAddSubject,
  activeLanguage,
  onSelectLanguage,
  documentCount,
  onOpenUpload,
  hasMessages,
  isChatLoading,
  onRequestClear,
  onExport,
  resolvedTheme,
  onToggleTheme,
}) {
  const [isAddingSubject, setIsAddingSubject] = useState(false)
  const [newSubjectName, setNewSubjectName] = useState('')
  const [isExportOpen, setIsExportOpen] = useState(false)
  const exportRef = useRef(null)

  useEffect(() => {
    if (!isExportOpen) return
    function handleOutside(event) {
      if (exportRef.current && !exportRef.current.contains(event.target)) {
        setIsExportOpen(false)
      }
    }
    function handleEsc(event) {
      if (event.key === 'Escape') {
        setIsExportOpen(false)
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [isExportOpen])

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

  function handleMenuKeyDown(event) {
    const items = Array.from(exportRef.current?.querySelectorAll('[role="menuitem"]') || [])
    if (!items.length) return
    const idx = items.indexOf(document.activeElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      items[(idx + 1) % items.length].focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      items[(idx - 1 + items.length) % items.length].focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      items[0].focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      items[items.length - 1].focus()
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex min-w-0 items-center gap-2">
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

        <h1 className="hidden truncate text-sm font-semibold text-slate-900 xl:block xl:text-base dark:text-slate-100">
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
              className="h-8 w-24 rounded-lg border border-indigo-400 bg-white px-2 text-xs text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:w-36 dark:bg-slate-900 dark:text-slate-100"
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
          <div className="flex items-center gap-1">
            <label htmlFor="subject-select" className="visually-hidden">
              Active subject
            </label>
            <select
              id="subject-select"
              value={activeSubject}
              onChange={handleSubjectChange}
              className="h-9 max-w-[115px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-indigo-500 focus:outline-none sm:max-w-[165px] sm:px-2.5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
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
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:inline-flex dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="relative flex items-center">
          <label htmlFor="language-select" className="visually-hidden">
            Response language
          </label>
          <Languages
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <select
            id="language-select"
            value={activeLanguage}
            onChange={(e) => onSelectLanguage(e.target.value)}
            className="h-9 max-w-[110px] rounded-lg border border-slate-200 bg-slate-50 pr-2 pl-7 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-indigo-500 focus:outline-none sm:max-w-[135px] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:px-2.5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FileUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span className="hidden md:inline">PDFs</span>
          <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {documentCount}
          </span>
        </button>

        <button
          type="button"
          onClick={onRequestClear}
          disabled={!hasMessages || isChatLoading}
          aria-label="Clear Chat"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:px-2.5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Clear Chat</span>
        </button>

        <div ref={exportRef} className="relative">
          <button
            type="button"
            disabled={!hasMessages}
            aria-label="Export"
            aria-haspopup="menu"
            aria-expanded={isExportOpen}
            onClick={() => setIsExportOpen((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:px-2.5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Export</span>
            <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
          </button>

          {isExportOpen && (
            <div
              role="menu"
              aria-label="Export chat format"
              onKeyDown={handleMenuKeyDown}
              className="absolute right-0 z-30 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-800 dark:bg-slate-900"
            >
              {EXPORT_FORMATS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsExportOpen(false)
                    onExport(fmt.id)
                  }}
                  className="flex w-full items-center rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:bg-indigo-50 focus-visible:outline-none dark:text-slate-200 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
          }
          title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <span
          className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium 2xl:inline-flex ${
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
