import { motion } from 'framer-motion'
import { useState } from 'react'
import { api } from '../api/client'
import { downloadMarkdown, printPrep } from '../lib/exportPrep'
import { useChatStore, useCoach } from '../store/useChatStore'
import type { ChatTurn } from '../types'
import { InterviewDeck } from './InterviewDeck'
import { RoleCard } from './RoleCard'

function Skeleton({ label }: { label: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span className="h-2 w-2 animate-ping rounded-full bg-violet-400" />
        {label}
      </div>
      <div className="mt-4 space-y-2">
        {[80, 95, 60].map((w) => (
          <div key={w} className="shimmer h-3 rounded" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  )
}

function ActionButton({ onClick, children, disabled }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 transition hover:border-cyan-300/50 hover:bg-cyan-400/10 disabled:opacity-40"
    >
      {children}
    </button>
  )
}

export function AssistantMessage({ turn, isLast }: { turn: ChatTurn; isLast: boolean }) {
  const send = useChatStore((s) => s.send)
  const busy = useChatStore((s) => s.busy)
  const coach = useCoach()
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const title = turn.roleProfile?.title ?? turn.interviewPrep?.role_title ?? turn.roleTitle ?? 'Role'
  const hasCards = Boolean(turn.roleProfile || turn.interviewPrep)

  const save = async () => {
    setSaved('saving')
    try {
      await api.savePrep({
        role_title: title,
        role_profile: turn.roleProfile ?? null,
        interview_prep: turn.interviewPrep ?? null,
        notes: '',
      })
      setSaved('saved')
    } catch {
      setSaved('error')
    }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
      <div className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-violet-500 text-xs font-bold text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.5)]">
        {coach.name}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        {turn.text ? (
          <p className="inline-block rounded-2xl rounded-tl-sm border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm leading-relaxed text-slate-100">
            {turn.text}
          </p>
        ) : (
          turn.pending && (
            <div className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-300" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
            </div>
          )
        )}

        {turn.sources && turn.sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            Grounded in:
            {turn.sources.map((s) => (
              <span
                key={s.id}
                title={s.score != null ? `similarity ${s.score}` : 'exact title match'}
                className={`rounded-md border px-2 py-0.5 ${
                  s.kind === 'onet' ? 'border-sky-300/30 bg-sky-400/10 text-sky-200' : 'border-fuchsia-300/30 bg-fuchsia-400/10 text-fuchsia-200'
                }`}
              >
                {s.label}
              </span>
            ))}
          </div>
        )}

        {turn.roleProfile ? (
          <RoleCard profile={turn.roleProfile} interactive={isLast} />
        ) : (
          turn.pending && turn.expecting?.role && <Skeleton label="Role analyst is writing the role profile…" />
        )}
        {turn.interviewPrep ? (
          <InterviewDeck prep={turn.interviewPrep} />
        ) : (
          turn.pending && turn.expecting?.prep && <Skeleton label="Interview coach is preparing questions…" />
        )}

        {turn.errors?.map((e) => (
          <p key={e} className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
            {e}
          </p>
        ))}

        {hasCards && !turn.pending && (
          <div className="flex flex-wrap gap-2">
            <ActionButton onClick={save} disabled={saved === 'saving' || saved === 'saved'}>
              {saved === 'saved' ? '✓ Saved' : saved === 'error' ? 'Retry save' : '★ Save prep sheet'}
            </ActionButton>
            <ActionButton onClick={() => downloadMarkdown(title, turn.roleProfile, turn.interviewPrep)}>⤓ Markdown</ActionButton>
            <ActionButton onClick={() => printPrep(title, turn.roleProfile, turn.interviewPrep)}>⎙ Print / PDF</ActionButton>
            {isLast && (
              <>
                <ActionButton disabled={busy} onClick={() => send('Give me harder questions for this role.')}>
                  🔥 Harder questions
                </ActionButton>
                <ActionButton disabled={busy} onClick={() => send('Give me more behavioural questions with STAR answers.')}>
                  + Behavioural
                </ActionButton>
                {!turn.roleProfile && (
                  <ActionButton disabled={busy} onClick={() => send('Describe this role and its responsibilities.')}>
                    Role details
                  </ActionButton>
                )}
                {!turn.interviewPrep && (
                  <ActionButton disabled={busy} onClick={() => send('Now prepare me for the interview for this role.')}>
                    Interview questions
                  </ActionButton>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
}
