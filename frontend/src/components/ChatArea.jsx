import { BookOpenCheck, FileUp } from 'lucide-react'

export default function ChatArea({ statusNotice, activeSubject, documentCount, onOpenUpload }) {
  return (
    <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
          <BookOpenCheck className="h-6 w-6" aria-hidden="true" />
        </div>

        <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          Welcome to StudySathi
        </h2>

        <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Active subject: <strong className="text-slate-800 dark:text-slate-200">{activeSubject}</strong>{' '}
          ({documentCount} PDF{documentCount === 1 ? '' : 's'} indexed). Upload textbooks, notes,
          and question papers so answers are grounded strictly in your material.
        </p>

        <button
          type="button"
          onClick={onOpenUpload}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <FileUp className="h-4 w-4" aria-hidden="true" />
          Upload Study PDFs
        </button>

        {statusNotice && (
          <p
            role="status"
            className="mt-5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200"
          >
            {statusNotice}
          </p>
        )}
      </div>
    </main>
  )
}
