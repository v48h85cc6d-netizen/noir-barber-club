import { useState } from 'react'
import { useStore } from '../data/store'
import type { Appointment, BarberRecord } from '../data/types'
import { isCollected, revenueOf, sameDay } from '../data/select'
import { useAdminT } from '../i18n'
import { Card, Empty, Kpi, useNow } from '../ui'
import { AppointmentSheet, ApptRow } from '../appointments'

/** Besir's day: his appointments in order, one tap to move the status on and record the cash. */
export function Today({ me }: { me: BarberRecord }) {
  const { t, fmt, money } = useAdminT()
  const { data } = useStore()
  const now = useNow()
  const [open, setOpen] = useState<Appointment | null>(null)
  // the store only gives a barber his own appointments
  const today = data.appointments.filter((a) => sameDay(new Date(a.start), now)).sort((a, b) => a.start.localeCompare(b.start))
  const live = today.filter((a) => a.status !== 'cancelled')
  const done = live.filter((a) => a.status === 'completed').length
  const next = live.find((a) => ['booked', 'confirmed', 'arrived', 'in_chair'].includes(a.status))

  return (
    <div className="space-y-5">
      <div>
        <div className="label text-paper/45">{fmt.date(now, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <h1 className="display mt-2 text-[clamp(1.9rem,6vw,2.6rem)]">
          <b>{t.bApp.hello(me.name)}</b>
        </h1>
        <p className="mt-2 text-sm text-paper/55">{t.bApp.todayIntro}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Kpi label={t.overview.todayAppointments} value={fmt.number(live.length)} hint={t.bApp.done(done, live.length)} />
        <Kpi label={t.bApp.collectedToday} value={money(revenueOf(today))} hint={t.appts.count(today.filter(isCollected).length)} accent />
      </div>
      {next && (
        <Card title={t.bApp.next}>
          <ul className="-mx-3 -my-1">
            <ApptRow a={next} onOpen={setOpen} />
          </ul>
        </Card>
      )}
      <Card title={t.nav.today}>
        {today.length === 0 ? (
          <Empty>{t.bApp.nothing}</Empty>
        ) : (
          <ul className="-mx-3 -my-1">
            {today.map((a) => (
              <ApptRow key={a.id} a={a} onOpen={setOpen} />
            ))}
          </ul>
        )}
      </Card>
      <p className="text-center text-xs text-paper/45">{t.bApp.privacy}</p>
      <AppointmentSheet appt={open} onClose={() => setOpen(null)} />
    </div>
  )
}
