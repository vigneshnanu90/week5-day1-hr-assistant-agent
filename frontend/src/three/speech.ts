/**
 * The avatar's voice: a queue of lines spoken with the Web Speech API, or,
 * with voice off, "silently" for a reading-time duration so the avatar still
 * moves its mouth and shows captions.
 *
 * Lip-sync is text-driven: while a line plays, `visemeAt(now)` estimates which
 * character is being spoken and maps it to a viseme (mouth shape). With real
 * speech, each word-boundary event re-anchors the estimate to the exact word.
 */

const timeline = {
  text: '',
  charsPerMs: 0.014,
  anchorIndex: 0,
  anchorTime: 0,
  boundaries: false, // true once the voice reports word boundaries
}

function startTimeline(text: string, durationMs: number | null) {
  timeline.text = text.toLowerCase()
  timeline.anchorIndex = 0
  timeline.anchorTime = performance.now()
  timeline.boundaries = false
  timeline.charsPerMs = durationMs ? text.length / durationMs : 0.014
}

function stopTimeline() {
  timeline.text = ''
}

const SINGLE: Record<string, string> = {
  a: 'aa', e: 'E', i: 'I', y: 'I', o: 'O', u: 'U', w: 'U',
  b: 'PP', m: 'PP', p: 'PP', f: 'FF', v: 'FF',
  d: 'DD', t: 'DD', l: 'nn', n: 'nn', k: 'kk', g: 'kk', c: 'kk', q: 'kk', h: 'kk',
  j: 'CH', s: 'SS', z: 'SS', x: 'SS', r: 'RR',
}

/** The viseme (mouth shape) for the moment `now` of the current line, or 'sil'. */
export function visemeAt(now: number): string {
  const { text } = timeline
  if (!text) return 'sil'
  let index = Math.floor(timeline.anchorIndex + (now - timeline.anchorTime) * timeline.charsPerMs)
  if (timeline.boundaries) {
    // Don't run past the current word before the voice reports the next one.
    const wordEnd = text.indexOf(' ', timeline.anchorIndex)
    if (wordEnd >= 0) index = Math.min(index, wordEnd)
  }
  if (index < 0 || index >= text.length) return 'sil'
  const pair = text.slice(index, index + 2)
  if (pair === 'th') return 'TH'
  if (pair === 'ch' || pair === 'sh') return 'CH'
  return SINGLE[text[index]] ?? 'sil'
}

type Listener = (speaking: boolean, caption: string) => void

class Speaker {
  private queue: string[] = []
  private busy = false
  private timer: number | undefined
  private listener: Listener = () => {}
  voiceEnabled = false
  /** Which voices suit the current coach (set when the coach changes). */
  voicePattern: RegExp = /./

  onChange(listener: Listener) {
    this.listener = listener
  }

  get supported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }

  say(text: string) {
    const line = text.trim()
    if (!line) return
    this.queue.push(line)
    if (!this.busy) this.next()
  }

  stop() {
    this.queue = []
    window.clearTimeout(this.timer)
    if (this.supported) window.speechSynthesis.cancel()
    stopTimeline()
    this.busy = false
    this.listener(false, '')
  }

  private next() {
    const text = this.queue.shift()
    if (text === undefined) {
      stopTimeline()
      this.busy = false
      this.listener(false, '')
      return
    }
    this.busy = true
    this.listener(true, text)

    const words = text.split(/\s+/).length
    const readingTime = Math.min(9000, Math.max(1400, words * 290))

    if (this.voiceEnabled && this.supported) {
      const utterance = new SpeechSynthesisUtterance(text)
      const voice = pickVoice(this.voicePattern)
      if (voice) utterance.voice = voice
      utterance.rate = 1.03
      startTimeline(text, null)
      utterance.onboundary = (e) => {
        timeline.boundaries = true
        timeline.anchorIndex = e.charIndex
        timeline.anchorTime = performance.now()
      }
      let finished = false
      const finish = () => {
        if (finished) return
        finished = true
        window.clearTimeout(this.timer)
        this.next()
      }
      utterance.onend = finish
      utterance.onerror = finish
      // Some browsers never fire onend; never let the queue stall.
      this.timer = window.setTimeout(finish, readingTime * 2.5)
      window.speechSynthesis.speak(utterance)
    } else {
      startTimeline(text, readingTime)
      this.timer = window.setTimeout(() => this.next(), readingTime)
    }
  }
}

function pickVoice(pattern: RegExp): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  const matching = voices.filter((v) => pattern.test(v.name))
  return (
    matching.find((v) => /natural|neural|online/i.test(v.name)) ??
    matching[0] ??
    voices.find((v) => v.lang === 'en-US') ??
    voices[0]
  )
}

export const speaker = new Speaker()
