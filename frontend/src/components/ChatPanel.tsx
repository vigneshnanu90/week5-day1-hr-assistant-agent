import { motion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { useChatStore } from '../store/useChatStore'
import { AssistantMessage } from './AssistantMessage'
import { Composer } from './Composer'
import { Welcome } from './Welcome'

export function ChatPanel() {
  const turns = useChatStore((s) => s.turns)
  const scroller = useRef<HTMLDivElement>(null)
  const lastUserId = [...turns].reverse().find((t) => t.role === 'user')?.id

  // Scroll so the newest question sits at the top; the answer streams in below it.
  useEffect(() => {
    if (!lastUserId) return
    document.getElementById(`turn-${lastUserId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [lastUserId])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
        {turns.length === 0 ? (
          <Welcome />
        ) : (
          <div className="space-y-6 py-6">
            {turns.map((turn, i) =>
              turn.role === 'user' ? (
                <motion.div
                  id={`turn-${turn.id}`}
                  key={turn.id}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex scroll-mt-4 justify-end"
                >
                  <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-gradient-to-br from-cyan-500/80 to-sky-600/80 px-4 py-2.5 text-sm text-white shadow-lg">
                    {turn.text}
                  </p>
                </motion.div>
              ) : (
                <AssistantMessage key={turn.id} turn={turn} isLast={i === turns.length - 1} />
              ),
            )}
            <div className="h-[40vh]" aria-hidden />
          </div>
        )}
      </div>
      <div className="border-t border-white/5 px-4 pb-4 pt-3 sm:px-6">
        <Composer />
        <p className="mt-2 text-center text-[11px] text-slate-500">
          AI-generated guidance. Verify details with real job postings. Role data: O*NET (CC BY 4.0).
        </p>
      </div>
    </div>
  )
}
