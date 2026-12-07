import { useCallback, useState } from 'react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import ChatArea from './components/ChatArea'
import InputBar from './components/InputBar'
import UploadPanel from './components/UploadPanel'
import ConfirmDialog from './components/ConfirmDialog'
import ToastContainer from './components/ToastContainer'
import { useHealth } from './hooks/useHealth'
import { useToasts } from './hooks/useToasts'
import { useDocuments } from './hooks/useDocuments'
import { useChat } from './hooks/useChat'
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis'
import { useTheme } from './hooks/useTheme'

export default function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false)
  const [activeLanguage, setActiveLanguage] = useState('English')

  const healthStatus = useHealth()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { toasts, addToast, dismissToast } = useToasts()
  const {
    subjects,
    activeSubject,
    setActiveSubject,
    addSubject,
    documents,
    isLoadingDocs,
    isUploading,
    uploadProgress,
    deletingFile,
    uploadFiles,
    removeDocument,
  } = useDocuments(addToast)

  const handleSessionLoaded = useCallback(
    (thread) => {
      if (thread?.subject) {
        addSubject(thread.subject)
        setActiveSubject(thread.subject)
      }
      if (thread?.language) {
        setActiveLanguage(thread.language)
      }
    },
    [addSubject, setActiveSubject]
  )

  const {
    sessions,
    sessionId,
    messages,
    isLoading,
    startNewChat,
    selectSession,
    sendMessage,
    clearCurrentChat,
    exportCurrentChat,
    updateCurrentSessionLanguage,
  } = useChat(addToast, { onSessionLoaded: handleSessionLoaded })

  const { speakingMessageId, voiceNotice, toggleSpeak, stopSpeaking } = useSpeechSynthesis()

  function handleSend(text) {
    sendMessage(text, activeSubject, activeLanguage)
  }

  function handleNewChat() {
    stopSpeaking()
    startNewChat(activeSubject, activeLanguage)
  }

  function handleSelectLanguage(lang) {
    setActiveLanguage(lang)
    updateCurrentSessionLanguage(lang)
  }

  function handleSourceClick(src) {
    setIsUploadOpen(true)
    addToast({
      type: 'info',
      title: `Source: ${src.file}`,
      message: `Cited from Page ${src.page} in ${activeSubject}.`,
      duration: 4000,
    })
  }

  async function handleConfirmClear() {
    setIsClearConfirmOpen(false)
    stopSpeaking()
    await clearCurrentChat()
  }

  function handleToggleSpeak(msg) {
    toggleSpeak(msg.id, msg.content, activeLanguage)
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        healthStatus={healthStatus}
        sessions={sessions}
        activeSessionId={sessionId}
        onSelectSession={selectSession}
        onNewChat={handleNewChat}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          isSidebarOpen={isSidebarOpen}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          healthStatus={healthStatus}
          subjects={subjects}
          activeSubject={activeSubject}
          onSelectSubject={setActiveSubject}
          onAddSubject={addSubject}
          activeLanguage={activeLanguage}
          onSelectLanguage={handleSelectLanguage}
          documentCount={documents.length}
          onOpenUpload={() => setIsUploadOpen(true)}
          hasMessages={messages.length > 0}
          isChatLoading={isLoading}
          onRequestClear={() => setIsClearConfirmOpen(true)}
          onExport={exportCurrentChat}
          resolvedTheme={resolvedTheme}
          onToggleTheme={toggleTheme}
        />
        <ChatArea
          messages={messages}
          isLoading={isLoading}
          activeSubject={activeSubject}
          documentCount={documents.length}
          onOpenUpload={() => setIsUploadOpen(true)}
          onSelectPrompt={handleSend}
          onSourceClick={handleSourceClick}
          speakingMessageId={speakingMessageId}
          voiceNotice={voiceNotice}
          onToggleSpeak={handleToggleSpeak}
        />
        <InputBar
          onSend={handleSend}
          isLoading={isLoading}
          language={activeLanguage}
          addToast={addToast}
        />
      </div>

      <UploadPanel
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        activeSubject={activeSubject}
        documents={documents}
        isLoadingDocs={isLoadingDocs}
        isUploading={isUploading}
        uploadProgress={uploadProgress}
        deletingFile={deletingFile}
        onUploadFiles={uploadFiles}
        onDeleteDocument={removeDocument}
      />

      <ConfirmDialog
        isOpen={isClearConfirmOpen}
        title="Clear Chat"
        message="This will delete all messages in this chat. Continue?"
        confirmLabel="Clear Chat"
        cancelLabel="Cancel"
        onConfirm={handleConfirmClear}
        onCancel={() => setIsClearConfirmOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
