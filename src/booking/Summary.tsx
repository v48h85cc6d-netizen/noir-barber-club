import { useBooking, type StepIndex } from '../context/booking'
import { endTime, fromKey } from '../lib/schedule'
import { useI18n } from '../i18n'
import { useCatalog } from './catalog'

/** The current choices, resolved to names, totals and formatted labels in the active language. */
export function useSelection() {
  const { state } = useBooking()
  const { t, fmt } = useI18n()
  const { services, barbers, db } = useCatalog()
  const picked = services.filter((s) => state.serviceIds.includes(s.id))
  const price = picked.reduce((a, s) => a + s.price, 0)
  const duration = picked.reduce((a, s) => a + (s.duration ?? 0), 0)
  const barber = barbers.find((b) => b.id === state.barberId) ?? db.barbers.find((b) => b.id === state.barberId) ?? null
  const date = state.date ? fromKey(state.date) : null
  return {
    picked,
    price,
    duration,
    barber,
    serviceNames: picked.map((s) => t.services.items[s.id].name),
    customerName: `${state.firstName.trim()} ${state.lastName.trim()}`.trim(),
    date,
    dateLabel: date ? fmt.date(date, { weekday: 'long', day: 'numeric', month: 'long' }) : null,
    timeLabel: state.time && duration ? `${state.time} – ${endTime(state.time, duration)}` : null,
  }
}

interface RowProps {
  label: string
  value: string | null
  step: StepIndex
  onEdit?: (s: StepIndex) => void
  tone?: 'dark' | 'light'
}

export function SummaryRow({ label, value, step, onEdit, tone = 'dark' }: RowProps) {
  const { t } = useI18n()
  const muted = tone === 'dark' ? 'text-paper/40' : 'text-ink/45'
  return (
    <div className={`flex items-baseline justify-between gap-4 border-b py-3 ${tone === 'dark' ? 'border-line' : 'border-ink/12'}`}>
      <span className={`label shrink-0 ${muted}`}>{label}</span>
      <span className="flex min-w-0 items-baseline gap-3 text-right">
        <span className={`min-w-0 break-words ${value ? '' : muted}`}>{value ?? '—'}</span>
        {onEdit && value && (
          <button type="button" onClick={() => onEdit(step)} className={`text-xs underline underline-offset-4 ${muted} hover:opacity-100`} aria-label={t.panel.editAria(label)}>
            {t.panel.edit}
          </button>
        )}
      </span>
    </div>
  )
}
