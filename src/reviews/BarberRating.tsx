import { PenLine } from 'lucide-react'
import { usePublicReviews } from '../demo/reviews'
import { scrollToId } from '../lib/scroll'
import { useI18n } from '../i18n'
import { useReviews } from './context'
import { StarRow } from './Stars'

/** Under a barber's card: his real average and count (approved reviews), read and write links. */
export function BarberRating({ id, name, tabIndex }: { id: 'yusuf' | 'besir'; name: string; tabIndex?: number }) {
  const { t, fmt } = useI18n()
  const { select, write } = useReviews()
  const { stats } = usePublicReviews(id)
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid={`barber-rating-${id}`}>
      <button
        type="button"
        tabIndex={tabIndex}
        onClick={() => {
          select(id)
          scrollToId('#reviews')
        }}
        className="group flex items-center gap-2 text-sm text-paper/75 hover:text-paper"
        aria-label={`${t.reviews.read} · ${name}`}
      >
        <StarRow value={stats.average ?? 0} size="size-3.5" className="text-[#d9b56a]" />
        {stats.average !== null ? (
          <span>
            <b className="font-semibold text-paper">{fmt.number(stats.average, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
            <span className="text-paper/55"> · {t.reviews.count(stats.count, fmt.number(stats.count))}</span>
          </span>
        ) : (
          <span className="text-paper/55">{t.reviews.noneShort}</span>
        )}
      </button>
      <button type="button" tabIndex={tabIndex} onClick={() => write(id)} className="flex items-center gap-1.5 text-sm text-paper/60 underline-offset-4 hover:text-paper hover:underline" data-testid={`barber-write-${id}`}>
        <PenLine className="size-3.5" strokeWidth={1.75} /> {t.reviews.write}
      </button>
    </div>
  )
}
