const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export async function fetchHealth(signal) {
  const response = await fetch(`${API_BASE_URL}/health`, { signal })
  if (!response.ok) {
    throw new Error(`Health check failed (${response.status})`)
  }
  return response.json()
}

export { API_BASE_URL }
