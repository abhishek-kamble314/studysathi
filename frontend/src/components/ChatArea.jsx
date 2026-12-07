import { useEffect, useRef } from 'react'
import { BookOpenCheck, FileUp, Sparkles } from 'lucide-react'
import MessageBubble from './MessageBubble'

const EXAMPLE_PROMPTS = [
  "Explain Banker's Algorithm with an example",
  'List the most repeated 8-mark questions from Unit 2',
  'Summarize the key formulas and definitions from Chapter 1',
]

function LoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="StudySathi is generating an answer"
      className="flex items-start gap-3"
    >
      <div className="mt-0.5 h-7 w-7 shrink-0 animate-pulse rounded-lg bg-indigo-100 dark:bg-indigo-950" />
      <div className="w-full max-w-[78%] space-y-2.5 rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="h-3.5 w-2/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  )
}

export default function ChatArea({
  messages,
  isLoading,
  activeSubject,
  documentCount,
  onOpenUpload,
  onSelectPrompt,
  onSourceClick,
  speakingMessageId,
  voiceNotice,
  onToggleSpeak,
}) {
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  if (messages.length === 0 && !isLoading) {
    return (
      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <BookOpenCheck className="h-6 w-6" aria-hidden="true" />
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
            Welcome to StudySathi
          </h2>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Active subject:{' '}
            <strong className="text-slate-800 dark:text-slate-200">{activeSubject}</strong> (
            {documentCount} PDF{documentCount === 1 ? '' : 's'} indexed). Ask any question and get
            exam-formatted answers with page citations.
          </p>

          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <FileUp className="h-4 w-4" aria-hidden="true" />
            {documentCount > 0 ? 'Manage Study PDFs' : 'Upload Study PDFs'}
          </button>

          <div className="mt-7 w-full max-w-2xl">
            <p className="mb-2.5 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
              Try asking
            </p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSelectPrompt(prompt)}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left text-xs leading-relaxed text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            onSourceClick={onSourceClick}
            isSpeaking={speakingMessageId === msg.id}
            voiceNotice={voiceNotice?.messageId === msg.id ? voiceNotice.text : null}
            onToggleSpeak={onToggleSpeak}
          />
        ))}
        {isLoading && <LoadingSkeleton />}
        <div ref={bottomRef} />
      </div>
    </main>
  )
}
