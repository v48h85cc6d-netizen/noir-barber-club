import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowRight, CalendarSearch, Info, Loader2, RotateCcw, X } from 'lucide-react'
import { STEPS, detailsComplete, firstIncomplete, useBooking, type StepIndex } from '../context/booking'
import { site } from '../data/site'
import { createBooking, rememberBooking } from '../demo/bookings'
import { sendConfirmation } from './mail'
import { MailNotice } from './MailNotice'
import { SlideToConfirm, type SlideResult } from './SlideToConfirm'
import { StepBarber, StepDateTime, StepDetails, StepServices } from './steps'
import { SummaryRow, useSelection } from './Summary'
import { useI18n } from '../i18n'

export const ease = [0.16, 1, 0.3, 1] as const

/** The dark slide-in panel used for booking and for "My booking". */
export function Drawer({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[data-close]')?.focus())
    return () => {
      document.removeEventListener('keydown', onKey)
      document.documentElement.style.overflow = overflow
      prev?.focus?.()
    }
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[110]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-[6px]" onClick={onClose} aria-hidden />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="absolute inset-y-0 right-0 flex w-full flex-col bg-coal text-paper shadow-[-40px_0_80px_-20px_rgba(0,0,0,0.6)] sm:w-[560px] lg:w-[min(46vw,640px)]"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.7, ease }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function DrawerHeader({ eyebrow, title, onClose, closeLabel, progress }: { eyebrow: string; title: string; onClose: () => void; closeLabel: string; progress?: number }) {
  return (
    <div className="px-5 pt-5 md:px-8 md:pt-7">
      <div className="flex items-center justify-between">
        <span className="label text-paper/45">{eyebrow}</span>
        <button type="button" data-close onClick={onClose} aria-label={closeLabel} className="grid size-10 place-items-center rounded-full border border-line transition-colors hover:border-paper/50">
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>
      <h2 className="display mt-4 text-[clamp(1.9rem,4vw,2.6rem)] font-bold">{title}</h2>
      <div className="mt-4 h-px bg-line">
        {progress !== undefined && <motion.div className="h-px bg-paper" animate={{ width: `${progress * 100}%` }} transition={{ duration: 0.6, ease }} />}
      </div>
    </div>
  )
}

/** Slide-in booking panel. Opened from every "Book" control on the page. */
export function BookingDrawer() {
  const { isOpen, close } = useBooking()
  const { t } = useI18n()
  return (
    <Drawer open={isOpen} onClose={close} label={t.panel.dialog}>
      <BookingFlow />
    </Drawer>
  )
}

function BookingFlow() {
  const { state, dispatch, close, openManage } = useBooking()
  const { t, fmt, locale } = useI18n()
  const sel = useSelection()
  const [dir, setDir] = useState(1)
  const [showErrors, setShowErrors] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const [celebrating, setCelebrating] = useState(false)
  const booked = !!state.booked
  // the confirmation screen opens once the slider has shown its success
  const done = booked && !celebrating

  const latest = useRef(state)
  useEffect(() => {
    latest.current = state
  })

  const canNext = [detailsComplete(state), sel.picked.length > 0 && sel.duration > 0, !!state.barberId, !!state.date && !!state.time, true][state.step]

  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [state.step, done])

  const goTo = (s: StepIndex) => {
    setDir(s > state.step ? 1 : -1)
    setError(null)
    dispatch({ type: 'step', step: s })
  }

  /** After a pick, move to the next step that still needs input (skips preselected ones). */
  const autoAdvance = (from: StepIndex) => () => {
    window.setTimeout(() => {
      const cur = latest.current
      if (cur.step !== from) return
      const target = Math.max(from + 1, firstIncomplete(cur)) as StepIndex
      setDir(1)
      dispatch({ type: 'step', step: target })
    }, 380)
  }

  const confirm = async (): Promise<SlideResult> => {
    if (busy || state.booked) return { ok: false }
    setBusy(true)
    const r = await createBooking({
      firstName: state.firstName,
      lastName: state.lastName,
      phone: state.phone,
      email: state.email,
      lang: locale,
      serviceIds: state.serviceIds,
      barberId: state.barberId!,
      date: state.date!,
      time: state.time!,
      note: state.notes,
    })
    setBusy(false)
    if (r.ok) {
      setError(null)
      rememberBooking({ ref: r.appointment.ref, code: r.manageCode, start: r.appointment.start })
      dispatch({ type: 'booked', booked: { id: r.appointment.id, ref: r.appointment.ref, code: r.manageCode } })
      // the booking is saved: only now send the confirmation email (the outcome shows on the confirmation)
      void sendConfirmation(r.appointment.id, r.manageCode)
      // let the slider finish its success animation before the confirmation screen
      setCelebrating(true)
      window.setTimeout(() => setCelebrating(false), 1600)
      return { ok: true, ref: r.appointment.ref }
    }
    if (r.error === 'slot_taken' || r.error === 'too_soon') {
      // the time was taken meanwhile: back to the times, with the reason
      dispatch({ type: 'time', time: null })
      setDir(-1)
      dispatch({ type: 'step', step: 3 })
      setError(r.error === 'slot_taken' ? t.panel.errSlotTaken : t.panel.errTooSoon)
    } else if (r.error === 'service_unavailable') {
      setDir(-1)
      dispatch({ type: 'step', step: 1 })
      setError(t.panel.errService)
    } else setError(r.error === 'outside_window' ? t.panel.errWindow : r.error === 'no_bookings' ? t.panel.errNoBookings : t.panel.errGeneric)
    return { ok: false }
  }

  const next = () => {
    if (state.step === 4) return
    if (state.step === 0 && !canNext) return setShowErrors(true)
    if (canNext) goTo((state.step + 1) as StepIndex)
  }

  const summary = [sel.picked.length ? fmt.price(sel.price) : null, sel.duration ? `${sel.duration} ${t.common.min}` : null, sel.barber?.name, state.time].filter(Boolean).join(' · ')

  return (
    <>
      <DrawerHeader
        eyebrow={done ? t.panel.booked : t.panel.stepOf(state.step + 1, STEPS.length)}
        title={done ? t.panel.bookedTitle : t.panel.titles[state.step]}
        onClose={close}
        closeLabel={t.panel.closeBooking}
        progress={done ? 1 : (state.step + 1) / STEPS.length}
      />

      <div ref={body} className="relative flex-1 overflow-y-auto overscroll-contain px-5 py-6 md:px-8">
        {error && !done && (
          <p role="alert" className="mb-5 flex gap-2.5 rounded-xl border border-[#d96c5f]/40 bg-[#d96c5f]/10 p-3 text-sm text-[#f0b2a9]">
            <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} /> {error}
          </p>
        )}
        {done ? (
          <Confirmation
            onManage={() => openManage(state.booked!.ref, state.booked!.code)}
            onRestart={() => {
              setError(null)
              setShowErrors(false)
              dispatch({ type: 'reset', keepDetails: true })
            }}
          />
        ) : (
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div
              key={state.step}
              custom={dir}
              variants={{ enter: (d: number) => ({ opacity: 0, x: d * 30 }), center: { opacity: 1, x: 0 }, exit: (d: number) => ({ opacity: 0, x: d * -30 }) }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.4, ease }}
            >
              {state.step === 0 && <StepDetails showErrors={showErrors} />}
              {state.step === 1 && <StepServices />}
              {state.step === 2 && <StepBarber onPicked={autoAdvance(2)} />}
              {state.step === 3 && <StepDateTime onPicked={autoAdvance(3)} />}
              {state.step === 4 && <Review onEdit={goTo} />}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-line px-5 py-3.5 md:px-8">
        {(done || state.step < 4) && <span className="label min-w-0 flex-1 truncate text-paper/45">{done ? t.panel.footerDone : summary || t.panel.nothingYet}</span>}
        {!done && state.step === 4 && (
          <>
            {!booked && (
              <button type="button" onClick={() => goTo(3)} disabled={busy} className="shrink-0 px-2 text-sm text-paper/60 hover:text-paper disabled:opacity-40">
                {t.panel.back}
              </button>
            )}
            <div className="min-w-0 flex-1">
              <SlideToConfirm label={t.panel.slide} busyLabel={t.panel.slideBusy} doneLabel={t.panel.slideDone} keyHint={t.panel.slideKeys} onConfirm={confirm} disabled={!canNext} />
            </div>
          </>
        )}
        {!done && state.step < 4 && (
          <>
            {state.step > 0 && (
              <button type="button" onClick={() => goTo((state.step - 1) as StepIndex)} className="px-2 text-sm text-paper/60 hover:text-paper">
                {t.panel.back}
              </button>
            )}
            <button
              type="button"
              onClick={next}
              disabled={(!canNext && state.step > 0) || busy}
              className="group/btn flex h-11 shrink-0 items-center gap-2 rounded-full bg-paper pl-5 pr-1.5 text-sm font-medium text-ink transition-opacity disabled:opacity-30"
            >
              {t.panel.continue}
              <span className="grid size-8 place-items-center rounded-full bg-ink text-paper">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4 transition-transform duration-500 group-hover/btn:translate-x-0.5" strokeWidth={1.75} />}
              </span>
            </button>
          </>
        )}
      </div>
    </>
  )
}

/* ———————————————————————— 5. Summary ———————————————————————— */

function Review({ onEdit }: { onEdit: (s: StepIndex) => void }) {
  const { state, dispatch } = useBooking()
  const { t, fmt } = useI18n()
  const sel = useSelection()
  const r = t.panel.rows
  return (
    <div>
      <div className="text-[0.95rem]">
        <SummaryRow label={r.name} value={sel.customerName || null} step={0} onEdit={onEdit} />
        <SummaryRow label={r.email} value={state.email.trim() || null} step={0} onEdit={onEdit} />
        <SummaryRow label={r.phone} value={state.phone.trim() || null} step={0} onEdit={onEdit} />
        <SummaryRow label={r.services} value={sel.serviceNames.join(', ') || null} step={1} onEdit={onEdit} />
        <SummaryRow label={r.barber} value={sel.barber?.name ?? null} step={2} onEdit={onEdit} />
        <SummaryRow label={r.date} value={sel.dateLabel} step={3} onEdit={onEdit} />
        <SummaryRow label={r.time} value={sel.timeLabel} step={3} onEdit={onEdit} />
        <SummaryRow label={r.duration} value={sel.duration ? `${sel.duration} ${t.common.min}` : null} step={1} />
      </div>
      <div className="mt-6 flex items-end justify-between">
        <span className="label text-paper/45">
          {r.total}
          <span className="mt-1 block normal-case tracking-normal text-paper/40">{t.panel.payInShop}</span>
        </span>
        <span className="text-4xl font-bold tabular-nums [font-stretch:125%]">{fmt.price(sel.price)}</span>
      </div>
      <label className="mt-7 block">
        <span className="label text-paper/45">{t.steps.notesLabel}</span>
        <textarea
          rows={2}
          value={state.notes}
          onChange={(e) => dispatch({ type: 'notes', notes: e.target.value })}
          placeholder={t.steps.notesPh}
          className="mt-2 w-full resize-none rounded-lg border border-line bg-ash/50 px-3.5 py-3 text-[0.95rem] outline-none transition-colors placeholder:text-paper/30 focus:border-paper/60"
          maxLength={300}
        />
      </label>
      <DemoNote className="mt-6" />
    </div>
  )
}

export function DemoNote({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  return (
    <p className={`flex gap-3 rounded-xl border border-dashed border-paper/20 p-4 text-xs leading-relaxed text-paper/55 ${className}`}>
      <Info className="mt-px size-4 shrink-0" strokeWidth={1.5} />
      <span>{t.panel.demoNote(site.phone)}</span>
    </p>
  )
}

/* ———————————————————————— Done ———————————————————————— */

function Confirmation({ onRestart, onManage }: { onRestart: () => void; onManage: () => void }) {
  const { state } = useBooking()
  const { t, fmt } = useI18n()
  const sel = useSelection()
  const r = t.panel.rows
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }} role="status">
      <div className="label inline-flex items-center gap-2 rounded-full border border-paper/25 px-3 py-2 text-paper/70">
        <span className="size-1.5 rounded-full bg-[#7fcfa6]" /> {t.panel.confirmedBadge}
      </div>
      <p className="mt-5 text-lg leading-snug">
        {t.panel.thanks(state.firstName.trim())} {t.panel.confirmLead}
      </p>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-paper/25 bg-ash/50 p-4">
          <div className="label text-paper/45">{t.panel.ref}</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tracking-wider" data-testid="booking-ref">
            {state.booked?.ref}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-ash/30 p-4">
          <div className="label text-paper/45">{t.panel.code}</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tracking-wider" data-testid="manage-code">
            {state.booked?.code}
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-paper/55">{t.panel.keepRef}</p>
      {state.booked && <MailNotice apptId={state.booked.id} code={state.booked.code} className="mt-4" />}
      <div className="mt-5 text-[0.95rem]">
        <SummaryRow label={r.name} value={sel.customerName} step={0} />
        <SummaryRow label={r.email} value={state.email.trim()} step={0} />
        <SummaryRow label={r.services} value={sel.serviceNames.join(', ')} step={1} />
        <SummaryRow label={r.barber} value={sel.barber?.name ?? null} step={2} />
        <SummaryRow label={r.when} value={sel.dateLabel && sel.timeLabel ? `${sel.dateLabel}, ${sel.timeLabel}` : null} step={3} />
        <SummaryRow label={r.duration} value={`${sel.duration} ${t.common.min}`} step={1} />
        <SummaryRow label={r.pay} value={t.panel.inShop(fmt.price(sel.price))} step={4} />
      </div>
      <div className="mt-7 flex flex-wrap gap-2">
        <button type="button" onClick={onManage} className="flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-sm font-medium text-ink hover:bg-white">
          <CalendarSearch className="size-4" strokeWidth={1.5} /> {t.panel.manage}
        </button>
        <button type="button" onClick={onRestart} className="flex h-11 items-center gap-2 rounded-full border border-paper/30 px-5 text-sm hover:border-paper">
          <RotateCcw className="size-4" strokeWidth={1.5} /> {t.panel.newBooking}
        </button>
      </div>
      <DemoNote className="mt-6" />
    </motion.div>
  )
}
