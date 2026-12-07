import { useEffect, useState } from 'react'
import { Loader2, Mic, SendHorizontal, Square } from 'lucide-react'
import { useVoiceInput } from '../hooks/useVoiceInput'

export default function InputBar({ onSend, isLoading, language, addToast }) {
  const [value, setValue] = useState('')

  const { isRecording, isTranscribing, startRecording, stopRecording } = useVoiceInput({
    language,
    onTranscript: (transcript) => {
      setValue((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript))
    },
    addToast,
  })

  useEffect(() => {
    if (!isRecording) return
    const handlePointerEnd = () => stopRecording()
    window.addEventListener('pointerup', handlePointerEnd)
    window.addEventListener('pointercancel', handlePointerEnd)
    return () => {
      window.removeEventListener('pointerup', handlePointerEnd)
      window.removeEventListener('pointercancel', handlePointerEnd)
    }
  }, [isRecording, stopRecording])

  function handleSubmit(event) {
    event.preventDefault()
    const trimmed = value.trim()
    if (!trimmed || isLoading) return
    onSend(trimmed)
    setValue('')
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSubmit(event)
    }
  }

  function handleMicKeyDown(event) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      if (isRecording) {
        stopRecording()
      } else {
        startRecording()
      }
    }
  }

  return (
    <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
      {(isRecording || isTranscribing) && (
        <div
          role="status"
          aria-live="polite"
          className="mx-auto mb-2 flex max-w-3xl items-center gap-2 text-xs font-medium"
        >
          {isRecording ? (
            <>
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" aria-hidden="true" />
              <span className="text-rose-600 dark:text-rose-400">
                Recording… Release mic to transcribe
              </span>
            </>
          ) : (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span className="text-slate-600 dark:text-slate-300">
                Transcribing speech…
              </span>
            </>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mx-auto flex max-w-3xl items-end gap-2">
        <label htmlFor="chat-input" className="visually-hidden">
          Ask a question from your study material
        </label>
        <textarea
          id="chat-input"
          rows={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask or hold the mic to speak..."
          className="min-h-[44px] max-h-36 flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
        />

        <button
          type="button"
          onPointerDown={() => startRecording()}
          onKeyDown={handleMicKeyDown}
          disabled={isLoading || isTranscribing}
          aria-pressed={isRecording}
          aria-label={isRecording ? 'Release to stop recording' : 'Hold to record voice question'}
          title="Hold to speak (or press Space/Enter)"
          className={`inline-flex h-[44px] w-[44px] shrink-0 touch-none items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 ${
            isRecording
              ? 'animate-pulse border-rose-500 bg-rose-600 text-white shadow-md shadow-rose-500/30'
              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          {isTranscribing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : isRecording ? (
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="submit"
          disabled={!value.trim() || isLoading}
          aria-label="Send message"
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <SendHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  )
}
