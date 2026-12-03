import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import { useChatStore } from '../store/useChatStore'
import type { RoleHit } from '../types'

// Minimal typing for the (still prefixed) Web Speech recognition API.
type Recognition = {
  lang: string
  interimResults: boolean
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onend: () => void
  start: () => void
  stop: () => void
}
const RecognitionCtor: (new () => Recognition) | undefined =
  (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
    .SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition

export function Composer() {
  const [text, setText] = useState('')
  const [hits, setHits] = useState<RoleHit[]>([])
  const [highlight, setHighlight] = useState(-1)
  const [listening, setListening] = useState(false)
  const recognition = useRef<Recognition | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const { send, busy, cancel, setTyping } = useChatStore()

  // Autocomplete role titles from the O*NET index while the user types a short phrase.
  useEffect(() => {
    const q = text.trim()
    if (q.length < 2 || q.split(/\s+/).length > 4) {
      setHits([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api
        .searchRoles(q, controller.signal)
        .then((r) => {
          setHits(r)
          setHighlight(-1)
        })
        .catch(() => {})
    }, 160)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [text])

  const submit = (value = text) => {
    if (!value.trim() || busy) return
    send(value)
    setText('')
    setHits([])
  }

  const pick = (hit: RoleHit) => submit(`Tell me about the ${hit.matched_title ?? hit.title} role and prepare me for the interview.`)

  const toggleMic = () => {
    if (!RecognitionCtor) return
    if (listening) {
      recognition.current?.stop()
      return
    }
    const rec = new RecognitionCtor()
    rec.lang = 'en-US'
    rec.interimResults = true
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join('')
      setText(transcript)
    }
    rec.onend = () => setListening(false)
    recognition.current = rec
    setListening(true)
    setTyping(true)
    rec.start()
  }

  return (
    <div className="relative">
      <AnimatePresence>
        {hits.length > 0 && (
          <motion.ul
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="absolute inset-x-0 bottom-full mb-2 overflow-hidden rounded-xl border border-white/10 bg-slate-900/95 shadow-2xl backdrop-blur"
            role="listbox"
          >
            <li className="px-3 pt-2 text-[10px] uppercase tracking-[0.2em] text-slate-500">Matching roles · O*NET</li>
            {hits.map((hit, i) => (
              <li key={hit.code}>
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(hit)}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${
                    i === highlight ? 'bg-cyan-400/15 text-white' : 'text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <span className="truncate">
                    {hit.matched_title ?? hit.title}
                    {hit.matched_title && <span className="ml-2 text-xs text-slate-500">({hit.title})</span>}
                  </span>
                  {hit.has_interview_bank && (
                    <span className="shrink-0 rounded border border-fuchsia-300/30 px-1.5 text-[10px] text-fuchsia-200">Q bank</span>
                  )}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      <div className="glass flex items-end gap-2 rounded-2xl p-2 focus-within:border-cyan-300/50 focus-within:shadow-[0_0_0_3px_rgba(34,211,238,0.12)]">
        <textarea
          ref={input}
          rows={1}
          value={text}
          placeholder="Ask about any job… e.g. “Prepare me for a Data Analyst interview”"
          onChange={(e) => {
            setText(e.target.value)
            setTyping(e.target.value.length > 0)
          }}
          onFocus={() => text && setTyping(true)}
          onBlur={() => setTyping(false)}
          onKeyDown={(e) => {
            if (hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault()
              setHighlight((h) => (e.key === 'ArrowDown' ? Math.min(hits.length - 1, h + 1) : Math.max(-1, h - 1)))
            } else if (e.key === 'Escape') {
              setHits([])
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              if (highlight >= 0 && hits[highlight]) pick(hits[highlight])
              else submit()
            }
          }}
          className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
        />
        {RecognitionCtor && (
          <button
            onClick={toggleMic}
            title={listening ? 'Stop listening' : 'Speak your question'}
            className={`grid h-10 w-10 place-items-center rounded-xl border transition ${
              listening ? 'animate-pulse border-rose-300/60 bg-rose-500/20 text-rose-100' : 'border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            🎙
          </button>
        )}
        {busy ? (
          <button onClick={cancel} className="h-10 rounded-xl border border-white/15 px-4 text-sm text-slate-200 hover:bg-white/10">
            Stop
          </button>
        ) : (
          <button
            onClick={() => submit()}
            disabled={!text.trim()}
            className="h-10 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 px-4 text-sm font-semibold text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.35)] transition hover:brightness-110 disabled:opacity-40 disabled:shadow-none"
          >
            Ask
          </button>
        )}
      </div>
    </div>
  )
}
