const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '')
const TOKEN_KEY = 'ai-script-writer-token'
const inFlightMutations = new Map()

export const authToken = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function readableDetail(detail) {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((item) => {
      const location = Array.isArray(item.loc) ? item.loc.slice(1).join(' → ') : ''
      return location ? `${location}: ${item.msg}` : item.msg
    }).join(' · ')
  }
  return ''
}

export function request(path, options = {}) {
  const { body, method = 'GET', headers = {} } = options
  const token = authToken.get()
  if (method === 'GET') return performRequest(path, { body, method, headers, token })

  const key = `${method}:${path}:${token || ''}:${JSON.stringify(body)}:${JSON.stringify(headers)}`
  const existing = inFlightMutations.get(key)
  if (existing) return existing

  const pending = performRequest(path, { body, method, headers, token })
  inFlightMutations.set(key, pending)
  return pending.finally(() => {
    if (inFlightMutations.get(key) === pending) inFlightMutations.delete(key)
  })
}

async function performRequest(path, { body, method, headers, token }) {
  const requestHeaders = { Accept: 'application/json', ...headers }
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json'
  if (token) requestHeaders.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    const message = method === 'GET'
      ? `Could not connect to the backend at ${API_BASE_URL}. Check that it is running.`
      : 'The backend response was lost. Reload and verify saved data before retrying.'
    throw new ApiError(message, 0)
  }

  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && token) window.dispatchEvent(new Event('session-expired'))
    const detail = readableDetail(payload?.detail)
    const fallbackMessages = {
      408: 'The request timed out. Please try again.',
      429: 'Too many requests. Please wait a moment before trying again.',
      502: 'The AI provider could not complete the request. Please try again.',
      503: 'A required service is temporarily unavailable. Please try again later.',
      504: 'The request took too long. Please try again.',
      500: 'The server could not confirm the result. Reload and verify saved data before retrying.',
    }
    const responseDetail = response.status === 500 && detail === 'Internal server error'
      ? ''
      : detail
    const message = response.status === 401
      ? token
        ? 'Your session has expired. Please sign in again.'
        : responseDetail || 'Authentication failed. Check your credentials and try again.'
      : responseDetail || fallbackMessages[response.status] || `The request failed (${response.status}). Please try again.`
    throw new ApiError(message, response.status)
  }
  return payload
}

export const authApi = {
  signup: (body) => request('/api/v1/auth/signup', { method: 'POST', body }),
  login: (body) => request('/api/v1/auth/login', { method: 'POST', body }),
  me: () => request('/api/v1/auth/me'),
}

export const briefsApi = {
  list: () => request('/api/v1/creative-briefs'),
  get: (id) => request(`/api/v1/creative-briefs/${id}`),
  create: (body) => request('/api/v1/creative-briefs', { method: 'POST', body }),
  update: (id, body) => request(`/api/v1/creative-briefs/${id}`, { method: 'PATCH', body }),
  delete: (id) => request(`/api/v1/creative-briefs/${id}`, { method: 'DELETE' }),
  previewPrompt: (id) => request(`/api/v1/creative-briefs/${id}/prompt`, { method: 'POST' }),
}

export const outlinesApi = {
  get: (id) => request(`/api/v1/creative-briefs/${id}/outline`),
  generate: (id, regenerate = false) => request(`/api/v1/creative-briefs/${id}/outline`, {
    method: 'POST',
    body: { regenerate },
  }),
  update: (id, content) => request(`/api/v1/creative-briefs/${id}/outline`, {
    method: 'PATCH',
    body: { content },
  }),
  approve: (id) => request(`/api/v1/creative-briefs/${id}/outline/approve`, { method: 'POST' }),
}

export const scriptsApi = {
  get: (id) => request(`/api/v1/creative-briefs/${id}/script`),
  generate: (id, regenerate = false) => request(`/api/v1/creative-briefs/${id}/script`, {
    method: 'POST',
    body: { regenerate },
  }),
  update: (id, content) => request(`/api/v1/creative-briefs/${id}/script`, {
    method: 'PATCH',
    body: { content },
  }),
  revise: (id, revision_instructions) => request(`/api/v1/creative-briefs/${id}/script/revisions`, {
    method: 'POST',
    body: { revision_instructions },
  }),
  versions: (id) => request(`/api/v1/creative-briefs/${id}/script/versions`),
  restore: (id, versionNumber) => request(
    `/api/v1/creative-briefs/${id}/script/versions/${versionNumber}/restore`,
    { method: 'POST' },
  ),
  evaluations: (id, versionNumber) => request(
    `/api/v1/creative-briefs/${id}/script/versions/${versionNumber}/evaluations`,
  ),
  evaluate: (id, versionNumber) => request(
    `/api/v1/creative-briefs/${id}/script/versions/${versionNumber}/evaluations`,
    { method: 'POST' },
  ),
}
