import { useState } from 'react'
import { Link } from 'react-router'
import { Plus, Receipt } from 'lucide-react'
import { useStore } from '../data/store'
import type { Appointment } from '../data/types'
import { greetingPart, inRange, isUnpaid, periodRange, revenueOf, sameDay, summary, type Period } from '../data/select'
import { AvailabilityToday } from './Availability'
import { useAdminT } from '../i18n'
import { Btn, Card, Kpi, PageHeader, Segmented, useNow } from '../ui'
import { AppointmentForm, AppointmentSheet, CompactApptList, DayBoard } from '../appointments'

/** Yusuf's main screen: today's list first, then the totals for the chosen period. */
export function Overview() {
  const { t, money, fmt } = useAdminT()
  const { data, session } = useStore()
  const now = useNow()
  const [period, setPeriod] = useState<Period>('day')
  const [open, setOpen] = useState<Appointment | null>(null)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [creating, setCreating] = useState(false)

  const [from, to] = periodRange(period, now)
  const list = inRange(data.appointments, from, to)
  const s = summary(list)
  const today = data.appointments.filter((a) => sameDay(new Date(a.start), now)).sort((a, b) => a.start.localeCompare(b.start))
  const todayLive = today.filter((a) => a.status !== 'cancelled')
  const unpaidToday = today.filter(isUnpaid).length
  const first = session.name.split(' ')[0]

  return (
    <div>
      <PageHeader
        eyebrow={fmt.date(now, { weekday: 'long', day: 'numeric', month: 'long' })}
        title={
          <>
            {t.overview.greeting[greetingPart(now)]}, <b>{first}</b>
          </>
        }
        intro={t.overview.intro}
        actions={
          <Btn tone="primary" size="lg" onClick={() => setCreating(true)}>
            <Plus className="size-5" /> {t.overview.newAppointment}
          </Btn>
        }
      />

      <div className="mb-4">
        <AvailabilityToday />
      </div>

      <Card className="mb-4" pad={false} title={t.overview.schedule} aside={<Link to="/owner/appointments" className="label text-paper/55 hover:text-paper">{t.overview.openDay}</Link>}>
        <div className="px-3 pb-4 pt-1 md:px-6 md:pb-6">
          <DayBoard date={now} onOpen={setOpen} />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <CompactApptList
          list={today}
          onOpen={setOpen}
          showBarber
          title={t.appts.countTitle(todayLive.length)}
          empty={t.overview.nothingToday}
          aside={
            unpaidToday > 0 ? (
              <Link to="/owner/closing" className="label inline-flex items-center gap-1.5 rounded-full bg-[#e0a43a]/15 px-3 py-1.5 text-[#83570a]">
                <Receipt className="size-3.5" /> {t.overview.unpaidToday(unpaidToday)}
              </Link>
            ) : undefined
          }
        />

        <div className="space-y-4">
          <Segmented
            size="md"
            value={period}
            label={t.common.day}
            onChange={setPeriod}
            options={[
              { id: 'day', label: t.common.today },
              { id: 'week', label: t.common.week },
              { id: 'month', label: t.common.month },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Kpi label={t.overview.todayAppointments} value={fmt.number(todayLive.length)} />
            <Kpi label={t.overview.customers} value={fmt.number(data.clients.length)} hint={t.overview.customersHint(s.customers)} />
            <Kpi label={t.overview.paid} value={fmt.number(s.paid)} />
            <Kpi label={t.overview.unpaid} value={fmt.number(s.unpaid)} />
            <Kpi label={t.overview.pending} value={fmt.number(s.pending)} />
            <Kpi label={t.overview.cancelled} value={fmt.number(s.cancelled)} hint={s.noShow ? t.overview.noShowHint(s.noShow) : undefined} />
            <Kpi label={t.overview.revenue} value={money(s.revenue)} hint={t.overview.revenueHint} accent />
            {data.barbers.map((b) => (
              <Kpi key={b.id} label={t.overview.barberRevenue(b.name)} value={money(revenueOf(list.filter((a) => a.barberId === b.id)))} />
            ))}
            <Kpi label={t.overview.businessRevenue} value={money(s.revenue)} />
          </div>
        </div>
      </div>

      <AppointmentSheet
        appt={open}
        onClose={() => setOpen(null)}
        onEdit={(a) => {
          setOpen(null)
          setEditing(a)
        }}
      />
      <AppointmentForm open={creating || !!editing} editing={editing} onClose={() => (setCreating(false), setEditing(null))} />
    </div>
  )
}
