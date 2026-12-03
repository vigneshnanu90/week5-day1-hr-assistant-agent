import { lazy, Suspense, useEffect } from 'react'
import { ChatPanel } from './components/ChatPanel'
import { Drawer } from './components/Drawer'
import { Header } from './components/Header'
import { PrepViewer } from './components/PrepViewer'
import { useChatStore } from './store/useChatStore'

// three.js is large; load the 3D stage separately so the chat is usable at once.
const AvatarStage = lazy(() => import('./three/AvatarStage').then((m) => ({ default: m.AvatarStage })))

export default function App() {
  const restore = useChatStore((s) => s.restore)
  const loadMeta = useChatStore((s) => s.loadMeta)

  useEffect(() => {
    loadMeta()
    // ?session=<id> opens a past chat by link; otherwise resume the last one.
    restore(new URLSearchParams(window.location.search).get('session') ?? undefined)
  }, [loadMeta, restore])

  return (
    <div className="app-bg flex h-dvh flex-col overflow-hidden text-slate-100 lg:flex-row">
      <section className="relative h-[38vh] shrink-0 lg:h-full lg:w-[42%]">
        <div className="stage-glow absolute inset-0" />
        <Suspense fallback={<div className="grid h-full place-items-center text-sm text-slate-400">Loading 3D stage…</div>}>
          <AvatarStage />
        </Suspense>
      </section>
      <section className="flex min-h-0 flex-1 flex-col border-white/5 bg-slate-950/40 backdrop-blur-sm lg:border-l">
        <Header />
        <div className="min-h-0 flex-1">
          <ChatPanel />
        </div>
      </section>
      <Drawer />
      <PrepViewer />
    </div>
  )
}
