import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, BadgeCheck, PenLine } from 'lucide-react'
import { useReveal } from '../hooks/useReveal'
import { SectionLabel } from '../components/SectionLabel'
import { Img } from '../components/Img'
import { barbers } from '../data/content'
import { REVIEW_CATEGORIES } from '../admin/data/types'
import { usePublicReviews } from '../demo/reviews'
import { useReviews } from '../reviews/context'
import { StarRow } from '../reviews/Stars'
import { useI18n } from '../i18n'

const ease = [0.16, 1, 0.3, 1] as const

/**
 * Customer reviews, per barber. Only reviews approved by the shop are shown,
 * and the average and count are computed from exactly those reviews — with no
 * reviews there is no number (nothing is made up).
 */
export function Reviews() {
  const root = useRef<HTMLElement>(null)
  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState(1)
  const { t, fmt } = useI18n()
  const { selected, select, write } = useReviews()
  const { list, stats } = usePublicReviews(selected)
  const barber = barbers.find((b) => b.id === selected)!
  useReveal(root)

  const i = list.length ? Math.min(index, list.length - 1) : 0
  const r = list[i]
  const go = (d: number) => {
    if (list.length < 2) return
    setDir(d)
    setIndex((x) => (x + d + list.length) % list.length)
  }
  const avg = stats.average !== null ? fmt.number(stats.average, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null

  return (
    <section ref={root} id="reviews" className="section-y relative overflow-hidden bg-paper text-ink" data-testid="reviews">
      <div className="shell">
        <SectionLabel index="08">{t.reviews.label}</SectionLabel>

        {/* barber switch */}
        <div data-reveal="fade" role="tablist" aria-label={t.reviews.choose} className="mt-8 flex flex-wrap gap-2">
          {barbers.map((b) => {
            const on = b.id === selected
            return (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  select(b.id)
                  setIndex(0)
                }}
                className={`flex h-12 items-center gap-2.5 rounded-full border pl-1.5 pr-5 text-sm font-medium transition-colors duration-300 ${on ? 'border-ink bg-ink text-paper' : 'border-ink/20 hover:border-ink'}`}
                data-testid={`reviews-tab-${b.id}`}
              >
                <span className="size-9 overflow-hidden rounded-full">
                  <Img id={b.image} alt="" sizes="40px" maxWidth={120} className="h-full w-full" />
                </span>
                {b.name}
              </button>
            )
          })}
        </div>

        <div className="mt-8 grid items-start gap-10 lg:grid-cols-12 lg:gap-6">
          <div data-reveal="fade" className="lg:col-span-5" data-testid="reviews-summary">
            <div className="display text-[clamp(7rem,22vw,17rem)] font-[200] leading-[0.85] tracking-[-0.06em] tabular-nums" aria-label={avg ? t.reviews.average(avg) : t.reviews.noneShort}>
              {avg ?? '–'}
            </div>
            <div className="label mt-4 flex flex-wrap items-center gap-2 text-ink/55">
              <StarRow value={stats.average ?? 0} size="size-3" className="text-ink" />
              <span data-testid="reviews-count">{stats.count ? t.reviews.count(stats.count, fmt.number(stats.count)) : t.reviews.noneShort}</span>
            </div>
            {stats.count > 0 && Object.keys(stats.categories).length > 0 && (
              <dl className="mt-6 max-w-sm space-y-2.5">
                {REVIEW_CATEGORIES.filter((k) => stats.categories[k]).map((k) => {
                  const c = stats.categories[k]!
                  return (
                    <div key={k} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm">
                      <dt className="text-ink/65">{t.reviews.categories[k]}</dt>
                      <dd className="font-medium tabular-nums">{fmt.number(c.average, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</dd>
                      <div className="col-span-2 h-1 overflow-hidden rounded-full bg-ink/10" aria-hidden>
                        <div className="h-full rounded-full bg-ink" style={{ width: `${(c.average / 5) * 100}%` }} />
                      </div>
                    </div>
                  )
                })}
              </dl>
            )}
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-ink/55">{t.reviews.lead}</p>
          </div>

          {/* Review deck */}
          <div data-reveal="fade" className="relative lg:col-span-7">
            <div className="relative mx-auto max-w-xl lg:ml-0">
              <div aria-hidden className="absolute inset-x-0 top-0 h-[calc(100%-4.25rem)] translate-x-3 translate-y-3 rotate-[2.5deg] rounded-3xl bg-ink/70" />
              <div aria-hidden className="absolute inset-x-0 top-0 h-[calc(100%-4.25rem)] translate-x-1.5 translate-y-1.5 rotate-[1deg] rounded-3xl bg-ink/85" />
              <div className="relative overflow-hidden rounded-3xl bg-ink p-7 text-paper md:p-10" aria-live="polite">
                <AnimatePresence mode="wait" custom={dir} initial={false}>
                  {r ? (
                    <motion.figure
                      key={`${selected}-${r.id}`}
                      custom={dir}
                      initial={{ opacity: 0, y: dir * 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: dir * -24 }}
                      transition={{ duration: 0.5, ease }}
                      className="flex min-h-[244px] cursor-grab touch-pan-y flex-col justify-between active:cursor-grabbing md:min-h-[240px]"
                      drag={list.length > 1 ? 'x' : false}
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.25}
                      onDragEnd={(_, info) => {
                        if (info.offset.x < -50) go(1)
                        else if (info.offset.x > 50) go(-1)
                      }}
                      data-testid="review-card"
                    >
                      <div>
                        <StarRow value={r.rating} size="size-4" className="text-[#d9b56a]" label={t.reviews.starsAria(r.rating)} />
                        {r.comment ? (
                          <blockquote className="mt-5 whitespace-pre-line break-words text-[clamp(1.15rem,2.1vw,1.65rem)] font-medium leading-[1.25] tracking-[-0.015em] [font-stretch:110%]">“{r.comment}”</blockquote>
                        ) : r.hidden ? (
                          <p className="mt-5 text-sm italic text-paper/50">{t.reviews.hidden}</p>
                        ) : null}
                      </div>
                      <figcaption className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <span className="label text-paper/80">{r.authorName}</span>
                        {r.verified ? (
                          <span className="label inline-flex items-center gap-1 rounded-full bg-paper/10 px-2 py-1 text-[0.62rem] text-[#9fe0bd]">
                            <BadgeCheck className="size-3.5" strokeWidth={1.8} /> {t.reviews.verified}
                          </span>
                        ) : (
                          <span className="label rounded-full bg-paper/10 px-2 py-1 text-[0.62rem] text-paper/70" data-testid="review-badge">
                            {t.reviews.customer}
                          </span>
                        )}
                        <span className="label text-paper/45">{fmt.date(new Date(r.createdAt), { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                      </figcaption>
                    </motion.figure>
                  ) : (
                    <motion.div key={`${selected}-empty`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="flex min-h-[244px] flex-col justify-between md:min-h-[240px]" data-testid="reviews-empty">
                      <div>
                        <StarRow value={0} size="size-4" className="text-paper" />
                        <p className="mt-5 text-[clamp(1.15rem,2.1vw,1.65rem)] font-medium leading-[1.25] [font-stretch:110%]">{t.reviews.none(barber.name)}</p>
                        <p className="mt-3 text-sm text-paper/55">{t.reviews.noneHint}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="relative mt-6 flex flex-wrap items-center justify-end gap-2">
                {list.length > 0 && (
                  <span className="label mr-auto text-ink/50 tabular-nums">
                    {i + 1} / {list.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => write(selected)}
                  className={`flex h-11 items-center gap-2 rounded-full border border-ink/25 px-5 text-sm font-medium transition-colors hover:border-ink ${list.length ? '' : 'mr-auto'}`}
                  data-testid="reviews-write"
                >
                  <PenLine className="size-4" strokeWidth={1.75} /> {t.reviews.write}
                </button>
                {list.length > 1 && (
                  <>
                    <button type="button" onClick={() => go(-1)} aria-label={t.reviews.prev} className="grid size-11 place-items-center rounded-full border border-ink/20 transition-colors hover:border-ink">
                      <ArrowLeft className="size-4" strokeWidth={1.5} />
                    </button>
                    <button type="button" onClick={() => go(1)} aria-label={t.reviews.nextAria} className="flex h-11 items-center gap-2 rounded-full bg-ink pl-5 pr-1.5 text-sm text-paper transition-colors hover:bg-black">
                      {t.reviews.next}
                      <span className="grid size-8 place-items-center rounded-full bg-paper text-ink">
                        <ArrowRight className="size-4" strokeWidth={1.75} />
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
