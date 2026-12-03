import { create } from 'zustand'
import { api, streamChat } from '../api/client'
import { speaker } from '../three/speech'
import { COACHES, type CoachId } from '../coaches'
import type { ChatTurn, Meta, SavedPrep, TurnResult } from '../types'

export type Gesture = 'wave' | 'yes' | 'thumbs' | 'no' | null
export type AvatarMode = 'idle' | 'listening' | 'thinking' | 'talking'

const SESSION_KEY = 'hr-assistant-session'
const VOICE_KEY = 'hr-assistant-voice'
const savedCoach: CoachId = 'robot'

const uid = () => Math.random().toString(36).slice(2, 10)

interface ChatState {
  sessionId: string | null
  turns: ChatTurn[]
  busy: boolean
  typing: boolean
  speaking: boolean
  caption: string
  gesture: Gesture
  voiceEnabled: boolean
  coach: CoachId
  meta: Meta | null
  drawer: 'closed' | 'saved' | 'history'
  viewingPrep: SavedPrep | null
  activeRole: string
  controller: AbortController | null

  send: (text: string) => Promise<void>
  cancel: () => void
  newChat: () => void
  restore: (sessionId?: string) => Promise<void>
  setTyping: (typing: boolean) => void
  setGesture: (gesture: Gesture) => void
  toggleVoice: () => void
  setDrawer: (drawer: ChatState['drawer']) => void
  setViewingPrep: (prep: SavedPrep | null) => void
  loadMeta: () => Promise<void>
}

function turnFromResult(result: TurnResult): ChatTurn {
  return {
    id: uid(),
    role: 'assistant',
    text: result.reply,
    roleTitle: result.role_title,
    roleProfile: result.role_profile,
    interviewPrep: result.interview_prep,
    sources: result.sources,
    referenceTitle: result.reference_title,
  }
}

export const useChatStore = create<ChatState>((set, get) => {
  speaker.onChange((speaking, caption) => set({ speaking, caption }))
  speaker.voiceEnabled = localStorage.getItem(VOICE_KEY) === 'on'
  speaker.voicePattern = COACHES[savedCoach].voicePattern

  const patch = (id: string, change: Partial<ChatTurn> | ((t: ChatTurn) => Partial<ChatTurn>)) =>
    set((s) => ({
      turns: s.turns.map((t) => (t.id === id ? { ...t, ...(typeof change === 'function' ? change(t) : change) } : t)),
    }))

  return {
    sessionId: localStorage.getItem(SESSION_KEY),
    turns: [],
    busy: false,
    typing: false,
    speaking: false,
    caption: '',
    gesture: 'wave',
    voiceEnabled: speaker.voiceEnabled,
    coach: savedCoach,
    meta: null,
    drawer: 'closed',
    viewingPrep: null,
    activeRole: '',
    controller: null,

    async send(text) {
      const message = text.trim()
      if (!message || get().busy) return
      speaker.stop()
      const assistantId = uid()
      const controller = new AbortController()
      set((s) => ({
        busy: true,
        typing: false,
        controller,
        turns: [
          ...s.turns,
          { id: uid(), role: 'user', text: message },
          { id: assistantId, role: 'assistant', text: '', pending: true, stage: 'Understanding your question', errors: [] },
        ],
      }))

      try {
        await streamChat(
          message,
          get().sessionId,
          ({ event, data }) => {
            switch (event) {
              case 'session':
                localStorage.setItem(SESSION_KEY, data.session_id)
                set({ sessionId: data.session_id })
                break
              case 'status':
                patch(assistantId, { stage: data.label })
                break
              case 'intent':
                patch(assistantId, {
                  roleTitle: data.role_title,
                  expecting:
                    data.intent === 'off_topic' || data.intent === 'greeting' || !data.role_title
                      ? { role: false, prep: false }
                      : { role: data.wants_role_profile, prep: data.wants_interview_prep },
                })
                if (data.role_title) set({ activeRole: data.role_title })
                if (data.intent === 'off_topic') set({ gesture: 'no' })
                break
              case 'say':
                patch(assistantId, (t) => (t.text ? {} : { text: data.text }))
                speaker.say(data.text)
                break
              case 'sources':
                patch(assistantId, { sources: data.sources, referenceTitle: data.reference_title })
                break
              case 'role_profile':
                patch(assistantId, { roleProfile: data })
                set({ gesture: 'yes' })
                break
              case 'interview_prep':
                patch(assistantId, { interviewPrep: data })
                break
              case 'error':
                patch(assistantId, (t) => ({ errors: [...(t.errors ?? []), data.message] }))
                break
              case 'done': {
                patch(assistantId, { pending: false, stage: undefined })
                const turn = get().turns.find((t) => t.id === assistantId)
                if (turn?.roleProfile || turn?.interviewPrep) set({ gesture: 'thumbs' })
                break
              }
            }
          },
          controller.signal,
        )
      } catch (err) {
        if (!controller.signal.aborted) {
          patch(assistantId, (t) => ({
            errors: [...(t.errors ?? []), 'Could not reach the assistant. Is the backend running on port 8000?'],
          }))
          console.error(err)
        }
      } finally {
        patch(assistantId, { pending: false, stage: undefined })
        set({ busy: false, controller: null })
      }
    },

    cancel() {
      get().controller?.abort()
      speaker.stop()
    },

    newChat() {
      get().cancel()
      localStorage.removeItem(SESSION_KEY)
      set({ sessionId: null, turns: [], activeRole: '', gesture: 'wave', drawer: 'closed' })
    },

    async restore(sessionId) {
      const id = sessionId ?? get().sessionId
      if (!id) return
      try {
        const session = await api.session(id)
        const turns: ChatTurn[] = session.messages.map((m) =>
          m.role === 'assistant' && m.payload
            ? turnFromResult(m.payload)
            : { id: uid(), role: m.role, text: m.content },
        )
        const lastRole = [...turns].reverse().find((t) => t.roleTitle)?.roleTitle ?? ''
        localStorage.setItem(SESSION_KEY, id)
        set({ sessionId: id, turns, activeRole: lastRole, drawer: 'closed' })
      } catch {
        localStorage.removeItem(SESSION_KEY)
        set({ sessionId: null })
      }
    },

    setTyping: (typing) => set({ typing }),
    setGesture: (gesture) => set({ gesture }),
    toggleVoice() {
      const voiceEnabled = !get().voiceEnabled
      speaker.voiceEnabled = voiceEnabled
      if (!voiceEnabled) speaker.stop()
      localStorage.setItem(VOICE_KEY, voiceEnabled ? 'on' : 'off')
      set({ voiceEnabled })
    },
    setDrawer: (drawer) => set({ drawer }),
    setViewingPrep: (viewingPrep) => set({ viewingPrep, drawer: 'closed' }),
    async loadMeta() {
      try {
        set({ meta: await api.meta() })
      } catch {
        set({ meta: null })
      }
    },
  }
})

/** The currently selected coach (name, model, voice). */
export const useCoach = () => COACHES[useChatStore((s) => s.coach)]

/** What the avatar should be doing right now, from the chat state. */
export function selectAvatarMode(s: ChatState): AvatarMode {
  if (s.speaking) return 'talking'
  if (s.busy) return 'thinking'
  if (s.typing) return 'listening'
  return 'idle'
}
