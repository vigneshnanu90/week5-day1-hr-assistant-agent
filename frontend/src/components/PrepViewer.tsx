import { AnimatePresence, motion } from 'framer-motion'
import { downloadMarkdown, printPrep } from '../lib/exportPrep'
import { useChatStore } from '../store/useChatStore'
import { InterviewDeck } from './InterviewDeck'
import { RoleCard } from './RoleCard'

/** Full-screen view of a saved prep sheet. */
export function PrepViewer() {
  const prep = useChatStore((s) => s.viewingPrep)
  const close = useChatStore((s) => s.setViewingPrep)
  return (
    <AnimatePresence>
      {prep && (
        <motion.div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-md sm:p-10"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => e.target === e.currentTarget && close(null)}
        >
          <motion.div initial={{ y: 30, scale: 0.97 }} animate={{ y: 0, scale: 1 }} className="mx-auto max-w-4xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-white">★ {prep.role_title}</h2>
              <div className="flex gap-2">
                <button
                  onClick={() => downloadMarkdown(prep.role_title, prep.role_profile, prep.interview_prep)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                >
                  ⤓ Markdown
                </button>
                <button
                  onClick={() => printPrep(prep.role_title, prep.role_profile, prep.interview_prep)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                >
                  ⎙ Print / PDF
                </button>
                <button onClick={() => close(null)} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15">
                  Close
                </button>
              </div>
            </div>
            {prep.role_profile && <RoleCard profile={prep.role_profile} interactive={false} />}
            {prep.interview_prep && <InterviewDeck prep={prep.interview_prep} />}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
