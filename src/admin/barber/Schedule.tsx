import type { BarberRecord } from '../data/types'
import { toKey } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { Card } from '../ui'
import { WEEK } from '../owner/Barbers'
import { MyAvailability } from '../owner/Availability'

/** Read-only: Besir's hours, breaks and blocked times (Yusuf manages them). */
export function Schedule({ me }: { me: BarberRecord }) {
  const { t, fmt } = useAdminT()
  const weekday = (d: number) => fmt.weekday(new Date(2024, 0, 7 + d), 'long')
  const today = toKey(new Date())
  const blocks = me.blocks.filter((b) => b.to >= today).sort((a, b) => a.from.localeCompare(b.from))
  return (
    <div className="space-y-5">
      <div>
        <h1 className="display text-[clamp(1.9rem,6vw,2.6rem)]">
          <b>{t.nav.schedule}</b>
        </h1>
        <p className="mt-2 text-sm text-paper/55">{t.bApp.scheduleIntro}</p>
      </div>
      <MyAvailability me={me} />
      <Card title={t.barbers.hours}>
        <ul className="divide-y divide-paper/[0.06]">
          {WEEK.map((d) => {
            const h = me.hours[d]
            const br = me.breaks.filter((x) => x.day === d)
            return (
              <li key={d} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                <span className="font-medium capitalize">{weekday(d)}</span>
                <span className="text-right">
                  <span className="font-mono">{h ? `${h.start}–${h.end}` : t.common.closed}</span>
                  {br.length > 0 && <span className="block text-xs text-paper/50">{t.barbers.breaks}: {br.map((x) => `${x.start}–${x.end}`).join(', ')}</span>}
                </span>
              </li>
            )
          })}
        </ul>
      </Card>
      <Card title={t.barbers.blocks}>
        {blocks.length === 0 ? (
          <p className="text-sm text-paper/50">{t.barbers.noBlocks}</p>
        ) : (
          <ul className="divide-y divide-paper/[0.06] text-sm">
            {blocks.map((x) => (
              <li key={x.id} className="py-2">
                {fmt.date(new Date(`${x.from}T12:00`), { weekday: 'short', day: 'numeric', month: 'short' })}
                {x.to !== x.from && ` – ${fmt.date(new Date(`${x.to}T12:00`), { day: 'numeric', month: 'short' })}`} · <span className="font-mono">{x.start ? `${x.start}–${x.end}` : t.common.allDay}</span>
                {x.reason && <span className="text-paper/55"> · {x.reason}</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
