import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { AlertCircle, ArrowRight, CalendarCheck, Loader2 } from 'lucide-react'
import { useBooking } from '../context/booking'
import { useDb } from '../demo/db'
import { cancelByCustomer, findMyAppointments, type CustomerView, type Person } from '../demo/bookings'
import { endTime } from '../lib/schedule'
import { useI18n } from '../i18n'
import { isLive } from '../lib/supabase'
import { DemoNote, Drawer, DrawerHeader, ease } from './BookingWidget'
import { SummaryRow } from './Summary'

/** "My appointments": customers find, view and cancel their bookings with first name, last name and phone — no account, no code. */
export function ManageDrawer() {
  const { manage, closeManage } = useBooking()
  const { t } = useI18n()
  return (
    <Drawer open={!!manage} onClose={closeManage} label={t.manage.dialog}>
      {manage && <ManageFlow key={manage.nonce} initial={manage.person} />}
    </Drawer>
  )
}

const box = 'mt-2 w-full rounded-lg border border-line bg-ash/50 px-3.5 py-3 text-[0.95rem] outline-none transition-colors placeholder:text-paper/30 focus:border-paper/60'
const DONE: CustomerView['status'][] = ['completed', 'no_show']

function ManageFlow({ initial }: { initial?: Person }) {
  const { closeManage } = useBooking()
  const { t } = useI18n()
  const db = useDb()
  const [form, setForm] = useState<Person>(initial ?? { firstName: '', lastName: '', phone: '' })
  // the details that matched: kept only in memory while the drawer is open
  const [person, setPerson] = useState<Person | null>(null)
  const [list, setList] = useState<CustomerView[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [searching, setSearching] = useState(false)
  const search = async (p: Person) => {
    if (!p.firstName.trim() || !p.lastName.trim() || !p.phone.trim()) return setError(t.manage.errRequired)
    if (searching) return
    setSearching(true)
    const r = await findMyAppointments(p)
    setSearching(false)
    if (!r.ok) return setError(r.error === 'rate_limited' ? t.manage.errRate : r.error === 'network' ? t.live.errNetwork : t.manage.errInvalid)
    if (!r.appointments.length) {
      setList(null)
      return setError(t.manage.errNotFound)
    }
    setError(null)
    setPerson(p)
    setList(r.appointments)
  }

  // right after booking: search straight away with the details just used
  useEffect(() => {
    if (initial) void search(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // live: a status set at the shop shows up without searching again (same details, no extra search counted)
  useEffect(() => {
    // (demo only: the database is not searched again in the background — every search counts towards its limit)
    if (!person || isLive) return
    const r = findMyAppointmentsLive(person)
    if (r) setList(r)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db])

  return (
    <>
      <DrawerHeader eyebrow={t.manage.eyebrow} title={list ? t.manage.listTitle : t.manage.title} onClose={closeManage} closeLabel={t.common.close} />
      <div className="relative flex-1 overflow-y-auto overscroll-contain px-5 py-6 md:px-8">
        {error && (
          <p role="alert" className="mb-5 flex gap-2.5 rounded-xl border border-[#d96c5f]/40 bg-[#d96c5f]/10 p-3 text-sm text-[#f0b2a9]" data-testid="manage-error">
            <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} /> {error}
          </p>
        )}

        {list && person ? (
          <AppointmentList
            list={list}
            person={person}
            onChanged={(v) => setList((l) => l && l.map((x) => (x.id === v.id ? v : x)))}
            onError={setError}
            onAgain={() => {
              setList(null)
              setPerson(null)
              setError(null)
            }}
          />
        ) : (
          <div>
            <p className="-mt-2 text-sm leading-relaxed text-paper/55">{t.manage.intro}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void search(form)
              }}
              className="mt-7 grid gap-5"
              noValidate
              data-testid="manage-form"
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="label text-paper/45">{t.steps.fields.firstName}</span>
                  <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder={t.steps.placeholders.firstName} autoComplete="given-name" maxLength={40} className={box} data-testid="manage-first" />
                </label>
                <label className="block">
                  <span className="label text-paper/45">{t.steps.fields.lastName}</span>
                  <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder={t.steps.placeholders.lastName} autoComplete="family-name" maxLength={40} className={box} data-testid="manage-last" />
                </label>
              </div>
              <label className="block">
                <span className="label text-paper/45">{t.manage.phoneLabel}</span>
                <input type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={t.steps.placeholders.phone} autoComplete="tel" maxLength={22} className={box} data-testid="manage-phone" />
              </label>
              <button type="submit" disabled={searching} aria-busy={searching} className="group/btn flex h-11 items-center gap-2 self-start rounded-full bg-paper pl-5 pr-1.5 text-sm font-medium text-ink" data-testid="manage-find">
                {t.manage.find}
                <span className="grid size-8 place-items-center rounded-full bg-ink text-paper">
                  <ArrowRight className="size-4" strokeWidth={1.75} />
                </span>
              </button>
            </form>
            <DemoNote className="mt-8" />
          </div>
        )}
      </div>
    </>
  )
}

/** Re-read the list for details that already matched (does not count as a new search). */
function findMyAppointmentsLive(p: Person): CustomerView[] | null {
  const r = findMyAppointments(p, new Date(), { live: true })
  return !(r instanceof Promise) && r.ok ? r.appointments : null
}

function AppointmentList({ list, person, onChanged, onError, onAgain }: { list: CustomerView[]; person: Person; onChanged: (v: CustomerView) => void; onError: (e: string | null) => void; onAgain: () => void }) {
  const { t } = useI18n()
  const { open } = useBooking()
  const now = Date.now()
  const groups = useMemo(() => {
    const upcoming = list.filter((a) => a.status !== 'cancelled' && !DONE.includes(a.status) && new Date(a.start).getTime() + a.duration * 60_000 > now).sort((a, b) => a.start.localeCompare(b.start))
    const cancelled = list.filter((a) => a.status === 'cancelled').sort((a, b) => b.start.localeCompare(a.start))
    const past = list.filter((a) => !upcoming.includes(a) && !cancelled.includes(a)).sort((a, b) => b.start.localeCompare(a.start))
    return [
      { key: 'upcoming', title: t.manage.upcoming, items: upcoming },
      { key: 'past', title: t.manage.past, items: past },
      { key: 'cancelled', title: t.manage.cancelledH, items: cancelled },
    ]
  }, [list, now, t])
  const name = `${list[0].firstName} ${list[0].lastName}`
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} data-testid="manage-list">
      <p className="-mt-2 text-sm text-paper/55">{t.manage.found(name, list.length)}</p>
      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <section key={g.key} className="mt-7" data-testid={`manage-group-${g.key}`}>
              <h3 className="label mb-2.5 text-paper/45">
                {g.title} · {g.items.length}
              </h3>
              <ul className="space-y-3">
                {g.items.map((a) => (
                  <AppointmentCard key={a.id} a={a} person={person} onChanged={onChanged} onError={onError} />
                ))}
              </ul>
            </section>
          ),
      )}
      <div className="mt-8 flex flex-wrap gap-2">
        <button type="button" onClick={open} className="flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-sm font-medium text-ink hover:bg-white">
          <CalendarCheck className="size-4" strokeWidth={1.5} /> {t.manage.bookAgain}
        </button>
        <button type="button" onClick={onAgain} className="flex h-11 items-center rounded-full border border-paper/30 px-5 text-sm hover:border-paper">
          {t.manage.another}
        </button>
      </div>
      <DemoNote className="mt-6" />
    </motion.div>
  )
}

function AppointmentCard({ a, person, onChanged, onError }: { a: CustomerView; person: Person; onChanged: (v: CustomerView) => void; onError: (e: string | null) => void }) {
  const { t, fmt } = useI18n()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [justCancelled, setJustCancelled] = useState(false)
  const r = t.panel.rows
  const start = new Date(a.start)
  const hhmm = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`
  const open = a.status !== 'cancelled' && !DONE.includes(a.status)

  const cancel = async () => {
    if (busy) return
    setBusy(true)
    // name + phone are checked again inside the write
    const res = await cancelByCustomer(a.id, { person }, undefined, a)
    setBusy(false)
    setConfirming(false)
    if (res.ok) {
      setJustCancelled(true)
      onError(null)
      onChanged(res.view)
    } else
      onError(
        res.error === 'too_late' ? t.manage.errTooLate : res.error === 'already_cancelled' ? t.manage.errAlready : res.error === 'rate_limited' ? t.manage.errRate : res.error === 'network' ? t.live.errNetwork : t.manage.errNotFound,
      )
  }

  return (
    <li className="rounded-2xl border border-line bg-ash/40 p-4" data-testid="manage-appt" data-status={a.status}>
      <div className="label inline-flex items-center gap-2 rounded-full border border-paper/25 px-3 py-1.5 text-paper/70" role="status">
        <span className={`size-1.5 rounded-full ${a.status === 'cancelled' ? 'bg-[#d96c5f]' : DONE.includes(a.status) ? 'bg-paper/60' : 'bg-[#7fcfa6]'}`} />
        {t.manage.statuses[a.status]}
        {a.status === 'cancelled' && a.cancelledBy && a.cancelledBy !== 'customer' ? ` · ${t.manage.byShop}` : ''}
      </div>
      {justCancelled && <p className="mt-3 text-sm leading-snug">{t.manage.cancelledLead}</p>}
      <div className="mt-3 text-[0.95rem]">
        <SummaryRow label={r.name} value={`${a.firstName} ${a.lastName}`} step={0} />
        <SummaryRow label={r.date} value={fmt.date(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} step={3} />
        <SummaryRow label={r.time} value={`${hhmm} – ${endTime(hhmm, a.duration)}`} step={3} />
        <SummaryRow label={r.barber} value={a.barberName} step={2} />
        <SummaryRow label={r.services} value={a.items.map((i) => t.services.items[i.serviceId as keyof typeof t.services.items]?.name ?? i.serviceId).join(', ')} step={1} />
        <SummaryRow label={r.duration} value={`${a.duration} ${t.common.min}`} step={1} />
        <SummaryRow label={r.pay} value={open ? t.panel.inShop(fmt.price(a.price)) : fmt.price(a.price)} step={4} />
      </div>

      {a.canCancel && !confirming && (
        <button type="button" onClick={() => setConfirming(true)} className="mt-4 flex h-11 items-center gap-2 rounded-full border border-[#d96c5f]/60 px-5 text-sm text-[#f0b2a9] hover:bg-[#d96c5f]/10" data-testid="manage-cancel">
          {t.manage.cancel}
        </button>
      )}
      {confirming && (
        <div className="mt-4 rounded-xl border border-[#d96c5f]/40 bg-[#d96c5f]/10 p-4">
          <p className="text-sm text-paper/80">{t.manage.confirmCancel}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={cancel} disabled={busy} className="flex h-10 items-center gap-2 rounded-full bg-[#d96c5f] px-4 text-sm font-medium text-ink disabled:opacity-50" data-testid="manage-yes">
              {busy && <Loader2 className="size-4 animate-spin" />} {t.manage.yesCancel}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="flex h-10 items-center rounded-full border border-paper/30 px-4 text-sm hover:border-paper">
              {t.manage.keep}
            </button>
          </div>
        </div>
      )}
      {!a.canCancel && open && <p className="mt-4 text-sm text-paper/55">{t.manage.callToChange}</p>}
    </li>
  )
}
