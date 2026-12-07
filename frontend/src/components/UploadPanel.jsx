import { useEffect, useRef, useState } from 'react'
import { FileText, Loader2, Trash2, UploadCloud, X } from 'lucide-react'

export default function UploadPanel({
  isOpen,
  onClose,
  activeSubject,
  documents,
  isLoadingDocs,
  isUploading,
  uploadProgress,
  deletingFile,
  onUploadFiles,
  onDeleteDocument,
}) {
  const dialogRef = useRef(null)
  const fileInputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)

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

  function handleDragOver(event) {
    event.preventDefault()
    if (!isUploading) setIsDragging(true)
  }

  function handleDragLeave(event) {
    event.preventDefault()
    setIsDragging(false)
  }

  function handleDrop(event) {
    event.preventDefault()
    setIsDragging(false)
    if (isUploading) return
    const files = event.dataTransfer?.files
    if (files?.length) {
      onUploadFiles(files)
    }
  }

  function handleFileChange(event) {
    const files = event.target.files
    if (files?.length) {
      onUploadFiles(files)
    }
    event.target.value = ''
  }

  const isIndexingPhase = isUploading && uploadProgress === 100

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-dialog-title"
      onClose={onClose}
      onClick={handleDialogClick}
      className="modal-dialog m-auto w-[min(92vw,36rem)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div>
          <h2 id="upload-dialog-title" className="text-base font-semibold">
            Study Materials — {activeSubject}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Upload PDFs (textbooks, notes, lab manuals, question papers; max 20 MB each).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close upload panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-5">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/40'
              : 'border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-950/40'
          }`}
        >
          <UploadCloud
            className="mb-2 h-8 w-8 text-indigo-600 dark:text-indigo-400"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Drag &amp; drop PDF files here
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Or browse from your device (multiple PDFs supported)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            onChange={handleFileChange}
            disabled={isUploading}
            className="visually-hidden"
            id="pdf-upload-input"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {isUploading ? 'Processing...' : 'Select PDFs'}
          </button>
        </div>

        {isUploading && (
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>
                {isIndexingPhase
                  ? 'Extracting pages & generating Gemini embeddings...'
                  : 'Uploading PDFs...'}
              </span>
              {!isIndexingPhase && <span>{uploadProgress ?? 0}%</span>}
            </div>
            <progress
              aria-label="PDF upload and indexing progress"
              className="styled-progress h-2 w-full"
              {...(isIndexingPhase ? {} : { value: uploadProgress ?? 0, max: 100 })}
            />
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Indexed Files ({documents.length})
            </h3>
            {isLoadingDocs && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" aria-hidden="true" />
            )}
          </div>

          {documents.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/30 dark:text-slate-400">
              No PDFs indexed under <strong>{activeSubject}</strong> yet.
            </div>
          ) : (
            <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {documents.map((doc) => (
                <li
                  key={doc.file_name}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText
                      className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {doc.file_name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {doc.pages_count} page{doc.pages_count === 1 ? '' : 's'} ·{' '}
                        {doc.chunks_count} chunk{doc.chunks_count === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.file_name)}
                    disabled={deletingFile === doc.file_name || isUploading}
                    aria-label={`Delete ${doc.file_name}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    {deletingFile === doc.file_name ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  )
}
