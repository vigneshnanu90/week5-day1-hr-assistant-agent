import { ContactShadows, Environment, Html, Lightformer, OrbitControls, Sparkles } from '@react-three/drei'
import { COACHES } from '../coaches'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { AnimatePresence, motion } from 'framer-motion'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Color, type Group, type Mesh, type MeshStandardMaterial, type PerspectiveCamera, Vector3 } from 'three'
import { type AvatarMode, selectAvatarMode, useChatStore } from '../store/useChatStore'
import { Robot } from './Robot'

/** Height the camera looks at (upper chest of a 1.7 m avatar). */
const FOCUS_Y = 1.32

const MODE_COLORS: Record<AvatarMode, string> = {
  idle: '#38bdf8',
  listening: '#34d399',
  thinking: '#a78bfa',
  talking: '#22d3ee',
}

const MODE_LABELS: Record<AvatarMode, string> = {
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Thinking',
  talking: 'Speaking',
}

/** Glowing platform ring whose colour and spin follow the avatar's mode. */
function HaloPlatform() {
  const ring = useRef<Mesh>(null)
  const inner = useRef<Mesh>(null)
  const target = useMemo(() => new Color(), [])
  useFrame((state, delta) => {
    const mode = selectAvatarMode(useChatStore.getState())
    target.set(MODE_COLORS[mode])
    const speed = mode === 'thinking' ? 2.4 : mode === 'talking' ? 1.1 : 0.35
    for (const mesh of [ring.current, inner.current]) {
      if (!mesh) continue
      const mat = mesh.material as MeshStandardMaterial
      mat.color.lerp(target, delta * 3)
      mat.emissive.lerp(target, delta * 3)
      const pulse = mode === 'thinking' ? 1.6 + Math.sin(state.clock.elapsedTime * 6) * 0.6 : 1.2
      mat.emissiveIntensity = pulse
    }
    if (ring.current) ring.current.rotation.z += delta * speed
    if (inner.current) inner.current.rotation.z -= delta * speed * 0.6
  })
  return (
    <>
      {/* Floor disc (visible when zoomed out) */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.9, 64]} />
        <meshStandardMaterial color="#0b1224" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Holographic halo behind the shoulders */}
      <group position={[0, FOCUS_Y + 0.22, -0.6]}>
        <mesh ref={ring}>
          <ringGeometry args={[0.52, 0.535, 128, 1, 0, Math.PI * 1.55]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" toneMapped={false} transparent opacity={0.9} />
        </mesh>
        <mesh ref={inner}>
          <ringGeometry args={[0.44, 0.447, 128, 1, 0, Math.PI * 1.1]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" toneMapped={false} transparent opacity={0.6} />
        </mesh>
      </group>
    </>
  )
}

/** The current role's key skills orbit the avatar; click one to ask about it. */
function OrbitingSkills() {
  const group = useRef<Group>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const profile = useChatStore((s) => [...s.turns].reverse().find((t) => t.roleProfile)?.roleProfile)
  const busy = useChatStore((s) => s.busy)
  const send = useChatStore((s) => s.send)
  const skills = useMemo(() => profile?.must_have_skills.slice(0, 6) ?? [], [profile])
  const world = useMemo(() => new Vector3(), [])

  useFrame((_, delta) => {
    if (!group.current) return
    group.current.rotation.y += delta * 0.18
    group.current.children.forEach((child, i) => {
      child.getWorldPosition(world)
      const el = items.current[i]
      if (el) {
        const front = (world.z + 0.85) / 1.7 // 0 = behind avatar, 1 = in front
        el.style.opacity = String(0.15 + 0.85 * Math.max(0, Math.min(1, front)))
        el.style.pointerEvents = front > 0.45 ? 'auto' : 'none'
      }
    })
  })

  if (!skills.length) return null
  return (
    <group ref={group} position={[0, FOCUS_Y - 0.05, 0]}>
      {skills.map((skill, i) => {
        const angle = (i / skills.length) * Math.PI * 2
        const y = Math.sin(i * 1.7) * 0.28
        return (
          <group key={skill} position={[Math.sin(angle) * 0.85, y, Math.cos(angle) * 0.85]}>
            <Html center zIndexRange={[20, 0]}>
              <button
                ref={(el) => {
                  items.current[i] = el
                }}
                disabled={busy}
                onClick={() => send(`Give me interview questions that test "${skill}" for a ${profile?.title} role.`)}
                className="max-w-[170px] truncate whitespace-nowrap rounded-full border border-cyan-300/40 bg-slate-950/70 px-3 py-1 text-xs font-medium text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.35)] backdrop-blur transition hover:scale-110 hover:border-cyan-200 hover:bg-cyan-500/20"
                title={`Ask about ${skill}`}
              >
                {skill}
              </button>
            </Html>
          </group>
        )
      })}
    </group>
  )
}

/** Keep the avatar and platform framed whatever the panel's shape (tall desktop column or wide mobile strip). */
function CameraRig() {
  const { camera, size, controls } = useThree()
  useEffect(() => {
    // The canvas can measure 0x0 for a frame while the layout settles; a NaN camera
    // position would poison OrbitControls for good.
    if (!size.width || !size.height) return
    // Medium shot, like a video interview: from mid-thigh to just above the head,
    // wide enough for hand gestures.
    const aspect = size.width / size.height
    const halfFov = Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360)
    const distance = Math.min(6, Math.max(0.62 / (halfFov * aspect), 0.62 / halfFov))
    camera.position.set(0, FOCUS_Y + 0.08, distance)
    ;(controls as unknown as { update?: () => void } | null)?.update?.()
  }, [camera, size, controls])
  return null
}

export function AvatarStage() {
  const coach = COACHES[useChatStore((s) => s.coach)]
  const mode = useChatStore(selectAvatarMode)

  const caption = useChatStore((s) => s.caption)
  const activeRole = useChatStore((s) => s.activeRole)
  const stage = useChatStore((s) => [...s.turns].reverse().find((t) => t.pending)?.stage)

  return (
    <div className="relative h-full w-full">
      <Canvas shadows dpr={[1, 2]} camera={{ position: [0, FOCUS_Y, 3], fov: 30 }} gl={{ antialias: true, alpha: true }}>
        {/* Soft studio lighting for the robot's glossy shell: image-based light from virtual softboxes (no downloads). */}
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.2} color="#fff4e8" position={[1.6, 2.2, 2.4]} scale={[2.2, 2.2, 1]} target={[0, 1.4, 0]} />
          <Lightformer form="rect" intensity={0.9} color="#e6f0ff" position={[-2.2, 1.6, 2]} scale={[2, 2, 1]} target={[0, 1.4, 0]} />
          <Lightformer form="ring" intensity={1.6} color="#7dd3fc" position={[-1.5, 1.8, -2]} scale={1.5} target={[0, 1.4, 0]} />
          <Lightformer form="ring" intensity={1.4} color="#a78bfa" position={[1.6, 1.6, -2]} scale={1.5} target={[0, 1.4, 0]} />
        </Environment>
        <ambientLight intensity={0.45} />
        <directionalLight position={[0, 1.8, 3]} intensity={0.9} color="#ffffff" />
        <directionalLight position={[1.5, 3, 2.5]} intensity={1.4} color="#fff1e0" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
        <directionalLight position={[-1.8, 2, -1.5]} intensity={1.2} color="#7dd3fc" />
        <Suspense fallback={null}>
          <Robot />
          <OrbitingSkills />
        </Suspense>
        <HaloPlatform />
        <ContactShadows position={[0, 0.01, 0]} opacity={0.5} scale={3} blur={2.2} far={2} />
        <Sparkles count={50} scale={[4, 3, 3]} position={[0, 1.6, -1.2]} size={1.8} speed={0.3} color="#7dd3fc" opacity={0.5} />
        <CameraRig />
        <OrbitControls
          makeDefault
          target={[0, FOCUS_Y, 0]}
          enablePan={false}
          minDistance={1.1}
          maxDistance={6}
          minPolarAngle={Math.PI / 3}
          maxPolarAngle={Math.PI / 1.9}
          minAzimuthAngle={-Math.PI / 2.5}
          maxAzimuthAngle={Math.PI / 2.5}
          enableDamping
        />
      </Canvas>

      {/* Mode chip */}
      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/50 px-3 py-1.5 text-xs text-slate-200 backdrop-blur">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: MODE_COLORS[mode] }} />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: MODE_COLORS[mode] }} />
        </span>
        {coach.name} · {MODE_LABELS[mode]}
      </div>


      {/* Holographic role badge */}
      <AnimatePresence>
        {activeRole && (
          <motion.div
            key={activeRole}
            initial={{ opacity: 0, y: -12, rotateX: 40 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="pointer-events-none absolute right-4 top-4 max-w-[60%] rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-right shadow-[0_0_30px_rgba(34,211,238,0.25)] backdrop-blur"
          >
            <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-200/80">Exploring role</div>
            <div className="truncate text-sm font-semibold text-white">{activeRole}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Caption / thinking label */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center px-6">
        <AnimatePresence mode="wait">
          {caption ? (
            <motion.p
              key={caption}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="max-w-xl rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-center text-sm leading-relaxed text-slate-100 shadow-xl backdrop-blur"
            >
              {caption}
            </motion.p>
          ) : stage ? (
            <motion.p
              key={stage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 rounded-full border border-violet-300/30 bg-violet-500/15 px-4 py-2 text-xs text-violet-100 backdrop-blur"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-300" />
              {stage}…
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
}
