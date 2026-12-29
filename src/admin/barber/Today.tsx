import { useState } from 'react'
import { useStore } from '../data/store'
import type { Appointment, BarberRecord } from '../data/types'
import { apptState, isCollected, revenueOf, sameDay } from '../data/select'
import { useAdminT } from '../i18n'
import { Card, Kpi, useNow } from '../ui'
import { AppointmentSheet, ApptRow, CompactApptList, DayBoard } from '../appointments'

/** Besir's day: his schedule, who is next, and recording the cash (no Start / Finish steps). */
export function Today({ me }: { me: BarberRecord }) {
  const { t, fmt, money } = useAdminT()
  const { data } = useStore()
  const now = useNow()
  const [open, setOpen] = useState<Appointment | null>(null)
  // the store only gives a barber his own appointments
  const today = data.appointments.filter((a) => sameDay(new Date(a.start), now)).sort((a, b) => a.start.localeCompare(b.start))
  const live = today.filter((a) => a.status !== 'cancelled')
  const paid = today.filter(isCollected).length
  const unpaid = today.filter((a) => apptState(a, now) === 'unpaid').length
  // the customer in the chair now, otherwise the next one to come (from the clock — no Start button)
  const next = live.find((a) => apptState(a, now) === 'scheduled')

  return (
    <div className="space-y-5">
      <div>
        <div className="label text-paper/45">{fmt.date(now, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <h1 className="display mt-2 text-[clamp(1.9rem,6vw,2.6rem)]">
          <b>{t.bApp.hello(me.name)}</b>
        </h1>
        <p className="mt-2 text-sm text-paper/55">{t.bApp.todayIntro}</p>
      </div>
      <Card title={t.overview.schedule} pad={false} className="overflow-hidden">
        <div className="px-3 pb-4 pt-1 md:px-6 md:pb-6">
          <DayBoard date={now} barberIds={[me.id]} onOpen={setOpen} />
        </div>
      </Card>
      {next && (
        <Card title={t.bApp.next}>
          <ul className="-mx-3 -my-1">
            <ApptRow a={next} onOpen={setOpen} />
          </ul>
        </Card>
      )}
      <CompactApptList list={today} onOpen={setOpen} title={t.appts.countTitle(live.length)} empty={t.bApp.nothing} />
      <div className="grid grid-cols-2 gap-3">
        <Kpi label={t.overview.todayAppointments} value={fmt.number(live.length)} hint={t.bApp.done(paid, live.length)} />
        <Kpi label={t.bApp.collectedToday} value={money(revenueOf(today))} hint={unpaid ? t.overview.unpaidToday(unpaid) : t.appts.count(paid)} accent />
      </div>
      <p className="text-center text-xs text-paper/45">{t.bApp.privacy}</p>
      <AppointmentSheet appt={open} onClose={() => setOpen(null)} />
    </div>
  )
}
