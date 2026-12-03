import type { Meta, RoleHit, SavedPrep, SavedPrepSummary, TurnResult } from '../types'

export interface StreamEvent {
  event: string
  data: any // eslint-disable-line @typescript-eslint/no-explicit-any
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

/** POST a chat message and call `onEvent` for every Server-Sent Event. */
export async function streamChat(
  message: string,
  sessionId: string | null,
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ message, session_id: sessionId }),
    signal,
  })
  if (!res.ok || !res.body) throw new Error(`Chat request failed (${res.status})`)

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value.replace(/\r\n/g, '\n')
    let split: number
    while ((split = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, split)
      buffer = buffer.slice(split + 2)
      let event = 'message'
      const data: string[] = []
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
      }
      if (data.length) onEvent({ event, data: JSON.parse(data.join('\n')) })
    }
  }
}

export const api = {
  meta: () => fetch('/api/meta').then(json<Meta>),
  searchRoles: (q: string, signal?: AbortSignal) =>
    fetch(`/api/roles?q=${encodeURIComponent(q)}&limit=6`, { signal }).then(json<RoleHit[]>),
  session: (id: string) =>
    fetch(`/api/sessions/${id}`).then(
      json<{ id: string; title: string; messages: { role: 'user' | 'assistant'; content: string; payload: TurnResult | null }[] }>,
    ),
  sessions: () => fetch('/api/sessions').then(json<{ id: string; title: string; created_at: string }[]>),
  savePrep: (body: Omit<SavedPrep, 'id' | 'created_at'>) =>
    fetch('/api/prep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(json<SavedPrep>),
  listPreps: () => fetch('/api/prep').then(json<SavedPrepSummary[]>),
  getPrep: (id: string) => fetch(`/api/prep/${id}`).then(json<SavedPrep>),
  deletePrep: (id: string) => fetch(`/api/prep/${id}`, { method: 'DELETE' }).then(json<void>),
}
