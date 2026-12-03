import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import type { Category, Difficulty, InterviewPrep, InterviewQA } from '../types'

const CATEGORY_LABELS: Record<Category | 'all', string> = {
  all: 'All',
  technical: 'Technical',
  behavioural: 'Behavioural',
  hr: 'HR',
}

const DIFFICULTY_STYLES: Record<Difficulty, string> = {
  easy: 'bg-emerald-400/15 text-emerald-200 border-emerald-300/30',
  medium: 'bg-amber-400/15 text-amber-200 border-amber-300/30',
  hard: 'bg-rose-400/15 text-rose-200 border-rose-300/30',
}

function FlipQACard({ qa, index }: { qa: InterviewQA; index: number }) {
  const [flipped, setFlipped] = useState(false)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: index * 0.04 }}
      className="flip-scene"
    >
      <button
        onClick={() => setFlipped((f) => !f)}
        aria-pressed={flipped}
        className={`flip-card relative w-full text-left ${flipped ? 'is-flipped' : ''}`}
      >
        {/* Front: the question */}
        <div className="flip-face glass flex min-h-[188px] flex-col rounded-2xl p-4 hover:border-cyan-300/40">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-cyan-300">Q{index + 1}</span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wider text-slate-300">
              {qa.category}
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${DIFFICULTY_STYLES[qa.difficulty]}`}>
              {qa.difficulty}
            </span>
          </div>
          <p className="mt-3 flex-1 text-[15px] font-medium leading-snug text-white">{qa.question}</p>
          <span className="mt-3 text-xs text-slate-400">Think of your answer, then tap to reveal ↻</span>
        </div>
        {/* Back: the model answer */}
        <div className="flip-face flip-back absolute inset-0 flex flex-col overflow-y-auto rounded-2xl border border-cyan-300/30 bg-gradient-to-br from-cyan-950/90 to-violet-950/90 p-4">
          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-200">Model answer</div>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{qa.model_answer}</p>
          <div className="mt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-200">What they look for</div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{qa.what_they_look_for}</p>
        </div>
      </button>
    </motion.div>
  )
}

export function InterviewDeck({ prep }: { prep: InterviewPrep }) {
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all')
  const [checked, setChecked] = useState<Set<number>>(new Set())

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: prep.questions.length }
    for (const q of prep.questions) c[q.category] = (c[q.category] ?? 0) + 1
    return c
  }, [prep])

  const visible = prep.questions
    .map((qa, i) => ({ qa, i }))
    .filter(({ qa }) => (category === 'all' || qa.category === category) && (difficulty === 'all' || qa.difficulty === difficulty))

  const progress = prep.prep_checklist.length ? checked.size / prep.prep_checklist.length : 0

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass overflow-hidden rounded-2xl"
    >
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-violet-500/20 to-fuchsia-500/10 px-5 py-4">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-violet-200/80">Interview prep</div>
          <h3 className="mt-0.5 text-lg font-semibold text-white">{prep.role_title}</h3>
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-950/40 p-1">
          {(Object.keys(CATEGORY_LABELS) as (Category | 'all')[]).map((c) =>
            counts[c] || c === 'all' ? (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`relative rounded-lg px-3 py-1 text-xs transition ${category === c ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {category === c && (
                  <motion.span layoutId={`tab-${prep.role_title}`} className="absolute inset-0 rounded-lg bg-white/10" />
                )}
                <span className="relative">
                  {CATEGORY_LABELS[c]} <span className="text-slate-500">{counts[c] ?? 0}</span>
                </span>
              </button>
            ) : null,
          )}
        </div>
      </header>

      <div className="flex items-center gap-2 px-5 pt-4 text-xs text-slate-400">
        Difficulty:
        {(['all', 'easy', 'medium', 'hard'] as const).map((d) => (
          <button
            key={d}
            onClick={() => setDifficulty(d)}
            className={`rounded-full border px-2.5 py-0.5 capitalize transition ${
              difficulty === d ? 'border-cyan-300/60 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-2">
        <AnimatePresence mode="popLayout">
          {visible.map(({ qa, i }) => (
            <FlipQACard key={qa.question} qa={qa} index={i} />
          ))}
        </AnimatePresence>
        {!visible.length && <p className="text-sm text-slate-400">No questions match these filters.</p>}
      </div>

      <div className="border-t border-white/10 px-5 py-4">
        <div className="flex items-center justify-between">
          <h4 className="card-label">Preparation checklist</h4>
          <span className="text-xs text-slate-400">
            {checked.size}/{prep.prep_checklist.length} done
          </span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
          <motion.div className="h-full bg-gradient-to-r from-cyan-400 to-violet-400" animate={{ width: `${progress * 100}%` }} />
        </div>
        <ul className="mt-3 space-y-1.5">
          {prep.prep_checklist.map((step, i) => (
            <li key={step}>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-200">
                <input
                  type="checkbox"
                  checked={checked.has(i)}
                  onChange={() =>
                    setChecked((prev) => {
                      const next = new Set(prev)
                      if (next.has(i)) next.delete(i)
                      else next.add(i)
                      return next
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-cyan-400"
                />
                <span className={checked.has(i) ? 'text-slate-500 line-through' : ''}>{step}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </motion.section>
  )
}
