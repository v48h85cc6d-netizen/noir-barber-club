import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BadgeCheck, Loader2 } from 'lucide-react'
import { Modal } from '../components/Modal'
import { Button } from '../components/Button'
import { Img } from '../components/Img'
import { barbers } from '../data/content'
import { cleanComment, cleanName, NAME_MAX, NAME_MIN, REVIEW_MAX, submitReview, validateReview, type ReviewError, type ReviewField } from '../demo/reviews'
import { useI18n } from '../i18n'
import { StarInput } from './Stars'

/**
 * "Write a review" — no booking reference or code: choose the barber (the one
 * whose profile was used is preselected), your name, 1–5 stars and an optional
 * comment, then submit. The review waits for the owner's approval before it is
 * published. Anti-spam: hidden honeypot field + minimum fill time; the limits
 * are checked again when saving.
 */
export function ReviewDialog({ barberId, onClose }: { barberId: string | null; onClose: () => void }) {
  const { t, locale } = useI18n()
  const r = t.reviews.form
  const [barber, setBarber] = useState(barberId ?? '')
  const [name, setName] = useState('')
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [website, setWebsite] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [err, setErr] = useState<ReviewError | null>(null)
  const [startedAt] = useState(() => Date.now())
  const formRef = useRef<HTMLFormElement>(null)

  const ids = barbers.map((b) => b.id as string)
  // each field checked on its own, so every problem is shown at once
  const valid = { barberId: ids[0], name: 'Ok', rating: 5, comment: '' }
  const fieldBad = (f: ReviewField) =>
    tried && validateReview({ ...valid, ...(f === 'barber' ? { barberId: barber } : f === 'name' ? { name } : f === 'rating' ? { rating } : { comment }) }, ids) === f
  const barberName = barbers.find((b) => b.id === barber)?.name ?? ''
  const commentLen = cleanComment(comment).length

  const submit = async () => {
    if (busy) return
    setTried(true)
    setErr(null)
    const v = validateReview({ barberId: barber, name, rating, comment }, ids)
    if (v === 'links') return setErr('links')
    if (v) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus()
      return
    }
    setBusy(true)
    const res = await submitReview({ barberId: barber, name: cleanName(name), rating, comment, lang: locale, startedAt, website, barberIds: ids })
    setBusy(false)
    if (res.ok) setDone(true)
    else setErr(res.error)
  }

  const errorText = (e: ReviewError) => (e === 'duplicate' ? r.errors.duplicate(barberName) : e === 'network' ? t.live.errNetwork : r.errors[e])

  return (
    <Modal open={!!barberId} onClose={onClose} label={r.title}>
      <div className="p-6 pt-7 sm:p-8" data-testid="review-dialog">
        <div className="label text-ink/50">{t.reviews.label}</div>
        <h2 className="mt-2 pr-10 text-[1.7rem] font-bold leading-tight [font-stretch:115%]">{r.title}</h2>

        <AnimatePresence mode="wait" initial={false}>
          {!done ? (
            <motion.form
              ref={formRef}
              key="form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              noValidate
              className="relative"
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <p className="mt-3 text-sm leading-relaxed text-ink/65">{r.intro}</p>

              {err && (
                <div role="alert" className="mt-5 rounded-xl border border-[#d96c5f]/40 bg-[#d96c5f]/10 p-3 text-sm text-[#8a2f25]" data-testid="review-error" data-error={err}>
                  {errorText(err)}
                </div>
              )}

              {/* 1. barber */}
              <fieldset className="mt-5">
                <legend className="text-sm font-medium">
                  {r.barber} <span className="text-[#a8402f]">*</span>
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label={r.barber}>
                  {barbers.map((b) => {
                    const on = b.id === barber
                    return (
                      <button
                        key={b.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setBarber(b.id)}
                        className={`flex min-h-14 items-center gap-2.5 rounded-xl border p-2 pr-3 text-left text-sm font-medium transition-colors ${on ? 'border-ink bg-ink text-paper' : 'border-ink/15 hover:border-ink/50'}`}
                        data-testid={`review-barber-${b.id}`}
                      >
                        <span className="size-10 shrink-0 overflow-hidden rounded-full">
                          <Img id={b.image} alt="" sizes="40px" maxWidth={120} className="h-full w-full" />
                        </span>
                        {b.name}
                      </button>
                    )
                  })}
                </div>
                {fieldBad('barber') && <p className="mt-1 text-sm text-[#a8402f]">{r.errors.barber}</p>}
              </fieldset>

              {/* 2. name */}
              <label className="mt-5 block text-sm font-medium">
                {r.name} <span className="text-[#a8402f]">*</span>
                <input
                  className="field"
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, NAME_MAX + 10))}
                  placeholder={r.namePh}
                  autoComplete="name"
                  maxLength={NAME_MAX + 10}
                  aria-invalid={fieldBad('name') || undefined}
                  data-testid="review-name"
                />
              </label>
              {fieldBad('name') && <p className="mt-1 text-sm text-[#a8402f]">{r.errors.name(NAME_MIN, NAME_MAX)}</p>}

              {/* 3. stars */}
              <div className="mt-5">
                <div className="text-sm font-medium">
                  {r.yourRating} <span className="text-[#a8402f]">*</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <StarInput value={rating} onChange={setRating} label={r.yourRating} valueText={t.reviews.starsAria} invalid={fieldBad('rating')} testId="review-stars" />
                  {rating > 0 && <span className="text-sm text-ink/60">{r.ratingWords[rating - 1]}</span>}
                </div>
                {fieldBad('rating') && <p className="mt-1 text-sm text-[#a8402f]">{r.errors.rating}</p>}
              </div>

              {/* 4. optional comment */}
              <label className="mt-5 block text-sm font-medium">
                {r.comment} <span className="font-normal text-ink/45">({r.optionalTag})</span>
                <textarea
                  className="field min-h-[6.5rem] resize-y leading-relaxed"
                  value={comment}
                  onChange={(e) => setComment(e.target.value.slice(0, REVIEW_MAX + 50))}
                  placeholder={r.commentPh}
                  maxLength={REVIEW_MAX + 50}
                  aria-invalid={fieldBad('comment') || undefined}
                  data-testid="review-comment"
                />
              </label>
              <div className={`mt-1 flex justify-end text-xs ${fieldBad('comment') ? 'text-[#a8402f]' : 'text-ink/45'}`}>
                {fieldBad('comment') && <span className="mr-auto">{r.errors.comment(REVIEW_MAX)}</span>}
                <span className="tabular-nums">
                  {commentLen}/{REVIEW_MAX}
                </span>
              </div>

              {/* honeypot: hidden from people and screen readers; bots fill it in */}
              <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] top-0 h-px w-px overflow-hidden opacity-0">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" data-testid="review-hp" />
                </label>
              </div>

              {/* 5. submit */}
              <div className="mt-6">
                <Button variant="dark" type="submit" disabled={busy} data-testid="review-submit">
                  {busy ? <Loader2 className="size-4 animate-spin" /> : r.submit}
                </Button>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-ink/50">{r.moderation}</p>
            </motion.form>
          ) : (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }} data-testid="review-done">
              <div className="mt-6 grid size-14 place-items-center rounded-full bg-ink text-paper">
                <BadgeCheck className="size-7" strokeWidth={1.6} />
              </div>
              <h3 className="mt-4 text-xl font-semibold">{r.thanksTitle}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">{r.thanks(barberName)}</p>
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
