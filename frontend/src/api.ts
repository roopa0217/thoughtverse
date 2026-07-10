import type { Area, ChatMessage, LifeArea, Thought, ThoughtType, User } from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: init?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    const detail = await res.json().then((d) => d.detail).catch(() => null)
    throw new Error(typeof detail === 'string' ? detail : `Request failed (${res.status})`)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export const api = {
  signup: (email: string, password: string) =>
    request<User>('/api/auth/signup', { method: 'POST', body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) =>
    request<User>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<User>('/api/auth/me'),

  dump: (text: string, source: 'text' | 'voice' = 'text') =>
    request<{ thoughts: Thought[] }>('/api/thoughts', {
      method: 'POST',
      body: JSON.stringify({ text, source }),
    }),
  listThoughts: () => request<Thought[]>('/api/thoughts'),
  correct: (id: string, patch: { life_area?: LifeArea; thought_type?: ThoughtType }) =>
    request<Thought>(`/api/thoughts/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteThought: (id: string) => request<void>(`/api/thoughts/${id}`, { method: 'DELETE' }),
  resort: (id: string) => request<Thought>(`/api/thoughts/${id}/resort`, { method: 'POST' }),

  transcribe: (audio: Blob) => {
    const form = new FormData()
    form.append('audio', audio, 'capture.webm')
    return request<{ text: string }>('/api/voice/transcribe', { method: 'POST', body: form })
  },

  listAreas: () => request<Area[]>('/api/areas'),
  areaSetupStatus: () => request<{ configured: boolean }>('/api/areas/setup'),
  createArea: (label: string) =>
    request<Area>('/api/areas', { method: 'POST', body: JSON.stringify({ label }) }),
  updateArea: (key: string, patch: { active: boolean }) =>
    request<Area>(`/api/areas/${key}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteArea: (key: string) => request<void>(`/api/areas/${key}`, { method: 'DELETE' }),

  chat: (messages: ChatMessage[]) =>
    request<{ reply: string }>('/api/chat', { method: 'POST', body: JSON.stringify({ messages }) }),

  exportAll: () => request<object>('/api/account/export'),
  deleteAccount: () => request<void>('/api/account', { method: 'DELETE' }),
}
