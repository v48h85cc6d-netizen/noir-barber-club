import { useMemo, useState } from 'react'
import { BadgeCheck, Check, Eye, EyeOff, Star, Trash2, X } from 'lucide-react'
import { useStore, type ReviewAction } from './data/store'
import { REVIEW_CATEGORIES, type Review, type ReviewStatus } from './data/types'
import { reviewStats, type ReviewStats } from '../demo/reviews'
import { useAdminT } from './i18n'
import { BarberAvatar, Btn, Card, Empty, PageHeader, Segmented, Tag, useAct } from './ui'

function Stars({ value, size = 'size-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5 text-[#b88a35]" aria-hidden>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={`${size} ${i < Math.round(value) ? 'fill-current' : 'opacity-25'}`} strokeWidth={1.5} />
      ))}
    </span>
  )
}

/** Average, count, 5→1 distribution and category averages of the given (approved) reviews. */
export function ReviewStatsCard({ stats, title, avatar, pending }: { stats: ReviewStats; title: React.ReactNode; avatar?: React.ReactNode; pending?: number }) {
  const { t, fmt } = useAdminT()
  const one = (n: number) => fmt.number(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return (
    <Card>
      <div className="flex items-center gap-3">
        {avatar}
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{title}</div>
          <div className="text-xs text-paper/50">{t.reviews.approvedOnly}</div>
        </div>
        {pending ? <Tag tone="warn">{t.reviews.pendingN(pending)}</Tag> : null}
      </div>
      <div className="mt-4 flex items-end gap-4">
        <div className="display text-[3.2rem] font-[300] leading-none tabular-nums" data-testid="stats-average">
          {stats.average !== null ? one(stats.average) : '–'}
        </div>
        <div className="pb-1">
          <Stars value={stats.average ?? 0} />
          <div className="mt-1 text-sm text-paper/55" data-testid="stats-count">
            {t.reviews.count(stats.count)}
          </div>
        </div>
      </div>
      <div className="mt-4 space-y-1.5">
        {stats.distribution.map((n, i) => (
          <div key={i} className="grid grid-cols-[1.5rem_1fr_2rem] items-center gap-2 text-xs">
            <span className="tabular-nums text-paper/55">{5 - i}★</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-paper/[0.08]">
              <span className="block h-full rounded-full bg-[#b88a35]" style={{ width: stats.count ? `${(n / stats.count) * 100}%` : 0 }} />
            </span>
            <span className="text-right tabular-nums text-paper/55">{n}</span>
          </div>
        ))}
      </div>
      {Object.keys(stats.categories).length > 0 && (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-paper/[0.07] pt-4 text-sm">
          {REVIEW_CATEGORIES.filter((k) => stats.categories[k]).map((k) => (
            <div key={k} className="flex items-center justify-between gap-2">
              <dt className="truncate text-paper/55">{t.reviews.categories[k]}</dt>
              <dd className="font-medium tabular-nums">{one(stats.categories[k]!.average)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  )
}

const TONE: Record<ReviewStatus, 'warn' | 'good' | 'bad'> = { pending: 'warn', approved: 'good', rejected: 'bad' }

/** One review. With onAction (owner only) the moderation buttons are shown. */
export function ReviewItem({ r, onAction, showBarber }: { r: Review; onAction?: (action: ReviewAction) => void; showBarber?: boolean }) {
  const { t, fmt } = useAdminT()
  const { data } = useStore()
  const barber = data.barbers.find((b) => b.id === r.barberId)
  const appt = r.appointmentId ? data.appointments.find((a) => a.id === r.appointmentId) : undefined
  const [confirmDelete, setConfirmDelete] = useState(false)
  return (
    <li className="rounded-2xl border border-paper/[0.07] bg-white/60 p-4 md:p-5" data-testid="review-item" data-status={r.status}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Stars value={r.rating} />
        <span className="font-semibold">{r.authorName}</span>
        {r.appointmentId ? (
          <span className="inline-flex items-center gap-1 text-xs text-[#2f8f62]">
            <BadgeCheck className="size-3.5" strokeWidth={1.8} /> {t.reviews.verified}
          </span>
        ) : (
          <span className="text-xs text-paper/55" data-testid="review-source">{t.reviews.customer}</span>
        )}
        {onAction && <Tag tone={TONE[r.status]}>{t.reviews.status[r.status]}</Tag>}
        {r.commentHidden && <Tag>{t.reviews.textHidden}</Tag>}
      </div>
      <div className="mt-1 text-xs text-paper/50">
        {fmt.date(new Date(r.createdAt), { day: 'numeric', month: 'long', year: 'numeric' })}
        {showBarber && barber ? ` · ${barber.name}` : ''}
        {onAction && appt ? ` · ${appt.ref}` : ''}
      </div>
      {r.comment || r.commentHidden ? (
      <p className={`mt-3 whitespace-pre-line break-words leading-relaxed ${r.commentHidden ? 'text-paper/40 line-through decoration-paper/30' : ''}`}>
        {r.commentHidden && !onAction ? t.reviews.textHidden : r.comment}
      </p>
      ) : (
        <p className="mt-3 text-sm italic text-paper/45">{t.reviews.noText}</p>
      )}
      {Object.keys(r.categories).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-paper/55">
          {REVIEW_CATEGORIES.filter((k) => r.categories[k]).map((k) => (
            <span key={k}>
              {t.reviews.categories[k]} <b className="font-semibold text-paper/80">{r.categories[k]}/5</b>
            </span>
          ))}
        </div>
      )}
      {onAction && (
        <div className="mt-4 flex flex-wrap gap-2">
          {r.status !== 'approved' && (
            <Btn size="sm" tone="primary" onClick={() => onAction('approve')} data-testid="review-approve">
              <Check className="size-4" /> {t.reviews.approve}
            </Btn>
          )}
          {r.status !== 'rejected' && (
            <Btn size="sm" onClick={() => onAction('reject')} data-testid="review-reject">
              <X className="size-4" /> {t.reviews.reject}
            </Btn>
          )}
          <Btn size="sm" onClick={() => onAction(r.commentHidden ? 'show_comment' : 'hide_comment')} data-testid="review-hide">
            {r.commentHidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />} {r.commentHidden ? t.reviews.showText : t.reviews.hideText}
          </Btn>
          {confirmDelete ? (
            <>
              <Btn size="sm" tone="danger" onClick={() => onAction('delete')} data-testid="review-delete-confirm">
                <Trash2 className="size-4" /> {t.reviews.deleteConfirm}
              </Btn>
              <Btn size="sm" onClick={() => setConfirmDelete(false)}>
                {t.common.cancel}
              </Btn>
            </>
          ) : (
            <Btn size="sm" onClick={() => setConfirmDelete(true)} data-testid="review-delete">
              <Trash2 className="size-4" /> {t.reviews.delete}
            </Btn>
          )}
        </div>
      )}
    </li>
  )
}

/** Yusuf: every review, statistics per barber, filters and moderation. */
export function OwnerReviews() {
  const { t } = useAdminT()
  const { data, moderateReview } = useStore()
  const act = useAct()
  const reviews = useMemo(() => [...(data.reviews ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data.reviews])
  const pending = reviews.filter((r) => r.status === 'pending').length
  const [barber, setBarber] = useState<string>('all')
  const [status, setStatus] = useState<'all' | ReviewStatus>(() => (pending ? 'pending' : 'all'))
  const list = reviews.filter((r) => (barber === 'all' || r.barberId === barber) && (status === 'all' || r.status === status))

  return (
    <div>
      <PageHeader title={<b>{t.reviews.title}</b>} intro={t.reviews.intro} />
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        {data.barbers.map((b) => {
          const mine = reviews.filter((r) => r.barberId === b.id)
          return (
            <ReviewStatsCard
              key={b.id}
              title={b.name}
              avatar={<BarberAvatar image={b.image} name={b.name} size={40} />}
              stats={reviewStats(mine.filter((r) => r.status === 'approved'))}
              pending={mine.filter((r) => r.status === 'pending').length}
            />
          )
        })}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          size="md"
          value={barber}
          label={t.reviews.filterBarber}
          onChange={setBarber}
          options={[{ id: 'all', label: t.appts.allBarbers }, ...data.barbers.map((b) => ({ id: b.id, label: b.name }))]}
        />
        <Segmented
          size="md"
          value={status}
          label={t.reviews.filterStatus}
          onChange={setStatus}
          options={[
            { id: 'pending', label: `${t.reviews.status.pending}${pending ? ` (${pending})` : ''}` },
            { id: 'approved', label: t.reviews.status.approved },
            { id: 'rejected', label: t.reviews.status.rejected },
            { id: 'all', label: t.reviews.all },
          ]}
        />
      </div>

      <Card title={t.reviews.count(list.length)}>
        {list.length === 0 ? (
          <Empty>{reviews.length ? t.reviews.emptyFilter : t.reviews.empty}</Empty>
        ) : (
          <ul className="space-y-3">
            {list.map((r) => (
              <ReviewItem key={r.id} r={r} showBarber={barber === 'all'} onAction={(a) => act(moderateReview(r.id, a), t.reviews.done[a])} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

/**
 * Besir: his own published reviews only (the store gives him nothing else).
 * Read-only — approving, rejecting and deleting are the owner's.
 */
export function BarberReviews() {
  const { t } = useAdminT()
  const { data } = useStore()
  const me = data.barbers[0]
  const list = [...(data.reviews ?? [])].filter((r) => r.status === 'approved').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    <div className="space-y-5">
      <div>
        <h1 className="display text-[clamp(1.9rem,6vw,2.6rem)]">
          <b>{t.reviews.mine}</b>
        </h1>
        <p className="mt-2 text-sm text-paper/55">{t.reviews.mineIntro}</p>
      </div>
      {me && <ReviewStatsCard title={me.name} avatar={<BarberAvatar image={me.image} name={me.name} size={40} />} stats={reviewStats(list)} />}
      <Card title={t.reviews.feedback}>
        {list.length === 0 ? (
          <Empty>{t.reviews.mineEmpty}</Empty>
        ) : (
          <ul className="space-y-3">
            {list.map((r) => (
              <ReviewItem key={r.id} r={r} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
