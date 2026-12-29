import { useState } from 'react'
import { useStore } from '../data/store'
import type { Appointment } from '../data/types'
import { addDays, sameDay, startOfDay } from '../data/select'
import { worksOn } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { Card, Empty } from '../ui'
import { AppointmentSheet, ApptRow, DayPicker } from '../appointments'

/** Besir's own appointments, day by day, with a two-week strip for quick jumps. */
export function Calendar() {
  const { t, fmt } = useAdminT()
  const { data, session } = useStore()
  const [date, setDate] = useState(() => new Date())
  const [open, setOpen] = useState<Appointment | null>(null)
  const start = startOfDay(new Date())
  const strip = Array.from({ length: 14 }, (_, i) => addDays(start, i))
  const day = data.appointments.filter((a) => sameDay(new Date(a.start), date)).sort((a, b) => a.start.localeCompare(b.start))
  const count = (d: Date) => data.appointments.filter((a) => a.status !== 'cancelled' && sameDay(new Date(a.start), d)).length

  return (
    <div className="space-y-5">
      <div>
        <h1 className="display text-[clamp(1.9rem,6vw,2.6rem)]">
          <b>{t.nav.calendar}</b>
        </h1>
        <p className="mt-2 text-sm text-paper/55">{t.bApp.calendarIntro}</p>
      </div>
      <div className="cc-scroll -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {strip.map((d) => {
          const on = sameDay(d, date)
          const works = worksOn(data, session.barberId, d)
          const n = count(d)
          return (
            <button
              key={d.toISOString()}
              type="button"
              aria-pressed={on}
              onClick={() => setDate(d)}
              className={`flex w-14 shrink-0 flex-col items-center gap-0.5 rounded-2xl border py-2.5 transition-colors ${on ? 'border-paper bg-paper text-ink' : works ? 'border-paper/10 bg-white/70' : 'border-transparent text-paper/35'}`}
            >
              <span className="label text-[0.6rem] opacity-70">{fmt.weekday(d, 'short')}</span>
              <span className="text-lg font-semibold tabular-nums">{d.getDate()}</span>
              <span className="text-[0.65rem] opacity-70">{works ? n : '–'}</span>
            </button>
          )
        })}
      </div>
      <DayPicker date={date} onChange={setDate} />
      <Card title={t.appts.count(day.filter((a) => a.status !== 'cancelled').length)}>
        {!worksOn(data, session.barberId, date) && day.length === 0 ? (
          <Empty>{t.appts.off}</Empty>
        ) : day.length === 0 ? (
          <Empty>{t.appts.empty}</Empty>
        ) : (
          <ul className="-mx-3 -my-1">
            {day.map((a) => (
              <ApptRow key={a.id} a={a} onOpen={setOpen} />
            ))}
          </ul>
        )}
      </Card>
      <AppointmentSheet appt={open} onClose={() => setOpen(null)} />
    </div>
  )
}
