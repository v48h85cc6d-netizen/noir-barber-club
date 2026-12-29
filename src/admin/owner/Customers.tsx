import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Phone, Search } from 'lucide-react'
import { useStore } from '../data/store'
import type { Appointment, Client } from '../data/types'
import { isCollected } from '../data/select'
import { clientName } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { Avatar, Btn, Card, Empty, Field, PageHeader, Sheet, inputCls, useAct } from '../ui'
import { AppointmentSheet, ApptRow } from '../appointments'

/** Everyone who booked (no customer accounts): name, phone, notes and booking history. */
export function Customers() {
  const { t, fmt, money } = useAdminT()
  const { data } = useStore()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Client | null>(null)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const digits = /^[\d\s+()-]{3,}$/.test(q.trim()) ? q.replace(/\D/g, '') : ''
    return data.clients
      .filter((c) => !needle || `${c.firstName} ${c.lastName}`.toLowerCase().includes(needle) || (digits && c.phone.replace(/\D/g, '').includes(digits)))
      .map((c) => {
        const list = data.appointments.filter((a) => a.clientId === c.id)
        const done = list.filter((a) => a.status === 'completed')
        const last = done.map((a) => a.start).sort().pop()
        return { c, visits: done.length, spent: list.filter(isCollected).reduce((s, a) => s + a.payment!.amount, 0), last }
      })
      .sort((a, b) => (b.last ?? '').localeCompare(a.last ?? ''))
  }, [data, q])

  return (
    <div>
      <PageHeader title={<b>{t.customers.title}</b>} intro={t.customers.intro} />
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-paper/40" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.customers.search} aria-label={t.customers.search} className={`${inputCls} mt-0 pl-10`} />
      </div>
      <Card title={`${t.customers.title} · ${rows.length}`}>
        {rows.length === 0 ? (
          <Empty>{t.customers.empty}</Empty>
        ) : (
          <ul className="-mx-3 -my-1">
            {rows.slice(0, 200).map(({ c, visits, spent, last }) => (
              <li key={c.id}>
                <button type="button" onClick={() => setOpen(c)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-white/70">
                  <Avatar name={clientName(c)} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{clientName(c)}</span>
                    <span className="block truncate text-sm text-paper/55">{c.phone}</span>
                  </span>
                  <span className="hidden text-right text-sm sm:block">
                    <span className="block tabular-nums">{money(spent)}</span>
                    <span className="text-xs text-paper/45">
                      {t.customers.visits}: {visits}
                      {last ? ` · ${fmt.date(new Date(last), { day: 'numeric', month: 'short' })}` : ''}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-paper/30" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <CustomerSheet client={open} onClose={() => setOpen(null)} />
    </div>
  )
}

function CustomerSheet({ client, onClose }: { client: Client | null; onClose: () => void }) {
  const { t, fmt, money } = useAdminT()
  const { data, updateClient } = useStore()
  const act = useAct()
  const c = client ? (data.clients.find((x) => x.id === client.id) ?? client) : null
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', email: '', notes: '' })
  const [appt, setAppt] = useState<Appointment | null>(null)
  useEffect(() => {
    if (c) setForm({ firstName: c.firstName, lastName: c.lastName, phone: c.phone, email: c.email ?? '', notes: c.notes })
  }, [c?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const list = c ? data.appointments.filter((a) => a.clientId === c.id).sort((a, b) => b.start.localeCompare(a.start)) : []
  const nowIso = new Date().toISOString()
  const next = [...list].reverse().find((a) => a.start >= nowIso && a.status !== 'cancelled')

  return (
    <Sheet open={!!c} onClose={onClose} title={clientName(c ?? undefined)} wide>
      {c && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-sm font-medium text-ink">
              <Phone className="size-4" strokeWidth={1.5} /> {c.phone}
            </a>
          </div>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="label text-paper/45">{t.customers.since}</dt>
              <dd className="mt-1">{fmt.date(new Date(c.since), { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
            </div>
            <div>
              <dt className="label text-paper/45">{t.customers.visits}</dt>
              <dd className="mt-1">{list.filter((a) => a.status === 'completed').length}</dd>
            </div>
            <div>
              <dt className="label text-paper/45">{t.customers.spent}</dt>
              <dd className="mt-1">{money(list.filter(isCollected).reduce((s, a) => s + a.payment!.amount, 0))}</dd>
            </div>
            <div>
              <dt className="label text-paper/45">{t.customers.next}</dt>
              <dd className="mt-1">{next ? fmt.date(new Date(next.start), { day: 'numeric', month: 'short' }) : '—'}</dd>
            </div>
          </dl>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault()
              act(updateClient(c.id, form), t.customers.saved)
            }}
          >
            <Field label={t.form.firstName}>
              <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} maxLength={40} className={inputCls} />
            </Field>
            <Field label={t.form.lastName}>
              <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} maxLength={40} className={inputCls} />
            </Field>
            <Field label={t.form.phone}>
              <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={22} className={inputCls} />
            </Field>
            <Field label={t.form.emailOpt}>
              <input type="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} maxLength={120} className={inputCls} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t.customers.notes}>
                <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} className={`${inputCls} resize-none`} />
              </Field>
            </div>
            <Btn type="submit" tone="primary" className="sm:col-span-2">
              {t.common.save}
            </Btn>
          </form>
          <div>
            <div className="label mb-2 text-paper/45">
              {t.customers.bookings} · {list.length}
            </div>
            <ul className="-mx-3">
              {list.map((a) => (
                <ApptRow key={a.id} a={a} onOpen={setAppt} showBarber showDate />
              ))}
            </ul>
          </div>
          <AppointmentSheet appt={appt} onClose={() => setAppt(null)} />
        </div>
      )}
    </Sheet>
  )
}
