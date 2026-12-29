import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { ArrowRight, Check, Loader2 } from 'lucide-react'

export type SlideResult = { ok: true; ref: string } | { ok: false }

/**
 * iPhone-style "slide to confirm". Drag the round handle from left to right;
 * nothing is submitted until it passes THRESHOLD. Released early, it springs
 * back. Once it passes, the control locks (no second submission from a repeated
 * gesture) and shows a spinner until `onConfirm` resolves; success shows a
 * check, "Booking confirmed" and the reference, failure springs back so the
 * customer can try again.
 *
 * Pointer events cover touch (iPhone, Android), mouse and trackpad. Keyboard:
 * the handle is a slider — Right/Left/Home/End move it, Enter or Space slides it
 * all the way.
 */
const THRESHOLD = 0.88
const PAD = 5

export function SlideToConfirm({
  label,
  busyLabel,
  doneLabel,
  keyHint,
  onConfirm,
  disabled = false,
}: {
  label: string
  busyLabel: string
  doneLabel: string
  keyHint: string
  onConfirm: () => Promise<SlideResult>
  disabled?: boolean
}) {
  const track = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const [max, setMax] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle')
  const [ref, setRef] = useState('')
  const [shake, setShake] = useState(0)
  const locked = useRef(false)
  const drag = useRef<{ id: number; startX: number; startPos: number } | null>(null)
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const progress = useTransform(x, (v) => (max > 0 ? Math.min(1, Math.max(0, v / max)) : 0))
  const fillWidth = useTransform(x, (v) => v + (handle.current?.offsetWidth ?? 48) + PAD * 2)
  const labelOpacity = useTransform(progress, [0, 0.55], [1, 0])
  const pct = useTransform(progress, (p) => Math.round(p * 100))
  const [ariaNow, setAriaNow] = useState(0)
  useEffect(() => pct.on('change', setAriaNow), [pct])

  // usable distance = track width − handle − padding (recomputed on resize)
  useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const measure = () => setMax(Math.max(0, el.clientWidth - (handle.current?.offsetWidth ?? 48) - PAD * 2))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // keep a finished slider at the end if the width changes
  useEffect(() => {
    if (phase !== 'idle') x.set(max)
  }, [max, phase, x])

  const springBack = () => animate(x, 0, reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 })

  const submit = async () => {
    if (locked.current || disabled) return
    locked.current = true
    setPhase('busy')
    await animate(x, max, reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40 })
    navigator.vibrate?.(12)
    let r: SlideResult
    try {
      r = await onConfirm()
    } catch {
      r = { ok: false }
    }
    if (r.ok) {
      setRef(r.ref)
      setPhase('done')
      return // stays locked: a confirmed booking cannot be submitted again
    }
    setPhase('idle')
    setShake((n) => n + 1)
    await springBack()
    locked.current = false
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (locked.current || disabled || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.preventDefault()
    try {
      handle.current?.setPointerCapture(e.pointerId)
    } catch {
      /* pointer already gone (e.g. a synthetic or cancelled touch): the drag still works without capture */
    }
    x.stop()
    drag.current = { id: e.pointerId, startX: e.clientX, startPos: x.get() }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    x.set(Math.min(max, Math.max(0, d.startPos + e.clientX - d.startX)))
  }
  const onPointerEnd = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (max > 0 && x.get() / max >= THRESHOLD) void submit()
    else springBack()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (locked.current || disabled) return
    const step = max / 5
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      void submit()
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'End') {
      e.preventDefault()
      const to = e.key === 'End' ? max : Math.min(max, x.get() + step)
      if (to / max >= THRESHOLD) void submit()
      else animate(x, to, { duration: 0.18 })
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'Home') {
      e.preventDefault()
      animate(x, e.key === 'Home' ? 0 : Math.max(0, x.get() - step), { duration: 0.18 })
    }
  }

  const done = phase === 'done'
  return (
    <motion.div
      key={shake}
      animate={shake && !reduce ? { x: [0, -8, 7, -4, 3, 0] } : undefined}
      transition={{ duration: 0.42 }}
      className="relative w-full"
    >
      <div
        ref={track}
        data-testid="slide-confirm"
        data-phase={phase}
        className={`relative h-14 w-full select-none overflow-hidden rounded-full border transition-colors duration-500 ${done ? 'border-[#7fcfa6]/50 bg-[#7fcfa6]/10' : 'border-paper/25 bg-ash/70'} ${disabled ? 'opacity-40' : ''}`}
        style={{ touchAction: 'none' }}
      >
        {/* progress fill behind the handle */}
        <motion.div aria-hidden className={`absolute inset-y-0 left-0 rounded-full ${done ? 'bg-[#7fcfa6]/20' : 'bg-gradient-to-r from-paper/[0.06] to-paper/[0.22]'}`} style={{ width: fillWidth }} />

        {/* label: shimmers like the iPhone "slide to answer"; fades as the handle travels */}
        {phase === 'idle' && (
          <motion.span aria-hidden style={{ opacity: labelOpacity }} className="pointer-events-none absolute inset-0 flex items-center justify-center pl-14 pr-5 text-center">
            <span className={`truncate text-[0.95rem] font-medium tracking-wide ${reduce ? 'text-paper/70' : 'slide-shimmer'}`}>{label}</span>
          </motion.span>
        )}
        {phase === 'busy' && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center pr-16 text-sm text-paper/75" aria-hidden>
            {busyLabel}
          </span>
        )}
        {done && (
          <motion.span
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="pointer-events-none absolute inset-0 flex flex-col items-start justify-center pl-5 pr-16 leading-tight"
            data-testid="slide-done"
          >
            <span className="label text-[0.68rem] text-[#9fe0bd]">{doneLabel}</span>
            <span className="font-mono text-[0.95rem] font-semibold tracking-wider text-paper">{ref}</span>
          </motion.span>
        )}

        <motion.div
          ref={handle}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={done ? 100 : ariaNow}
          aria-valuetext={done ? `${doneLabel} ${ref}` : phase === 'busy' ? busyLabel : label}
          aria-describedby="slide-key-hint"
          aria-disabled={disabled || phase !== 'idle'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          onKeyDown={onKeyDown}
          style={{ x, top: PAD, left: PAD, touchAction: 'none' }}
          whileHover={phase === 'idle' && !disabled ? { scale: 1.04 } : undefined}
          whileTap={phase === 'idle' && !disabled ? { scale: 0.96 } : undefined}
          className={`absolute grid size-[2.875rem] cursor-grab place-items-center rounded-full shadow-[0_6px_18px_-6px_rgba(0,0,0,0.6)] outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-ink active:cursor-grabbing ${done ? 'bg-[#7fcfa6] text-ink' : 'bg-paper text-ink'}`}
          data-testid="slide-handle"
        >
          {phase === 'busy' ? (
            <Loader2 className="size-5 animate-spin" strokeWidth={2} />
          ) : done ? (
            <motion.span initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
              <Check className="size-5" strokeWidth={2.6} />
            </motion.span>
          ) : (
            <ArrowRight className="size-5" strokeWidth={2} />
          )}
        </motion.div>
      </div>
      <span id="slide-key-hint" className="sr-only">
        {keyHint}
      </span>
      <span className="sr-only" role="status" aria-live="polite">
        {phase === 'busy' ? busyLabel : done ? `${doneLabel} ${ref}` : ''}
      </span>
    </motion.div>
  )
}
