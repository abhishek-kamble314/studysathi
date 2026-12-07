import { useState } from 'react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import ChatArea from './components/ChatArea'
import InputBar from './components/InputBar'
import { useHealth } from './hooks/useHealth'

export default function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [statusNotice, setStatusNotice] = useState('')
  const healthStatus = useHealth()

  function handleSend(text) {
    setStatusNotice(
      `Phase 1 skeleton ready. Received "${text}" — document upload & AI chat will be enabled in Phases 2–3.`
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
        />
        <ChatArea statusNotice={statusNotice} />
        <InputBar onSend={handleSend} />
      </div>
    </div>
  )
}
