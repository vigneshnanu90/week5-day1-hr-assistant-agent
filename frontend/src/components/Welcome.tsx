import { motion } from 'framer-motion'
import { useChatStore, useCoach } from '../store/useChatStore'

const QUICK_ROLES = [
  { title: 'Data Analyst', emoji: '📊' },
  { title: 'Junior Python Developer', emoji: '🐍' },
  { title: 'DevOps Engineer', emoji: '⚙️' },
  { title: 'Product Manager', emoji: '🧭' },
  { title: 'HR Generalist', emoji: '🤝' },
  { title: 'UX Designer', emoji: '🎨' },
  { title: 'Registered Nurse', emoji: '🩺' },
  { title: 'Financial Analyst', emoji: '💹' },
]

const PROMPTS = [
  'What does a Cloud Architect do day to day?',
  'Give me hard technical questions for a Senior Java Developer',
  'How do I prepare for a Recruiter interview with no experience?',
]

export function Welcome() {
  const send = useChatStore((s) => s.send)
  const coach = useCoach()
  return (
    <div className="flex h-full flex-col justify-center py-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-300/80">Your AI interview coach</p>
        <h2 className="mt-2 text-3xl font-semibold leading-tight text-white sm:text-4xl">
          Understand any role.
          <br />
          <span className="bg-gradient-to-r from-cyan-300 to-violet-400 bg-clip-text text-transparent">Walk into the interview ready.</span>
        </h2>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-300">
          Ask {coach.name} about a job and get a clear role description, the skills that matter, and realistic interview
          questions with model answers, grounded in O*NET data on 900+ occupations.
        </p>
      </motion.div>

      <motion.div
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.15 } } }}
        className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {QUICK_ROLES.map((r) => (
          <motion.button
            key={r.title}
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => send(r.title)}
            className="glass group rounded-xl px-3 py-3 text-left transition hover:border-cyan-300/50"
          >
            <div className="text-xl">{r.emoji}</div>
            <div className="mt-1.5 text-sm font-medium text-slate-100 group-hover:text-white">{r.title}</div>
          </motion.button>
        ))}
      </motion.div>

      <div className="mt-6 space-y-2">
        <p className="text-xs text-slate-500">Or try:</p>
        {PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => send(p)}
            className="block w-full rounded-lg border border-white/5 px-3 py-2 text-left text-sm text-slate-300 transition hover:border-white/15 hover:bg-white/5 hover:text-white"
          >
            “{p}”
          </button>
        ))}
      </div>
    </div>
  )
}
