import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BadgeCheck, ChevronDown, Loader2 } from 'lucide-react'
import { Modal } from '../components/Modal'
import { Button } from '../components/Button'
import { barbers } from '../data/content'
import { REVIEW_CATEGORIES, type ReviewCategory } from '../admin/data/types'
import { myBookings, type Proof } from '../demo/bookings'
import { checkReviewEligibility, cleanComment, REVIEW_MAX, REVIEW_MIN, submitReview, type ReviewableBooking, type ReviewError } from '../demo/reviews'
import { useI18n } from '../i18n'
import { StarInput } from './Stars'

type Step = { s: 'verify' } | { s: 'form'; booking: ReviewableBooking; proof: Proof } | { s: 'done' }

/**
 * "Write a review": 1) prove a completed booking with this barber (reference +
 * phone, or the manage code; bookings made on this device are offered), 2) stars
 * + comment (+ optional categories), 3) thank-you. The review waits for the
 * owner's approval before it is published.
 */
export function ReviewDialog({ barberId, onClose, onSwitch }: { barberId: string | null; onClose: () => void; onSwitch: (id: string) => void }) {
  const { t, fmt, locale, serviceName } = useI18nWithServices()
  const r = t.reviews.form
  const barber = barbers.find((b) => b.id === barberId)
  const name = barber?.name ?? ''
  const [step, setStep] = useState<Step>({ s: 'verify' })
  const [ref, setRef] = useState('')
  const [byCode, setByCode] = useState(false)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState<{ e: ReviewError; other?: { id: string; name: string } } | null>(null)
  const [rating, setRating] = useState(0)
  const [cats, setCats] = useState<Partial<Record<ReviewCategory, number>>>({})
  const [more, setMore] = useState(false)
  const [comment, setComment] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  // completed bookings with this barber made on this device that have no review yet
  const fromDevice = useMemo(() => {
    if (!barberId) return []
    return myBookings()
      .map((m) => ({ m, e: checkReviewEligibility(m.ref, { code: m.code }, barberId) }))
      .filter((x): x is { m: (typeof x)['m']; e: { ok: true; booking: ReviewableBooking } } => x.e.ok)
  }, [barberId])

  const fail = (e: ReviewError, other?: { barberId?: string; barberName?: string }) =>
    setErr({ e, other: other?.barberId ? { id: other.barberId, name: other.barberName ?? '' } : undefined })

  const verify = (refIn: string, proof: Proof) => {
    if (!barberId) return
    setErr(null)
    const v = checkReviewEligibility(refIn, proof, barberId)
    if (v.ok) setStep({ s: 'form', booking: v.booking, proof })
    else fail(v.error, v)
  }

  const commentLen = cleanComment(comment).length
  const ratingBad = tried && rating === 0
  const commentBad = tried && (commentLen < REVIEW_MIN || commentLen > REVIEW_MAX)

  const submit = async () => {
    if (step.s !== 'form' || busy || !barberId) return
    setTried(true)
    if (rating === 0 || commentLen < REVIEW_MIN || commentLen > REVIEW_MAX) return
    setBusy(true)
    const res = await submitReview({ ref: step.booking.ref, proof: step.proof, barberId, rating, categories: cats, comment, lang: locale })
    setBusy(false)
    if (res.ok) setStep({ s: 'done' })
    else if (res.error !== 'invalid') fail(res.error, res)
  }

  const errorText = (x: NonNullable<typeof err>) => (x.e === 'wrong_barber' ? r.errors.wrong_barber(x.other?.name ?? '') : x.e === 'invalid' ? r.errors.generic : r.errors[x.e])

  return (
    <Modal open={!!barberId} onClose={onClose} label={r.title(name)}>
      <div className="p-6 pt-7 sm:p-8" data-testid="review-dialog">
        <div className="label text-ink/50">{t.reviews.label}</div>
        <h2 className="mt-2 pr-10 text-[1.7rem] font-bold leading-tight [font-stretch:115%]">{r.title(name)}</h2>

        {err && (
          <div role="alert" className="mt-5 rounded-xl border border-[#d96c5f]/40 bg-[#d96c5f]/10 p-3 text-sm text-[#8a2f25]" data-testid="review-error" data-error={err.e}>
            {errorText(err)}
            {err.e === 'wrong_barber' && err.other && (
              <button type="button" onClick={() => onSwitch(err.other!.id)} className="mt-2 block font-semibold underline underline-offset-4">
                {r.switchTo(err.other.name)}
              </button>
            )}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {step.s === 'verify' && (
            <motion.div key="verify" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
              <p className="mt-4 text-sm leading-relaxed text-ink/65">{r.verifyIntro}</p>
              {fromDevice.length > 0 && (
                <div className="mt-5">
                  <div className="label mb-2 text-ink/50">{r.fromDevice}</div>
                  <ul className="space-y-2">
                    {fromDevice.map(({ m, e }) => (
                      <li key={m.ref}>
                        <button type="button" onClick={() => verify(m.ref, { code: m.code })} className="flex w-full items-center justify-between gap-3 rounded-xl border border-ink/15 p-3.5 text-left transition-colors hover:border-ink/50" data-testid="review-device-booking">
                          <span>
                            <span className="block font-mono text-sm font-semibold">{e.booking.ref}</span>
                            <span className="block text-xs text-ink/55">
                              {fmt.date(new Date(e.booking.start), { day: 'numeric', month: 'long' })} · {e.booking.serviceIds.map(serviceName).join(', ')}
                            </span>
                          </span>
                          <span className="label text-ink/60">{r.choose}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <form
                className="mt-5 space-y-4"
                onSubmit={(ev) => {
                  ev.preventDefault()
                  verify(ref, byCode ? { code } : { phone })
                }}
              >
                <label className="block text-sm font-medium">
                  {r.ref}
                  <input className="field font-mono uppercase" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="YB-XXXXXXXX" autoComplete="off" required data-testid="review-ref" />
                </label>
                {byCode ? (
                  <label className="block text-sm font-medium">
                    {r.code}
                    <input className="field font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required maxLength={12} data-testid="review-code" />
                  </label>
                ) : (
                  <label className="block text-sm font-medium">
                    {r.phone}
                    <input className="field" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required data-testid="review-phone" />
                  </label>
                )}
                <button type="button" onClick={() => setByCode((v) => !v)} className="text-sm text-ink/60 underline underline-offset-4 hover:text-ink">
                  {byCode ? r.usePhone : r.useCode}
                </button>
                <div className="pt-1">
                  <Button variant="dark" type="submit" data-testid="review-continue">
                    {r.check}
                  </Button>
                </div>
              </form>
            </motion.div>
          )}

          {step.s === 'form' && (
            <motion.div key="form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-ink/[0.05] px-3 py-2.5 text-sm text-ink/70">
                <BadgeCheck className="size-4 shrink-0 text-[#2f8f62]" strokeWidth={1.8} />
                <span className="min-w-0">
                  {r.bookingFor(step.booking.ref, fmt.date(new Date(step.booking.start), { day: 'numeric', month: 'long', year: 'numeric' }))}
                </span>
              </div>

              <div className="mt-6">
                <div className="text-sm font-medium" id="rv-rating">
                  {r.yourRating} <span className="text-[#a8402f]">*</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <StarInput value={rating} onChange={setRating} label={r.yourRating} valueText={t.reviews.starsAria} invalid={ratingBad} testId="review-stars" />
                  {rating > 0 && <span className="text-sm text-ink/60">{r.ratingWords[rating - 1]}</span>}
                </div>
                {ratingBad && <p className="mt-1 text-sm text-[#a8402f]">{r.errors.rating}</p>}
              </div>

              <label className="mt-5 block text-sm font-medium">
                {r.comment} <span className="text-[#a8402f]">*</span>
                <textarea
                  className="field min-h-[7.5rem] resize-y leading-relaxed"
                  value={comment}
                  onChange={(e) => setComment(e.target.value.slice(0, REVIEW_MAX + 50))}
                  placeholder={r.commentPh}
                  maxLength={REVIEW_MAX + 50}
                  aria-invalid={commentBad || undefined}
                  data-testid="review-comment"
                />
              </label>
              <div className={`mt-1 flex justify-between text-xs ${commentBad ? 'text-[#a8402f]' : 'text-ink/45'}`}>
                <span>{commentBad ? r.errors.comment(REVIEW_MIN) : r.commentHint(REVIEW_MIN)}</span>
                <span className="tabular-nums">
                  {commentLen}/{REVIEW_MAX}
                </span>
              </div>

              <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="mt-5 flex w-full items-center justify-between rounded-xl border border-ink/15 px-4 py-3 text-left text-sm font-medium transition-colors hover:border-ink/40" data-testid="review-more">
                {r.optional}
                <ChevronDown className={`size-4 transition-transform duration-300 ${more ? 'rotate-180' : ''}`} />
              </button>
              {more && (
                <div className="mt-2 space-y-1 rounded-xl border border-ink/10 px-4 py-3">
                  {REVIEW_CATEGORIES.map((k) => (
                    <div key={k} className="grid gap-0.5 py-1 sm:flex sm:items-center sm:justify-between sm:gap-x-3">
                      <span className="text-sm text-ink/75">{t.reviews.categories[k]}</span>
                      <StarInput size="sm" value={cats[k] ?? 0} onChange={(n) => setCats((c) => ({ ...c, [k]: n }))} label={t.reviews.categories[k]} valueText={t.reviews.starsAria} testId={`review-cat-${k}`} />
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button variant="dark" onClick={submit} disabled={busy} data-testid="review-submit">
                  {busy ? <Loader2 className="size-4 animate-spin" /> : r.submit}
                </Button>
                <button type="button" onClick={() => (setStep({ s: 'verify' }), setErr(null))} className="px-2 text-sm text-ink/60 hover:text-ink">
                  {r.back}
                </button>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-ink/50">{r.moderation}</p>
            </motion.div>
          )}

          {step.s === 'done' && (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }} data-testid="review-done">
              <div className="mt-6 grid size-14 place-items-center rounded-full bg-ink text-paper">
                <BadgeCheck className="size-7" strokeWidth={1.6} />
              </div>
              <h3 className="mt-4 text-xl font-semibold">{r.thanksTitle}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">{r.thanks(name)}</p>
              <div className="mt-6">
                <Button variant="dark" onClick={onClose}>
                  {r.close}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  )
}

/** i18n plus the translated service name lookup used on the site */
function useI18nWithServices() {
  const i = useI18n()
  const names = i.t.services.items as Record<string, { name: string } | undefined>
  return { ...i, serviceName: (id: string) => names[id]?.name ?? id }
}
