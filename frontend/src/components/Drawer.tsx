import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { useChatStore } from '../store/useChatStore'
import type { SavedPrepSummary } from '../types'

const fmt = (iso: string) => new Date(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`).toLocaleString()

export function Drawer() {
  const { drawer, setDrawer, restore, setViewingPrep, sessionId } = useChatStore()
  const [preps, setPreps] = useState<SavedPrepSummary[] | null>(null)
  const [sessions, setSessions] = useState<{ id: string; title: string; created_at: string }[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setError('')
    if (drawer === 'saved') api.listPreps().then(setPreps).catch(() => setError('Could not load saved prep sheets.'))
    if (drawer === 'history') api.sessions().then(setSessions).catch(() => setError('Could not load chat history.'))
  }, [drawer])

  const remove = async (id: string) => {
    await api.deletePrep(id)
    setPreps((p) => p?.filter((x) => x.id !== id) ?? null)
  }

  return (
    <AnimatePresence>
      {drawer !== 'closed' && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDrawer('closed')}
          />
          <motion.aside
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-white/10 bg-slate-950/95 shadow-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex gap-1 rounded-lg bg-white/5 p-1">
                {(['saved', 'history'] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => setDrawer(d)}
                    className={`rounded-md px-3 py-1 text-xs ${drawer === d ? 'bg-white/15 text-white' : 'text-slate-400'}`}
                  >
                    {d === 'saved' ? 'Saved prep sheets' : 'Past chats'}
                  </button>
                ))}
              </div>
              <button onClick={() => setDrawer('closed')} className="text-slate-400 hover:text-white" aria-label="Close">
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {error && <p className="text-sm text-rose-300">{error}</p>}
              {drawer === 'saved' &&
                (preps?.length ? (
                  <ul className="space-y-2">
                    {preps.map((p) => (
                      <li key={p.id} className="glass flex items-center justify-between gap-2 rounded-xl p-3">
                        <button
                          className="min-w-0 flex-1 text-left"
                          onClick={() => api.getPrep(p.id).then(setViewingPrep)}
                        >
                          <div className="truncate text-sm font-medium text-white">{p.role_title}</div>
                          <div className="text-[11px] text-slate-400">
                            {p.questions} questions · {fmt(p.created_at)}
                          </div>
                        </button>
                        <button onClick={() => remove(p.id)} className="text-xs text-slate-500 hover:text-rose-300" title="Delete">
                          🗑
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  preps && <p className="text-sm text-slate-400">No saved prep sheets yet. Use “★ Save prep sheet” under an answer.</p>
                ))}
              {drawer === 'history' &&
                (sessions?.length ? (
                  <ul className="space-y-2">
                    {sessions.map((s) => (
                      <li key={s.id}>
                        <button
                          onClick={() => restore(s.id)}
                          className={`glass w-full rounded-xl p-3 text-left hover:border-cyan-300/40 ${s.id === sessionId ? 'border-cyan-300/40' : ''}`}
                        >
                          <div className="truncate text-sm text-white">{s.title || 'Untitled chat'}</div>
                          <div className="text-[11px] text-slate-400">{fmt(s.created_at)}</div>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  sessions && <p className="text-sm text-slate-400">No past chats yet.</p>
                ))}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
