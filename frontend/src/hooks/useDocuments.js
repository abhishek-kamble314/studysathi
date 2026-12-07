import { useCallback, useEffect, useState } from 'react'
import { deleteDocument, fetchDocuments, fetchSubjects, uploadDocuments } from '../api'

const MAX_FILE_BYTES = 20 * 1024 * 1024

export function useDocuments(addToast) {
  const [subjects, setSubjects] = useState(['General'])
  const [activeSubject, setActiveSubject] = useState('General')
  const [documents, setDocuments] = useState([])
  const [isLoadingDocs, setIsLoadingDocs] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null) // null | 0..100
  const [deletingFile, setDeletingFile] = useState(null)

  const loadSubjects = useCallback(async (signal) => {
    try {
      const data = await fetchSubjects(signal)
      if (Array.isArray(data?.subjects) && data.subjects.length > 0) {
        setSubjects((prev) => {
          const merged = new Set([...data.subjects, ...prev])
          return Array.from(merged).sort((a, b) => {
            if (a === 'General') return -1
            if (b === 'General') return 1
            return a.localeCompare(b)
          })
        })
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        // Backend may still be booting; keep default 'General'
      }
    }
  }, [])

  const loadDocuments = useCallback(
    async (subject, signal) => {
      if (!subject) return
      setIsLoadingDocs(true)
      try {
        const data = await fetchDocuments(subject, signal)
        setDocuments(data?.documents || [])
      } catch (err) {
        if (err.name !== 'AbortError') {
          setDocuments([])
          addToast({
            type: 'error',
            title: 'Could not load documents',
            message: err.message,
          })
        }
      } finally {
        setIsLoadingDocs(false)
      }
    },
    [addToast]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadSubjects(controller.signal)
    return () => controller.abort()
  }, [loadSubjects])

  useEffect(() => {
    const controller = new AbortController()
    loadDocuments(activeSubject, controller.signal)
    return () => controller.abort()
  }, [activeSubject, loadDocuments])

  const addSubject = useCallback(
    (rawName) => {
      const cleaned = rawName.trim().replace(/\s+/g, ' ')
      if (!cleaned) return false
      setSubjects((prev) => {
        if (prev.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
          return prev
        }
        return [...prev, cleaned].sort((a, b) => {
          if (a === 'General') return -1
          if (b === 'General') return 1
          return a.localeCompare(b)
        })
      })
      const existing = subjects.find((s) => s.toLowerCase() === cleaned.toLowerCase())
      setActiveSubject(existing || cleaned)
      return true
    },
    [subjects]
  )

  const uploadFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || [])
      if (files.length === 0) return

      for (const file of files) {
        if (!file.name.toLowerCase().endsWith('.pdf')) {
          addToast({
            type: 'error',
            title: 'Invalid file type',
            message: `"${file.name}" is not a PDF. Only .pdf files are supported.`,
          })
          return
        }
        if (file.size > MAX_FILE_BYTES) {
          addToast({
            type: 'error',
            title: 'File too large',
            message: `"${file.name}" exceeds the 20 MB maximum limit.`,
          })
          return
        }
      }

      setIsUploading(true)
      setUploadProgress(0)
      try {
        const result = await uploadDocuments(activeSubject, files, (pct) => {
          setUploadProgress(pct)
        })

        if (result.warning) {
          addToast({
            type: 'warning',
            title: 'PDF warning',
            message: result.warning,
            duration: 9000,
          })
        }

        if (result.files_processed > 0) {
          addToast({
            type: 'success',
            title: 'Indexed successfully',
            message: `${result.files_processed} file(s), ${result.chunks_indexed} chunks across ${result.pages_total} page(s) in ${activeSubject}.`,
          })
        }

        await loadDocuments(activeSubject)
        await loadSubjects()
      } catch (err) {
        addToast({
          type: 'error',
          title: 'Upload failed',
          message: err.message,
        })
      } finally {
        setIsUploading(false)
        setUploadProgress(null)
      }
    },
    [activeSubject, addToast, loadDocuments, loadSubjects]
  )

  const removeDocument = useCallback(
    async (fileName) => {
      setDeletingFile(fileName)
      try {
        await deleteDocument(activeSubject, fileName)
        setDocuments((prev) => prev.filter((doc) => doc.file_name !== fileName))
        addToast({
          type: 'success',
          title: 'Document removed',
          message: `Removed "${fileName}" from ${activeSubject}.`,
        })
      } catch (err) {
        addToast({
          type: 'error',
          title: 'Delete failed',
          message: err.message,
        })
      } finally {
        setDeletingFile(null)
      }
    },
    [activeSubject, addToast]
  )

  return {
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
  }
}
