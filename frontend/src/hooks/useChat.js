import { useCallback, useEffect, useState } from 'react'
import {
  clearSessionMessages,
  createSession,
  exportSessionFile,
  fetchSessions,
  fetchSessionThread,
  sendChatMessage,
  updateSessionPreferences,
} from '../api'

function createLocalId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function useChat(addToast, { onSessionLoaded } = {}) {
  const [sessions, setSessions] = useState([])
  const [sessionId, setSessionId] = useState(createLocalId)
  const [messages, setMessages] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingSessions, setIsLoadingSessions] = useState(false)

  const refreshSessions = useCallback(async (signal) => {
    setIsLoadingSessions(true)
    try {
      const data = await fetchSessions(signal)
      setSessions(data?.sessions || [])
    } catch (err) {
      if (err.name !== 'AbortError') {
        // Keep current list on transient startup error
      }
    } finally {
      setIsLoadingSessions(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    refreshSessions(controller.signal)
    return () => controller.abort()
  }, [refreshSessions])

  const startNewChat = useCallback(
    async (subject = 'General', language = 'English') => {
      try {
        const created = await createSession({ subject, language })
        setSessionId(created.id)
        setMessages([])
        setSessions((prev) => [created, ...prev.filter((s) => s.id !== created.id)])
        return created
      } catch (err) {
        // Fallback locally if backend is temporarily unreachable
        const localId = createLocalId()
        setSessionId(localId)
        setMessages([])
        addToast({
          type: 'error',
          title: 'Could not create saved session',
          message: err.message,
        })
        return null
      }
    },
    [addToast]
  )

  const selectSession = useCallback(
    async (id) => {
      if (!id || isLoading) return
      try {
        const thread = await fetchSessionThread(id)
        setSessionId(thread.id)
        setMessages(
          (thread.messages || []).map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            sources: m.sources || [],
          }))
        )
        onSessionLoaded?.(thread)
      } catch (err) {
        addToast({
          type: 'error',
          title: 'Could not load chat',
          message: err.message,
        })
      }
    },
    [addToast, isLoading, onSessionLoaded]
  )

  const sendMessage = useCallback(
    async (text, subject, language = 'English') => {
      const trimmed = text.trim()
      if (!trimmed || isLoading) return

      const userMsg = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: trimmed,
        sources: [],
      }

      setMessages((prev) => [...prev, userMsg])
      setIsLoading(true)

      try {
        const data = await sendChatMessage({
          sessionId,
          message: trimmed,
          subject,
          language,
        })

        const assistantMsg = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          sources: Array.isArray(data.sources) ? data.sources : [],
        }
        setMessages((prev) => [...prev, assistantMsg])
        await refreshSessions()
      } catch (err) {
        addToast({
          type: 'error',
          title: 'Chat error',
          message: err.message,
        })
      } finally {
        setIsLoading(false)
      }
    },
    [addToast, isLoading, refreshSessions, sessionId]
  )

  const clearCurrentChat = useCallback(async () => {
    try {
      await clearSessionMessages(sessionId)
      setMessages([])
      await refreshSessions()
      addToast({
        type: 'success',
        title: 'Chat cleared',
        message: 'Messages wiped and conversation memory reset.',
      })
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Clear failed',
        message: err.message,
      })
    }
  }, [addToast, refreshSessions, sessionId])

  const exportCurrentChat = useCallback(
    async (format) => {
      try {
        const filename = await exportSessionFile(sessionId, format)
        addToast({
          type: 'success',
          title: 'Exported',
          message: `Downloaded ${filename}`,
        })
      } catch (err) {
        addToast({
          type: 'error',
          title: 'Export failed',
          message: err.message,
        })
      }
    },
    [addToast, sessionId]
  )

  const updateCurrentSessionLanguage = useCallback(
    async (language) => {
      const existsInDb = sessions.some((s) => s.id === sessionId)
      if (!existsInDb) return
      try {
        await updateSessionPreferences(sessionId, { language })
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, language } : s))
        )
      } catch {
        // Non-blocking; chat request also persists language
      }
    },
    [sessionId, sessions]
  )

  return {
    sessions,
    sessionId,
    setSessionId,
    messages,
    setMessages,
    isLoading,
    isLoadingSessions,
    refreshSessions,
    startNewChat,
    selectSession,
    sendMessage,
    clearCurrentChat,
    exportCurrentChat,
    updateCurrentSessionLanguage,
  }
}
