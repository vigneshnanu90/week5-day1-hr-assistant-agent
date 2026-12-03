import { useChatStore, useCoach } from '../store/useChatStore'
import { speaker } from '../three/speech'

export function Header() {
  const { meta, voiceEnabled, toggleVoice, newChat, setDrawer, turns } = useChatStore()
  const coach = useCoach()
  return (
    <header className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3 sm:px-6">
      <div className="flex items-center gap-3">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-400 to-violet-500 text-lg shadow-[0_0_20px_rgba(34,211,238,0.4)]">
          ✦
        </div>
        <div>
          <h1 className="text-sm font-semibold text-white">RoleReady</h1>
          <p className="text-[11px] text-slate-400">
            {meta
              ? `${meta.roles} roles · ${meta.vector_search ? 'semantic search on' : 'title search'} · ${meta.model}`
              : 'Job roles & interview prep'}
          </p>
        </div>
      </div>
      <nav className="flex items-center gap-1.5">
        {speaker.supported && (
          <button
            onClick={toggleVoice}
            title={voiceEnabled ? `Mute ${coach.name}` : `Let ${coach.name} speak`}
            className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
              voiceEnabled ? 'border-cyan-300/50 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-slate-300 hover:bg-white/5'
            }`}
          >
            {voiceEnabled ? '🔊 Voice on' : '🔈 Voice off'}
          </button>
        )}
        <button onClick={() => setDrawer('saved')} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/5">
          ★ Saved
        </button>
        <button onClick={() => setDrawer('history')} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/5">
          History
        </button>
        {turns.length > 0 && (
          <button onClick={newChat} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/15">
            + New
          </button>
        )}
      </nav>
      {meta && !meta.api_key_configured && (
        <div className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 py-1.5 text-center text-xs font-medium text-slate-950">
          OPENAI_API_KEY is not set on the server. Add it to the .env file and restart the backend.
        </div>
      )}
    </header>
  )
}
