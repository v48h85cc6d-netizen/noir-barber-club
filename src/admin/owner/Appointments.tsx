import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { useStore } from '../data/store'
import type { Appointment, AppointmentStatus, BarberId } from '../data/types'
import { sameDay, startOfDay } from '../data/select'
import { clientName, toKey } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { Btn, Card, Empty, PageHeader, Segmented, Select, inputCls } from '../ui'
import { AppointmentForm, AppointmentSheet, ApptRow, CompactApptList, DayBoard, DayPicker } from '../appointments'

const STATUSES: AppointmentStatus[] = ['booked', 'confirmed', 'arrived', 'in_chair', 'completed', 'no_show', 'cancelled']

/** All appointments of both barbers: a day board or a searchable list. */
export function Appointments() {
  const { t } = useAdminT()
  const { data } = useStore()
  const [view, setView] = useState<'day' | 'list'>('day')
  const [date, setDate] = useState(() => new Date())
  const [barber, setBarber] = useState<'all' | BarberId>('all')
  const [status, setStatus] = useState<'all' | AppointmentStatus>('all')
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Appointment | null>(null)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [creating, setCreating] = useState(false)

  const filtered = useMemo(() => {
    const today = startOfDay(new Date()).toISOString()
    const needle = q.trim().toLowerCase()
    return data.appointments
      .filter((a) => barber === 'all' || a.barberId === barber)
      .filter((a) => status === 'all' || a.status === status)
      .filter((a) => (view === 'day' ? sameDay(new Date(a.start), date) : when === 'upcoming' ? a.start >= today : a.start < today))
      .filter((a) => {
        if (!needle) return true
        const c = data.clients.find((x) => x.id === a.clientId)
        return `${clientName(c)} ${c?.phone ?? ''} ${a.ref}`.toLowerCase().includes(needle) || (/^[\d\s+()-]{3,}$/.test(needle) && (c?.phone.replace(/\D/g, '') ?? '').includes(needle.replace(/\D/g, '')))
      })
      .sort((a, b) => (view === 'list' && when === 'past' ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)))
  }, [data, barber, status, view, when, date, q])

  return (
    <div>
      <PageHeader
        title={<b>{t.appts.title}</b>}
        intro={t.appts.intro}
        actions={
          <Btn tone="primary" size="lg" onClick={() => setCreating(true)}>
            <Plus className="size-5" /> {t.overview.newAppointment}
          </Btn>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          size="md"
          value={view}
          label={t.appts.title}
          onChange={setView}
          options={[
            { id: 'day', label: t.appts.day },
            { id: 'list', label: t.appts.list },
          ]}
        />
        <Select value={barber} label={t.appts.allBarbers} onChange={(v) => setBarber(v as typeof barber)}>
          <option value="all">{t.appts.allBarbers}</option>
          {data.barbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select value={status} label={t.appts.allStatuses} onChange={(v) => setStatus(v as typeof status)}>
          <option value="all">{t.appts.allStatuses}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t.status[s]}
            </option>
          ))}
        </Select>
      </div>

      {view === 'day' ? (
        <>
          <div className="mb-4">
            <DayPicker date={date} onChange={setDate} />
          </div>
          <Card className="mb-4" pad={false}>
            <div className="px-3 py-4 md:p-6">
              <DayBoard date={date} barberIds={barber === 'all' ? undefined : [barber]} onOpen={setOpen} />
            </div>
          </Card>
        </>
      ) : (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Segmented
            value={when}
            label={t.appts.upcoming}
            onChange={setWhen}
            options={[
              { id: 'upcoming', label: t.appts.upcoming },
              { id: 'past', label: t.appts.past },
            ]}
          />
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-paper/40" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.appts.search} aria-label={t.appts.search} className={`${inputCls} mt-0 pl-10`} />
          </div>
        </div>
      )}

      {view === 'day' ? (
        <CompactApptList list={filtered} onOpen={setOpen} showBarber={barber === 'all'} title={t.appts.countTitle(filtered.length)} empty={t.appts.empty} />
      ) : (
        <Card title={t.appts.count(filtered.length)}>
          {filtered.length === 0 ? (
            <Empty>{t.appts.empty}</Empty>
          ) : (
            <ul className="-mx-3 -my-1">
              {filtered.slice(0, 200).map((a) => (
                <ApptRow key={a.id} a={a} onOpen={setOpen} showBarber={barber === 'all'} showDate />
              ))}
            </ul>
          )}
        </Card>
      )}

      <AppointmentSheet
        appt={open}
        onClose={() => setOpen(null)}
        onEdit={(a) => {
          setOpen(null)
          setEditing(a)
        }}
      />
      <AppointmentForm
        open={creating || !!editing}
        editing={editing}
        initial={{ date: toKey(date), barberId: barber === 'all' ? undefined : barber }}
        onClose={() => (setCreating(false), setEditing(null))}
      />
    </div>
  )
}
