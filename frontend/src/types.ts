// Life areas are open-ended: eight built-ins plus whatever the user adds.
export type LifeArea = string

export interface Area {
  key: string
  label: string
  builtin: boolean
  active: boolean
}

export type ThoughtType = 'todo' | 'goal' | 'idea' | 'reminder' | 'worry' | 'note'

export type SortStatus = 'pending' | 'sorted' | 'corrected' | 'failed'

export interface Thought {
  id: string
  text: string
  gloss: string | null
  life_area: LifeArea
  thought_type: ThoughtType
  confidence: number
  sort_status: SortStatus
  source: 'text' | 'voice'
  position_seed: number
  created_at: string
}

export interface User {
  id: string
  email: string
}

export function userDisplayName(user: User): string {
  const seededNames: Record<string, string> = {
    'alexa.guardrail@thoughtverse.app': 'Alexa John',
    'beth.guardrail@thoughtverse.app': 'Beth Carter',
  }
  if (seededNames[user.email]) return seededNames[user.email]

  const localPart = user.email.split('@')[0] ?? user.email
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

/** Until /api/areas loads (and as a safety net for unknown keys). */
export const BUILT_IN_AREAS: Area[] = [
  { key: 'work', label: 'Work', builtin: true, active: true },
  { key: 'business', label: 'Business', builtin: true, active: true },
  { key: 'growth', label: 'Growth', builtin: true, active: true },
  { key: 'health', label: 'Health', builtin: true, active: true },
  { key: 'relationships', label: 'Relationships', builtin: true, active: true },
  { key: 'friends', label: 'Friends', builtin: true, active: true },
  { key: 'admin', label: 'Life Admin', builtin: true, active: true },
  { key: 'miscellaneous', label: 'Drifting', builtin: true, active: true },
]

export function areaLabel(key: LifeArea, areas: Area[]): string {
  return areas.find((a) => a.key === key)?.label ?? key.replace(/_/g, ' ')
}

export const THOUGHT_TYPE_LABELS: Record<ThoughtType, string> = {
  todo: 'To-do',
  goal: 'Goal',
  idea: 'Idea',
  reminder: 'Reminder',
  worry: 'Worry',
  note: 'Note',
}
