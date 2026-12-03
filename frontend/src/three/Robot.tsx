import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, CanvasTexture, Color, type Group, MathUtils, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial, SphereGeometry, SRGBColorSpace } from 'three'
import { type Gesture, selectAvatarMode, useChatStore } from '../store/useChatStore'
import { visemeAt } from './speech'

/**
 * The HR agent: a friendly white robot with a glossy black visor, glowing arc eyes,
 * a blue antenna bulb, glowing ear discs, black hands and an "HR" chest badge.
 * Built from primitives, so there is nothing to download.
 */

const WHITE = '#ffffff'
const BLACK = '#0b0f1e'
const BLUE = '#4364ff'
const EYE = '#8ff0ff'

const HEAD_Y = 1.5
const TORSO_Y = 0.98

const MODE_EYE: Record<string, string> = {
  idle: EYE,
  listening: '#9dffd6',
  thinking: '#c8b6ff',
  talking: EYE,
}

/** How long each one-shot gesture lasts (seconds). */
const GESTURE_SECONDS: Record<Exclude<Gesture, null>, number> = { wave: 2.4, yes: 1.4, no: 1.6, thumbs: 3 }

/** The blue "HR" badge, drawn once onto a canvas. */
function useBadgeTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 160
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = BLUE
    ctx.beginPath()
    ctx.roundRect(4, 4, 248, 152, 36)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 104px "Segoe UI", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('HR', 128, 86)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }, [])
}

/** A sphere pushed toward a rounded rectangle when seen from the front (the visor). */
function useVisorGeometry() {
  return useMemo(() => {
    const geo = new SphereGeometry(1, 96, 64)
    const pos = geo.attributes.position
    const squash = (v: number) => Math.sign(v) * Math.abs(v) ** 0.55
    for (let i = 0; i < pos.count; i++) pos.setXY(i, squash(pos.getX(i)), squash(pos.getY(i)))
    geo.computeVertexNormals()
    return geo
  }, [])
}

function Arm({ side, shoulder, elbow }: { side: 1 | -1; shoulder: React.RefObject<Group | null>; elbow: React.RefObject<Group | null> }) {
  return (
    <group ref={shoulder} position={[side * 0.27, TORSO_Y + 0.17, 0]}>
      <mesh castShadow>
        <sphereGeometry args={[0.075, 32, 32]} />
        <meshPhysicalMaterial color={WHITE} roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} />
      </mesh>
      <mesh position={[0, -0.11, 0]} castShadow>
        <capsuleGeometry args={[0.05, 0.12, 8, 24]} />
        <meshPhysicalMaterial color={WHITE} roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} />
      </mesh>
      <group ref={elbow} position={[0, -0.21, 0]}>
        <mesh>
          <sphereGeometry args={[0.048, 24, 24]} />
          <meshStandardMaterial color={BLACK} roughness={0.35} metalness={0.3} />
        </mesh>
        <mesh position={[0, -0.09, 0]} castShadow>
          <capsuleGeometry args={[0.046, 0.1, 8, 24]} />
          <meshPhysicalMaterial color={WHITE} roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} />
        </mesh>
        {/* Mitten hand with a thumb */}
        <group position={[0, -0.2, 0]}>
          <mesh scale={[1, 1.15, 0.8]} castShadow>
            <sphereGeometry args={[0.055, 32, 32]} />
            <meshPhysicalMaterial color={BLACK} roughness={0.3} clearcoat={1} />
          </mesh>
          <mesh position={[-side * 0.045, 0.015, 0.02]} rotation={[0, 0, side * 0.6]}>
            <capsuleGeometry args={[0.018, 0.03, 6, 12]} />
            <meshPhysicalMaterial color={BLACK} roughness={0.3} clearcoat={1} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

export function Robot() {
  const root = useRef<Group>(null)
  const head = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const mouth = useRef<Mesh>(null)
  const antenna = useRef<Mesh>(null)
  const ears = useRef<Mesh[]>([])
  const rShoulder = useRef<Group>(null)
  const rElbow = useRef<Group>(null)
  const lShoulder = useRef<Group>(null)
  const lElbow = useRef<Group>(null)
  const badge = useBadgeTexture()
  const visor = useVisorGeometry()
  const eyeColor = useMemo(() => new Color(EYE), [])

  // Start the clock for each one-shot gesture.
  const gesture = useChatStore((s) => s.gesture)
  const gestureStart = useRef<number | null>(null)
  useEffect(() => {
    gestureStart.current = gesture ? performance.now() : null
  }, [gesture])

  const s = useRef({ yaw: 0, pitch: 0, roll: 0, blink: 0, nextBlink: 2, mouth: 0, eyeLift: 0 })

  useFrame((three, delta) => {
    const t = three.clock.elapsedTime
    const st = s.current
    const state = useChatStore.getState()
    const mode = selectAvatarMode(state)
    const g = state.gesture
    const k = Math.min(1, delta * 5)
    const lerp = (a: number, b: number, f = k) => MathUtils.lerp(a, b, f)

    // Gesture progress (0..1); finished gestures are cleared.
    let p = 0
    if (g && gestureStart.current !== null) {
      p = (performance.now() - gestureStart.current) / 1000 / GESTURE_SECONDS[g]
      if (p >= 1) {
        state.setGesture(null)
        p = 0
      }
    }
    const envelope = Math.sin(Math.min(1, p) * Math.PI) // eases in and out of a gesture

    // Floating bob and gentle sway.
    if (root.current) {
      root.current.position.y = Math.sin(t * 1.6) * 0.015
      root.current.rotation.y = Math.sin(t * 0.4) * 0.04
    }

    // ---- Head: follow the cursor, plus mode and gesture motion ----
    let yaw = three.pointer.x * 0.35
    let pitch = -three.pointer.y * 0.15
    let roll = 0
    if (mode === 'listening') { yaw = 0.3; pitch = 0.1; roll = -0.1 }
    if (mode === 'thinking') { yaw = Math.sin(t * 0.6) * 0.12; pitch = -0.12; roll = 0.12 }
    if (mode === 'talking') { pitch += Math.sin(t * 5) * 0.03; roll = Math.sin(t * 2.2) * 0.04 }
    if (g === 'yes') pitch += Math.sin(p * Math.PI * 6) * 0.22 * envelope
    if (g === 'no') yaw += Math.sin(p * Math.PI * 6) * 0.35 * envelope
    if (g === 'wave') roll += 0.12 * envelope
    st.yaw = lerp(st.yaw, yaw)
    st.pitch = lerp(st.pitch, pitch)
    st.roll = lerp(st.roll, roll)
    if (head.current) head.current.rotation.set(st.pitch, st.yaw, st.roll)

    // ---- Eyes: blink, squash into happy arcs, colour per mode ----
    st.nextBlink -= delta
    if (st.nextBlink <= 0) { st.blink = 1; st.nextBlink = 2.5 + Math.random() * 4; if (Math.random() < 0.15) st.nextBlink = 0.25 }
    st.blink = Math.max(0, st.blink - delta * 7)
    const lid = Math.sin(Math.min(1, st.blink) * Math.PI)
    const happy = g === 'wave' || g === 'thumbs' || g === 'yes' ? 0.15 : 0
    st.eyeLift = lerp(st.eyeLift, happy, Math.min(1, delta * 4))
    if (eyes.current) {
      eyes.current.scale.y = Math.max(0.08, 1 - lid + st.eyeLift)
      eyes.current.position.y = 0.025 + st.eyeLift * 0.03
      eyeColor.lerp(new Color(MODE_EYE[mode]), Math.min(1, delta * 3))
      eyes.current.traverse((c) => (c as Mesh).isMesh && ((c as Mesh).material as MeshBasicMaterial).color.copy(eyeColor))
    }

    // ---- Mouth: a glowing arc that only appears while speaking ----
    const v = mode === 'talking' ? visemeAt(performance.now()) : 'sil'
    const open = v === 'sil' ? 0.15 : ['aa', 'O', 'U', 'E', 'I'].includes(v) ? 1 : 0.55
    st.mouth = lerp(st.mouth, mode === 'talking' ? open : 0, Math.min(1, delta * 20))
    if (mouth.current) {
      mouth.current.visible = st.mouth > 0.02
      mouth.current.scale.set(1, 0.3 + st.mouth * 1.2, 1)
      ;(mouth.current.material as MeshBasicMaterial).color.copy(eyeColor)
    }

    // ---- Antenna bulb and ear lights pulse with activity ----
    const pulse =
      mode === 'thinking' ? 1.4 + Math.sin(t * 8) * 0.9 : mode === 'talking' ? 1 + st.mouth * 1.2 : 0.7 + Math.sin(t * 2) * 0.2
    if (antenna.current) (antenna.current.material as MeshStandardMaterial).emissiveIntensity = pulse * 0.7
    for (const ear of ears.current) if (ear) (ear.material as MeshStandardMaterial).emissiveIntensity = 0.8 + pulse * 0.8

    // ---- Arms ----
    // Rest pose: arms slightly out, forearms forward like hands resting on a desk.
    let rSx = -0.25, rSz = 0.18, rEx = -0.9, rEz = 0
    let lSx = -0.25, lSz = -0.18, lEx = -0.9, lEz = 0
    if (mode === 'talking') {
      rSx += Math.sin(t * 2.1) * 0.12
      rEx += Math.sin(t * 2.7 + 1) * 0.2
      lSx += Math.sin(t * 1.8 + 2) * 0.1
      lEx += Math.sin(t * 2.3) * 0.18
    }
    if (mode === 'thinking') {
      // Left hand up to the chin.
      lSx = -0.75; lSz = 0.05; lEx = -2.2
    }
    if (mode === 'listening') { rEx = -1.1; lEx = -1.1 }
    if (g === 'wave') {
      const e = Math.min(1, envelope * 1.8)
      rSx = lerp(rSx, -0.2, e); rSz = lerp(rSz, 2.5, e)
      rEx = lerp(rEx, 0, e); rEz = lerp(rEz, 0.35 + Math.sin(t * 11) * 0.45, e)
    }
    if (g === 'thumbs') {
      // Point at the screen, like presenting a candidate card.
      const e = Math.min(1, envelope * 1.8)
      rSx = lerp(rSx, -1.35, e); rSz = lerp(rSz, 0.55, e); rEx = lerp(rEx, -0.25, e)
    }
    if (g === 'no') {
      // Shrug.
      const e = envelope
      rSz = lerp(rSz, 0.5, e); lSz = lerp(lSz, -0.5, e); rEx = lerp(rEx, -1.4, e); lEx = lerp(lEx, -1.4, e)
    }
    const apply = (grp: Group | null, x: number, z: number) => {
      if (!grp) return
      grp.rotation.x = lerp(grp.rotation.x, x, Math.min(1, delta * 8))
      grp.rotation.z = lerp(grp.rotation.z, z, Math.min(1, delta * 8))
    }
    apply(rShoulder.current, rSx, rSz)
    apply(rElbow.current, rEx, rEz)
    apply(lShoulder.current, lSx, lSz)
    apply(lElbow.current, lEx, lEz)
  })

  const glossyWhite = <meshPhysicalMaterial color={WHITE} roughness={0.22} clearcoat={1} clearcoatRoughness={0.08} />

  return (
    <group ref={root}>
      {/* ---- Body ---- */}
      <mesh position={[0, TORSO_Y, 0]} scale={[0.25, 0.28, 0.2]} castShadow>
        <sphereGeometry args={[1, 64, 64]} />
        {glossyWhite}
      </mesh>
      {/* Waist band and hover base */}
      <mesh position={[0, TORSO_Y - 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.15, 0.018, 16, 64]} />
        <meshStandardMaterial color={BLACK} roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh position={[0, TORSO_Y - 0.33, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.012, 16, 64]} />
        <meshStandardMaterial color={BLUE} emissive={BLUE} emissiveIntensity={1.5} toneMapped={false} />
      </mesh>
      {/* HR badge */}
      <mesh position={[0, TORSO_Y + 0.04, 0.207]} rotation={[-0.12, 0, 0]}>
        <planeGeometry args={[0.13, 0.081]} />
        <meshStandardMaterial map={badge} transparent roughness={0.3} />
      </mesh>
      {/* Neck */}
      <mesh position={[0, TORSO_Y + 0.31, 0]}>
        <cylinderGeometry args={[0.06, 0.08, 0.08, 32]} />
        <meshStandardMaterial color={BLACK} roughness={0.35} metalness={0.4} />
      </mesh>

      <Arm side={1} shoulder={rShoulder} elbow={rElbow} />
      <Arm side={-1} shoulder={lShoulder} elbow={lElbow} />

      {/* ---- Head ---- */}
      <group ref={head} position={[0, HEAD_Y, 0]}>
        {/* Shell */}
        <mesh scale={[0.33, 0.28, 0.29]} castShadow>
          <sphereGeometry args={[1, 64, 64]} />
          {glossyWhite}
        </mesh>
        {/* Visor */}
        <mesh geometry={visor} position={[0, -0.01, 0.1]} scale={[0.25, 0.17, 0.2]}>
          <meshPhysicalMaterial color={BLACK} roughness={0.08} metalness={0.2} clearcoat={1} clearcoatRoughness={0.02} />
        </mesh>
        {/* Happy arc eyes */}
        <group ref={eyes} position={[0, 0.025, 0]}>
          {[-1, 1].map((x) => (
            <mesh key={x} position={[x * 0.09, 0, 0.305]} rotation={[-0.1, x * 0.3, 0]}>
              <torusGeometry args={[0.042, 0.008, 16, 48, Math.PI]} />
              <meshBasicMaterial color={EYE} toneMapped={false} />
              {/* soft glow */}
              <mesh>
                <torusGeometry args={[0.042, 0.02, 16, 48, Math.PI]} />
                <meshBasicMaterial color={EYE} transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
              </mesh>
            </mesh>
          ))}
        </group>
        {/* Mouth (visible while speaking) */}
        <mesh ref={mouth} position={[0, -0.075, 0.303]} rotation={[0.25, 0, Math.PI]} visible={false}>
          <torusGeometry args={[0.03, 0.009, 12, 32, Math.PI]} />
          <meshBasicMaterial color={EYE} toneMapped={false} />
        </mesh>
        {/* Ears: white rims with glowing blue discs */}
        {[-1, 1].map((x, i) => (
          <group key={x} position={[x * 0.325, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh>
              <cylinderGeometry args={[0.1, 0.105, 0.07, 48]} />
              <meshPhysicalMaterial color={WHITE} roughness={0.25} clearcoat={1} />
            </mesh>
            <mesh
              ref={(m) => {
                if (m) ears.current[i] = m
              }}
              position={[0, x * -0.04, 0]}
            >
              <cylinderGeometry args={[0.075, 0.075, 0.016, 48]} />
              <meshStandardMaterial color={BLUE} emissive="#4f8bff" emissiveIntensity={1.4} toneMapped={false} />
            </mesh>
          </group>
        ))}
        {/* Antenna */}
        <mesh position={[0, 0.32, 0]}>
          <cylinderGeometry args={[0.012, 0.016, 0.1, 16]} />
          <meshStandardMaterial color={BLACK} roughness={0.3} metalness={0.5} />
        </mesh>
        <RoundedBox args={[0.06, 0.02, 0.06]} radius={0.008} position={[0, 0.275, 0]}>
          <meshStandardMaterial color={BLACK} roughness={0.3} metalness={0.5} />
        </RoundedBox>
        <mesh ref={antenna} position={[0, 0.39, 0]}>
          <sphereGeometry args={[0.045, 32, 32]} />
          <meshPhysicalMaterial color="#5b7bff" emissive={BLUE} emissiveIntensity={0.6} roughness={0.12} clearcoat={1} />
        </mesh>
      </group>
    </group>
  )
}
