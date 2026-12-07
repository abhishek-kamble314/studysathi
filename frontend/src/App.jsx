import { useState } from 'react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import ChatArea from './components/ChatArea'
import InputBar from './components/InputBar'
import UploadPanel from './components/UploadPanel'
import ToastContainer from './components/ToastContainer'
import { useHealth } from './hooks/useHealth'
import { useToasts } from './hooks/useToasts'
import { useDocuments } from './hooks/useDocuments'

export default function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [statusNotice, setStatusNotice] = useState('')
  const healthStatus = useHealth()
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

  function handleSend(text) {
    setStatusNotice(
      `Phase 2 PDF ingestion is active for "${activeSubject}". Received "${text}" — grounded AI chat will be enabled in Phase 3.`
    )
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        healthStatus={healthStatus}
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
          documentCount={documents.length}
          onOpenUpload={() => setIsUploadOpen(true)}
        />
        <ChatArea
          statusNotice={statusNotice}
          activeSubject={activeSubject}
          documentCount={documents.length}
          onOpenUpload={() => setIsUploadOpen(true)}
        />
        <InputBar onSend={handleSend} />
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

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
