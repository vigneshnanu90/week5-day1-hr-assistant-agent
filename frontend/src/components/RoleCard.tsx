import { motion } from 'framer-motion'
import { useChatStore } from '../store/useChatStore'
import type { RoleProfile } from '../types'

const container = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } }
const item = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }

function Chips({ items, tone }: { items: string[]; tone: 'cyan' | 'violet' | 'slate' }) {
  const styles = {
    cyan: 'border-cyan-300/30 bg-cyan-400/10 text-cyan-100',
    violet: 'border-violet-300/30 bg-violet-400/10 text-violet-100',
    slate: 'border-white/10 bg-white/5 text-slate-200',
  }[tone]
  return (
    <motion.ul variants={container} initial="hidden" animate="show" className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <motion.li key={s} variants={item} className={`rounded-full border px-2.5 py-0.5 text-xs ${styles}`}>
          {s}
        </motion.li>
      ))}
    </motion.ul>
  )
}

export function RoleCard({ profile, interactive = true }: { profile: RoleProfile; interactive?: boolean }) {
  const send = useChatStore((s) => s.send)
  const busy = useChatStore((s) => s.busy)

  return (
    <motion.section
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 160, damping: 20 }}
      className="glass overflow-hidden rounded-2xl"
    >
      <header className="relative border-b border-white/10 bg-gradient-to-r from-cyan-500/20 via-sky-500/10 to-violet-500/20 px-5 py-4">
        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-200/80">Role profile</div>
        <h3 className="mt-0.5 text-xl font-semibold text-white">{profile.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-200">{profile.summary}</p>
      </header>

      <div className="grid gap-5 p-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <h4 className="card-label">What you'll do</h4>
          <motion.ul variants={container} initial="hidden" animate="show" className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {profile.responsibilities.map((r) => (
              <motion.li key={r} variants={item} className="flex gap-2 text-sm text-slate-200">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300" />
                {r}
              </motion.li>
            ))}
          </motion.ul>
        </div>
        <div>
          <h4 className="card-label">Must-have skills</h4>
          <div className="mt-2"><Chips items={profile.must_have_skills} tone="cyan" /></div>
        </div>
        <div>
          <h4 className="card-label">Nice to have</h4>
          <div className="mt-2"><Chips items={profile.nice_to_have_skills} tone="violet" /></div>
        </div>
        <div>
          <h4 className="card-label">Tools & tech</h4>
          <div className="mt-2"><Chips items={profile.tools} tone="slate" /></div>
        </div>
        <div>
          <h4 className="card-label">Experience</h4>
          <p className="mt-2 text-sm text-slate-200">{profile.experience_level}</p>
        </div>
        <div className="md:col-span-2">
          <h4 className="card-label">Career path</h4>
          <ol className="mt-3 flex flex-wrap items-center gap-y-2">
            {profile.career_path.map((step, i) => (
              <li key={step} className="flex items-center">
                <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-100">{step}</span>
                {i < profile.career_path.length - 1 && <span className="mx-1.5 text-cyan-300/70">→</span>}
              </li>
            ))}
          </ol>
        </div>
        {interactive && profile.related_roles.length > 0 && (
          <div className="md:col-span-2">
            <h4 className="card-label">Explore related roles</h4>
            <div className="mt-2 flex flex-wrap gap-2">
              {profile.related_roles.map((r) => (
                <button
                  key={r}
                  disabled={busy}
                  onClick={() => send(`Tell me about the ${r} role and how to prepare for its interview.`)}
                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-100 transition hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-cyan-400/15 disabled:opacity-40"
                >
                  {r} ↗
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.section>
  )
}
