import { useCallback, useState } from 'react'
import { sendChatMessage } from '../api'

function createSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function useChat(addToast) {
  const [sessionId, setSessionId] = useState(createSessionId)
  const [messages, setMessages] = useState([])
  const [isLoading, setIsLoading] = useState(false)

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
    [addToast, isLoading, sessionId]
  )

  return {
    sessionId,
    setSessionId,
    messages,
    setMessages,
    isLoading,
    sendMessage,
  }
}
