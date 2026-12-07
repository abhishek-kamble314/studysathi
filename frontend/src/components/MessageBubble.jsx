import { useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
import { BookOpen, Check, Copy, FileText, Square, Volume2 } from 'lucide-react'

function CodeBlock({ children, ...props }) {
  const preRef = useRef(null)
  const [copyState, setCopyState] = useState('idle') // 'idle' | 'copied' | 'failed'
  const timerRef = useRef(null)

  async function handleCopy() {
    const codeText = preRef.current?.innerText?.trim() || ''
    if (!codeText) return

    clearTimeout(timerRef.current)
    try {
      await navigator.clipboard.writeText(codeText)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }

    timerRef.current = setTimeout(() => {
      setCopyState('idle')
    }, 2000)
  }

  return (
    <div className="code-block-wrapper group relative my-3 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900 text-slate-100">
      <div className="flex items-center justify-end border-b border-slate-800 bg-slate-950/60 px-3 py-1.5">
        <span className="mr-2 text-[11px] font-medium text-emerald-300" role="status">
          {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : ''}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code block"
          className="inline-flex min-h-[26px] min-w-[26px] items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-indigo-400"
        >
          {copyState === 'copied' ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copyState === 'copied' ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre ref={preRef} {...props} className="overflow-x-auto p-3.5 text-xs leading-relaxed">
        {children}
      </pre>
    </div>
  )
}

export default function MessageBubble({
  message,
  onSourceClick,
  isSpeaking = false,
  voiceNotice = null,
  onToggleSpeak,
}) {
  const isUser = message.role === 'user'

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm sm:max-w-[75%]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start justify-start gap-3">
      <div
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400"
        aria-hidden="true"
      >
        <BookOpen className="h-4 w-4" />
      </div>

      <div className="min-w-0 max-w-[90%] flex-1 space-y-2 sm:max-w-[82%]">
        <div className="markdown-body rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex, rehypeHighlight]}
            components={{
              pre: CodeBlock,
            }}
          >
            {message.content}
          </ReactMarkdown>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSpeak?.(message)}
            aria-pressed={isSpeaking}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 ${
              isSpeaking
                ? 'border-indigo-300 bg-indigo-600 text-white dark:border-indigo-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isSpeaking ? (
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
          </button>

          {Array.isArray(message.sources) &&
            message.sources.map((src, idx) => (
              <button
                key={`${src.file}-${src.page}-${idx}`}
                type="button"
                onClick={() => onSourceClick?.(src)}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
              >
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="max-w-[180px] truncate">{src.file}</span>
                <span className="opacity-75">· Page {src.page}</span>
              </button>
            ))}
        </div>

        {voiceNotice && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300" role="status">
            {voiceNotice}
          </p>
        )}
      </div>
    </div>
  )
}
