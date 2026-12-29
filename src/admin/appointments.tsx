import { useEffect, useMemo, useRef, useState } from 'react'
import { Banknote, ChevronRight, Mail, Pencil, Phone, RotateCw, Search, Undo2, X } from 'lucide-react'
import { barberOptions, useStore, type AppointmentInput } from './data/store'
import type { Appointment, AppointmentStatus, BarberId, BookingSource } from './data/types'
import { endOf, hhmm, sameDay, toMin, workMinutes } from './data/select'
import { clientName, fromKey, slotsForBarber, toKey, workWindows } from '../demo/bookings'
import { useAdminT } from './i18n'
import { BarberAvatar, Btn, Empty, Field, Segmented, Select, Sheet, StatusPill, Tag, inputCls, useAct, useNow, useToast } from './ui'
import { sendConfirmation } from '../booking/mail'

const ALL: AppointmentStatus[] = ['booked', 'confirmed', 'arrived', 'in_chair', 'completed', 'no_show', 'cancelled']
/** The usual order of work at the chair; the first allowed one is offered as the big button. */
const FLOW: AppointmentStatus[] = ['confirmed', 'arrived', 'in_chair', 'completed']

/** Block colours for the day board, by status (the label is always shown too). */
export const BLOCK: Record<AppointmentStatus, string> = {
  booked: 'border-paper/12 bg-white/90 text-paper/85 shadow-[0_2px_6px_-3px_rgba(31,30,28,0.15)]',
  confirmed: 'border-[#3f74b8]/30 bg-[#eaf1fa] text-[#1f3f6b]',
  arrived: 'border-[#b8935a]/45 bg-[#f6ecdb] text-[#5c4420]',
  in_chair: 'border-[#c9a46b] bg-[#d2b07a] text-[#1f1e1c] shadow-[0_6px_14px_-8px_rgba(168,128,63,0.8)]',
  completed: 'border-[#2f8f62]/25 bg-[#e8f4ee] text-[#1f5a3d]',
  no_show: 'border-[#b84a66]/25 bg-[#f8eaee] text-[#7d2c42]',
  cancelled: 'border-paper/8 bg-transparent text-paper/40 line-through',
}

/** Names of the services in an appointment, in the active language. */
export function useServiceList() {
  const { serviceName } = useAdminT()
  return (a: Pick<Appointment, 'items'>) => a.items.map((i) => serviceName(i.serviceId)).join(', ')
}

/** Allowed status moves for the signed-in person (the store checks again on save). */
function useOptions(a: Appointment | null) {
  const { session } = useStore()
  if (!a) return []
  return session.role === 'owner' ? ALL.filter((s) => s !== a.status) : barberOptions(a)
}

/* ———————————————————— one row in a list ———————————————————— */

export function ApptRow({ a, onOpen, showBarber, showDate }: { a: Appointment; onOpen: (a: Appointment) => void; showBarber?: boolean; showDate?: boolean }) {
  const { t, fmt, money } = useAdminT()
  const { data } = useStore()
  const services = useServiceList()
  const client = data.clients.find((c) => c.id === a.clientId)
  const barber = data.barbers.find((b) => b.id === a.barberId)
  const unpaid = a.status === 'completed' && !a.payment
  return (
    <li>
      <button type="button" onClick={() => onOpen(a)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/70 md:gap-4">
        <div className="w-14 shrink-0 text-center">
          {showDate && <div className="label text-[0.6rem] text-paper/45">{fmt.date(new Date(a.start), { day: 'numeric', month: 'short' })}</div>}
          <div className="font-mono text-sm font-semibold tabular-nums">{hhmm(a.start)}</div>
          <div className="text-[0.68rem] text-paper/45">{a.duration} {t.common.min}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className={`truncate font-medium ${a.status === 'cancelled' ? 'text-paper/45 line-through' : ''}`}>{clientName(client)}</div>
          <div className="truncate text-sm text-paper/55">
            {showBarber && barber ? `${barber.name} · ` : ''}
            {services(a)}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <StatusPill status={a.status} />
          <span className={`text-xs tabular-nums ${unpaid ? 'font-medium text-[#83570a]' : 'text-paper/50'}`}>
            {money(a.payment?.amount ?? a.price)}
            {a.payment ? ` · ${t.pay.paid}` : unpaid ? ` · ${t.pay.unpaid}` : ''}
          </span>
        </div>
        <ChevronRight className="size-4 shrink-0 text-paper/30" />
      </button>
    </li>
  )
}

/* ———————————————————— details sheet ———————————————————— */

export function AppointmentSheet({ appt, onClose, onEdit }: { appt: Appointment | null; onClose: () => void; onEdit?: (a: Appointment) => void }) {
  const { t, fmt, money } = useAdminT()
  const { data, session, setStatus, recordPayment, clearPayment } = useStore()
  const act = useAct()
  const services = useServiceList()
  const a = appt ? (data.appointments.find((x) => x.id === appt.id) ?? appt) : null
  const client = a ? data.clients.find((c) => c.id === a.clientId) : undefined
  const barber = a ? data.barbers.find((b) => b.id === a.barberId) : undefined
  const isOwner = session.role === 'owner'
  const options = useOptions(a)
  // only forward along the usual flow (never suggest going back)
  const next = a && !a.payment ? FLOW.slice(FLOW.indexOf(a.status as (typeof FLOW)[number]) + 1).find((s) => options.includes(s)) : undefined
  // with cash recorded the status is locked (undo the payment first)
  const others = a?.payment ? [] : options.filter((s) => s !== next && s !== 'cancelled')
  const [amount, setAmount] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  useEffect(() => {
    setAmount(a ? String(a.price) : '')
    setConfirmCancel(false)
  }, [a?.id, a?.price]) // eslint-disable-line react-hooks/exhaustive-deps

  // a barber's data only holds his own appointments, so his history is his own
  const history = a ? data.appointments.filter((x) => x.clientId === a.clientId && x.id !== a.id).sort((x, y) => y.start.localeCompare(x.start)) : []
  const when = (iso: string) => `${fmt.date(new Date(iso), { day: 'numeric', month: 'short' })} ${hhmm(iso)}`
  const who = (by: string, name: string) => (by === 'customer' ? t.appt.byCustomer : name)

  return (
    <Sheet open={!!a} onClose={onClose} title={clientName(client) || t.appt.title} wide>
      {a && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={a.status} size="md" />
            <Tag>{t.source[a.source]}</Tag>
            {a.status === 'completed' && <Tag tone={a.payment ? 'good' : 'warn'}>{a.payment ? t.pay.paid : t.pay.unpaid}</Tag>}
            <Tag tone="gold">{a.ref}</Tag>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
            <div>
              <dt className="label text-paper/45">{t.appt.date}</dt>
              <dd className="mt-1">{fmt.date(new Date(a.start), { weekday: 'short', day: 'numeric', month: 'short' })}</dd>
            </div>
            <div>
              <dt className="label text-paper/45">{t.appt.time}</dt>
              <dd className="mt-1 tabular-nums">
                {hhmm(a.start)}–{hhmm(endOf(a))} · {a.duration} {t.common.min}
              </dd>
            </div>
            <div>
              <dt className="label text-paper/45">{t.appt.barber}</dt>
              <dd className="mt-1 flex items-center gap-2">
                {barber && <BarberAvatar image={barber.image} name={barber.name} size={22} />}
                {barber?.name}
              </dd>
            </div>
            {client && (
              <div>
                <dt className="label text-paper/45">{t.common.phone}</dt>
                <dd className="mt-1">
                  <a href={`tel:${client.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
                    <Phone className="size-3.5" strokeWidth={1.5} /> {client.phone}
                  </a>
                </dd>
              </div>
            )}
            {client?.email && (
              <div className="col-span-2">
                <dt className="label text-paper/45">{t.form.email}</dt>
                <dd className="mt-1 [overflow-wrap:anywhere]">
                  <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
                    <Mail className="size-3.5" strokeWidth={1.5} /> {client.email}
                  </a>
                </dd>
              </div>
            )}
          </dl>

          <div className="rounded-2xl border border-paper/[0.07] bg-white/60 p-4">
            <div className="label mb-2 text-paper/45">{t.appt.services}</div>
            <ul className="space-y-1.5 text-sm">
              {a.items.map((i) => (
                <li key={i.serviceId} className="flex justify-between gap-3">
                  <span>{services({ items: [i] })}</span>
                  <span className="tabular-nums text-paper/60">
                    {i.duration} {t.common.min} · {money(i.price)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-paper/[0.07] pt-3 font-semibold">
              <span>{t.common.total}</span>
              <span className="tabular-nums">{money(a.price)}</span>
            </div>
          </div>

          {a.note && (
            <div className="rounded-xl border border-paper/[0.07] bg-white/60 p-3 text-sm">
              <span className="label mr-2 text-paper/45">{t.appt.note}</span>
              {a.note}
            </div>
          )}
          {client?.notes && (
            <div className="rounded-xl border border-[#d2b07a]/25 bg-[#d2b07a]/[0.06] p-3 text-sm text-paper/85">
              <span className="label mr-2 text-[#8a6a33]">{t.customers.notes}</span>
              {client.notes}
            </div>
          )}

          {/* status — one big "next step" button, the rest small */}
          {(next || others.length > 0) && (
            <div>
              <div className="label mb-2 text-paper/45">{t.appt.changeStatus}</div>
              {next && (
                <Btn tone="primary" size="lg" className="mb-2 w-full" onClick={() => act(setStatus(a.id, next), t.appt.statusSaved(t.status[next]))}>
                  {t.appt.nextStep}: {t.status[next]}
                </Btn>
              )}
              <div className="flex flex-wrap gap-2">
                {others.map((s) => (
                  <button key={s} type="button" onClick={() => act(setStatus(a.id, s), t.appt.statusSaved(t.status[s]))} className="rounded-full transition-transform hover:-translate-y-0.5">
                    <StatusPill status={s} size="md" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* cash */}
          {a.status === 'completed' && (
            <div className="rounded-2xl border border-paper/[0.07] bg-white/60 p-4">
              <div className="label mb-2 flex items-center gap-2 text-paper/45">
                <Banknote className="size-4" strokeWidth={1.5} /> {t.pay.cash}
              </div>
              {a.payment ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm">{t.pay.recorded(money(a.payment.amount), a.payment.byName, when(a.payment.at))}</span>
                  {isOwner && (
                    <Btn size="sm" tone="danger" onClick={() => window.confirm(t.pay.undoConfirm) && act(clearPayment(a.id), t.pay.removed)}>
                      <Undo2 className="size-3.5" /> {t.pay.undo}
                    </Btn>
                  )}
                </div>
              ) : (
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    act(recordPayment(a.id, Math.round(Number(amount))), t.pay.saved)
                  }}
                >
                  <Field label={t.pay.amount}>
                    <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} className={`${inputCls} w-40 text-lg font-semibold tabular-nums`} />
                  </Field>
                  <Btn type="submit" tone="gold" size="lg">
                    <Banknote className="size-5" strokeWidth={1.5} /> {t.pay.recordShort}
                  </Btn>
                </form>
              )}
            </div>
          )}
          {!a.payment && a.status !== 'completed' && a.status !== 'cancelled' && a.status !== 'no_show' && <p className="text-xs text-paper/50">{t.pay.onlyCompleted}</p>}

          {a.status !== 'cancelled' && <MailPanel appt={a} hasEmail={!!client?.email} />}

          {a.cancelled && <p className="text-sm text-paper/60">{t.appt.cancelledBy(who(a.cancelled.by, a.cancelled.name), when(a.cancelled.at))}</p>}

          <div className="flex flex-wrap gap-2">
            {isOwner && onEdit && a.status !== 'cancelled' && a.status !== 'completed' && (
              <Btn onClick={() => onEdit(a)}>
                <Pencil className="size-4" strokeWidth={1.5} /> {t.appt.edit}
              </Btn>
            )}
            {options.includes('cancelled') && !a.payment && !confirmCancel && (
              <Btn tone="danger" onClick={() => setConfirmCancel(true)}>
                <X className="size-4" /> {t.appt.cancel}
              </Btn>
            )}
          </div>
          {confirmCancel && (
            <div className="rounded-2xl border border-[#b84a66]/30 bg-[#b84a66]/[0.06] p-4">
              <p className="text-sm">{t.appt.cancelConfirm}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn
                  tone="danger"
                  onClick={() => {
                    if (act(setStatus(a.id, 'cancelled'), t.appt.cancelled)) setConfirmCancel(false)
                  }}
                >
                  {t.appt.cancel}
                </Btn>
                <Btn onClick={() => setConfirmCancel(false)}>{t.common.back}</Btn>
              </div>
            </div>
          )}

          <div>
            <div className="label mb-2 text-paper/45">{t.appt.history}</div>
            {history.length === 0 ? (
              <p className="text-sm text-paper/50">{t.appt.historyEmpty}</p>
            ) : (
              <ul className="divide-y divide-paper/[0.06] text-sm">
                {history.slice(0, 8).map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="shrink-0 tabular-nums text-paper/60">{fmt.date(new Date(h.start), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    <span className="min-w-0 flex-1 truncate">{services(h)}</span>
                    <StatusPill status={h.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}

/* ———————————————————— create / edit (owner) ———————————————————— */

export function AppointmentForm({ open, onClose, editing, initial }: { open: boolean; onClose: () => void; editing?: Appointment | null; initial?: { date?: string; barberId?: BarberId } }) {
  const { t, money, serviceName } = useAdminT()
  const { data, createAppointment, updateAppointment } = useStore()
  const act = useAct()
  const now = useNow()
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [query, setQuery] = useState('')
  const [clientId, setClientId] = useState<string | null>(null)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [barberId, setBarberId] = useState<BarberId>('yusuf')
  const [date, setDate] = useState(toKey(new Date()))
  const [time, setTime] = useState('')
  const [note, setNote] = useState('')
  const [source, setSource] = useState<BookingSource>('phone')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    if (editing) {
      setMode('existing')
      setClientId(editing.clientId)
      setServiceIds(editing.items.map((i) => i.serviceId))
      setBarberId(editing.barberId)
      setDate(toKey(new Date(editing.start)))
      setTime(hhmm(editing.start))
      setNote(editing.note ?? '')
    } else {
      setMode('existing')
      setClientId(null)
      setQuery('')
      setFirst('')
      setLast('')
      setPhone('')
      setServiceIds([])
      setBarberId(initial?.barberId ?? 'yusuf')
      setDate(initial?.date ?? toKey(new Date()))
      setTime('')
      setNote('')
      setSource('phone')
    }
  }, [open, editing, initial?.date, initial?.barberId])

  const services = data.services.filter((s) => s.active)
  const picked = services.filter((s) => serviceIds.includes(s.id))
  const price = picked.reduce((a, s) => a + s.price, 0)
  const duration = picked.reduce((a, s) => a + (s.duration ?? 0), 0)
  const barber = data.barbers.find((b) => b.id === barberId)
  const slots = useMemo(
    () => (barber && duration ? slotsForBarber(data, barber, fromKey(date), duration, now, { ignoreId: editing?.id, staff: true }).filter((s) => s.available) : []),
    [data, barber, date, duration, now, editing?.id],
  )
  const matches = query.trim()
    ? data.clients.filter((c) => `${c.firstName} ${c.lastName} ${c.phone}`.toLowerCase().includes(query.trim().toLowerCase()) || (/^[\d\s+()-]{3,}$/.test(query.trim()) && c.phone.replace(/\D/g, '').includes(query.replace(/\D/g, '')))).slice(0, 6)
    : []
  const chosen = data.clients.find((c) => c.id === clientId)
  const hasCustomer = editing || (mode === 'existing' ? !!chosen : first.trim() && last.trim() && phone.trim())
  const ready = hasCustomer && picked.length > 0 && duration > 0 && time && slots.some((s) => s.time === time)

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    const base = { barberId, serviceIds, date, time, note }
    const r = editing
      ? await updateAppointment(editing.id, base)
      : await createAppointment({ ...base, source, ...(mode === 'existing' ? { clientId: clientId! } : { customer: { firstName: first, lastName: last, phone, ...(email.trim() ? { email } : {}) } }) } as AppointmentInput)
    setBusy(false)
    if (act(r, editing ? t.appt.updated : t.appt.created)) onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={editing ? t.form.editTitle : t.form.newTitle} wide>
      <div className="space-y-6">
        {/* customer */}
        <div>
          <div className="label mb-2 text-paper/45">{t.form.customer}</div>
          {editing ? (
            <p className="font-medium">{clientName(chosen)}</p>
          ) : (
            <>
              <Segmented
                value={mode}
                label={t.form.customer}
                onChange={setMode}
                options={[
                  { id: 'existing', label: t.form.existing },
                  { id: 'new', label: t.form.newCustomer },
                ]}
              />
              {mode === 'existing' ? (
                chosen ? (
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-paper/10 bg-white/70 px-3.5 py-2.5">
                    <span>
                      <span className="font-medium">{clientName(chosen)}</span> <span className="text-sm text-paper/55">{chosen.phone}</span>
                    </span>
                    <button type="button" aria-label={t.common.remove} onClick={() => setClientId(null)} className="grid size-8 place-items-center rounded-full hover:bg-white">
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <div className="relative mt-3">
                    <Search className="pointer-events-none absolute left-3.5 top-[calc(50%+4px)] size-4 -translate-y-1/2 text-paper/40" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.form.searchCustomer} className={`${inputCls} pl-10`} />
                    {matches.length > 0 && (
                      <ul className="mt-2 divide-y divide-paper/[0.06] overflow-hidden rounded-xl border border-paper/10 bg-white/90">
                        {matches.map((c) => (
                          <li key={c.id}>
                            <button type="button" onClick={() => setClientId(c.id)} className="flex w-full justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-white">
                              <span className="font-medium">{clientName(c)}</span>
                              <span className="text-paper/55">{c.phone}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label={t.form.firstName}>
                    <input value={first} onChange={(e) => setFirst(e.target.value)} maxLength={40} className={inputCls} />
                  </Field>
                  <Field label={t.form.lastName}>
                    <input value={last} onChange={(e) => setLast(e.target.value)} maxLength={40} className={inputCls} />
                  </Field>
                  <Field label={t.form.phone}>
                    <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={22} placeholder="+389 70 123 456" className={inputCls} />
                  </Field>
                  <Field label={t.form.emailOpt}>
                    <input type="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} placeholder="name@example.com" className={inputCls} />
                  </Field>
                </div>
              )}
            </>
          )}
        </div>

        {/* services */}
        <div>
          <div className="label mb-2 text-paper/45">{t.form.services}</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {services.map((s) => {
              const on = serviceIds.includes(s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  disabled={!s.duration}
                  onClick={() => {
                    setServiceIds(on ? serviceIds.filter((x) => x !== s.id) : [...serviceIds, s.id])
                    setTime('')
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-sm transition-colors disabled:opacity-40 ${on ? 'border-[#c9a46b] bg-[#d2b07a]/20' : 'border-paper/10 bg-white/60 hover:bg-white'}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{serviceName(s.id)}</span>
                    <span className="text-xs text-paper/50">{s.duration ? `${s.duration} ${t.common.min}` : t.form.noDuration}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{money(s.price)}</span>
                </button>
              )
            })}
          </div>
          {picked.length > 0 && <p className="mt-2 text-sm font-medium">{t.form.totals(money(price), duration)}</p>}
        </div>

        {/* barber, date */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.form.barber}>
            <Select
              className="mt-2 w-full"
              value={barberId}
              label={t.form.barber}
              onChange={(v) => {
                setBarberId(v as BarberId)
                setTime('')
              }}
            >
              {data.barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t.form.date}>
            <input
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value)
                setTime('')
              }}
              className={inputCls}
            />
          </Field>
        </div>

        {/* time */}
        <div>
          <div className="label mb-2 text-paper/45">{t.form.time}</div>
          {!duration ? (
            <p className="text-sm text-paper/50">{t.common.noServices}</p>
          ) : slots.length === 0 ? (
            <Empty>{t.form.noTimes}</Empty>
          ) : (
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {slots.map((s) => (
                <button
                  key={s.time}
                  type="button"
                  aria-pressed={time === s.time}
                  onClick={() => setTime(s.time)}
                  className={`h-11 rounded-xl border font-mono text-sm tabular-nums transition-colors ${time === s.time ? 'border-paper bg-paper text-ink' : 'border-paper/10 bg-white/60 hover:bg-white'}`}
                >
                  {s.time}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Field label={t.form.note}>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={inputCls} />
          </Field>
          {!editing && (
            <Field label={t.form.source}>
              <Select className="mt-2 w-full" value={source} label={t.form.source} onChange={(v) => setSource(v as BookingSource)}>
                {(['phone', 'walk_in', 'online'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t.source[s]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        <Btn tone="primary" size="lg" className="w-full" disabled={!ready || busy} onClick={submit}>
          {editing ? t.form.save : t.form.create}
        </Btn>
      </div>
    </Sheet>
  )
}

/* ———————————————————— day board ———————————————————— */

/** Barber lanes on a time axis for one day. */
export function DayBoard({ date, barberIds, onOpen }: { date: Date; barberIds?: BarberId[]; onOpen: (a: Appointment) => void }) {
  const { t } = useAdminT()
  const { data } = useStore()
  const services = useServiceList()
  const scroller = useRef<HTMLDivElement>(null)
  const now = useNow()
  const lanes = data.barbers.filter((b) => !barberIds || barberIds.includes(b.id))
  const dayHours = lanes.map((b) => b.hours[date.getDay()]).filter(Boolean) as { start: string; end: string }[]
  const open = dayHours.length ? Math.min(...dayHours.map((h) => toMin(h.start))) : 0
  const close = dayHours.length ? Math.max(...dayHours.map((h) => toMin(h.end))) : 0
  const span = close - open
  const pxPerMin = 2.2
  const width = span * pxPerMin
  const hours = Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => open + i * 60)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const showNow = sameDay(now, date) && nowMin >= open && nowMin <= close
  const hatch = 'bg-[repeating-linear-gradient(135deg,rgba(31,30,28,0.045)_0_6px,transparent_6px_12px)]'

  const dayKey = date.toDateString()
  useEffect(() => {
    if (showNow && scroller.current) scroller.current.scrollLeft = Math.max(0, (nowMin - open) * pxPerMin - 120)
    // only re-centre when the day changes, not every minute
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey])

  if (!dayHours.length) return <Empty>{t.common.closed}</Empty>

  return (
    <div className="flex min-w-0">
      <div className="w-24 shrink-0 pt-7 sm:w-32">
        {lanes.map((b) => {
          const h = b.hours[date.getDay()]
          return (
            <div key={b.id} className="flex h-[84px] items-center gap-2.5 pr-3">
              <BarberAvatar image={b.image} name={b.name} size={32} />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{b.name}</div>
                <div className="text-xs text-paper/45">{h && workMinutes(b, date) ? `${h.start}–${h.end}` : t.appts.off}</div>
              </div>
            </div>
          )
        })}
      </div>
      <div ref={scroller} className="cc-scroll relative min-w-0 flex-1 overflow-x-auto pb-1">
        <div className="relative" style={{ width }}>
          <div className="relative h-7">
            {hours.map((m, i) => (
              <span key={m} className={`absolute font-mono text-[10px] text-paper/40 ${i === 0 ? '' : i === hours.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: (m - open) * pxPerMin }}>
                {String(Math.floor(m / 60)).padStart(2, '0')}:00
              </span>
            ))}
          </div>
          {hours.map((m) => (
            <span key={m} aria-hidden className="absolute bottom-0 top-7 w-px bg-paper/[0.05]" style={{ left: (m - open) * pxPerMin }} />
          ))}
          {lanes.map((b) => {
            // everything outside the barber's working windows (hours minus breaks and blocks) is hatched
            const windows = workWindows(b, date)
            const gaps: [number, number][] = []
            let cur = open
            for (const [ws, we] of windows) {
              if (ws > cur) gaps.push([cur, ws])
              cur = Math.max(cur, we)
            }
            if (cur < close) gaps.push([cur, close])
            const list = data.appointments.filter((a) => a.barberId === b.id && sameDay(new Date(a.start), date))
            return (
              <div key={b.id} className="relative h-[84px] border-t border-paper/[0.05]">
                {gaps.map(([s, e]) => (
                  <div key={s} className={`absolute inset-y-2 rounded-lg ${hatch}`} style={{ left: (s - open) * pxPerMin, width: (e - s) * pxPerMin }} />
                ))}
                {list.map((a) => {
                  const s = new Date(a.start)
                  const left = (s.getHours() * 60 + s.getMinutes() - open) * pxPerMin
                  const client = data.clients.find((c) => c.id === a.clientId)
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onOpen(a)}
                      title={`${hhmm(a.start)} · ${clientName(client)} · ${services(a)} · ${t.status[a.status]}`}
                      className={`absolute inset-y-2 overflow-hidden rounded-lg border px-2 py-1.5 text-left transition-[transform,box-shadow] hover:z-10 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(31,30,28,0.45)] ${BLOCK[a.status]} ${a.status === 'cancelled' ? 'z-0 opacity-60' : 'z-[1]'}`}
                      style={{ left: left + 1, width: Math.max(18, a.duration * pxPerMin - 3) }}
                    >
                      <span className="block truncate text-[0.72rem] font-semibold leading-tight">{client?.firstName}</span>
                      <span className="block truncate text-[0.68rem] leading-tight opacity-75">{services(a)}</span>
                      <span className="mt-0.5 block truncate font-mono text-[0.6rem] opacity-60">{hhmm(a.start)}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
          {showNow && (
            <div aria-hidden className="pointer-events-none absolute bottom-0 top-5 z-20 w-px bg-[#a5803f]" style={{ left: (nowMin - open) * pxPerMin }}>
              <span className="absolute -left-[3px] -top-1 size-[7px] rounded-full bg-[#a5803f]" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Prev / today / next with the date in the middle. */
export function DayPicker({ date, onChange, period = 'day' }: { date: Date; onChange: (d: Date) => void; period?: 'day' | 'week' | 'month' }) {
  const { t, fmt } = useAdminT()
  const step = (n: number) => {
    const d = new Date(date)
    if (period === 'month') d.setMonth(d.getMonth() + n, 1)
    else d.setDate(d.getDate() + (period === 'week' ? 7 : 1) * n)
    onChange(d)
  }
  const label =
    period === 'month'
      ? fmt.date(date, { month: 'long', year: 'numeric' })
      : period === 'week'
        ? (() => {
            const s = new Date(date)
            s.setDate(s.getDate() - ((s.getDay() + 6) % 7))
            const e = new Date(s)
            e.setDate(e.getDate() + 6)
            return `${fmt.date(s, { day: 'numeric', month: 'short' })} – ${fmt.date(e, { day: 'numeric', month: 'short' })}`
          })()
        : fmt.date(date, { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Btn size="md" aria-label={t.common.previous} onClick={() => step(-1)}>
        ‹
      </Btn>
      <Btn size="md" onClick={() => onChange(new Date())}>
        {t.common.today}
      </Btn>
      <Btn size="md" aria-label={t.common.next} onClick={() => step(1)}>
        ›
      </Btn>
      <span className="ml-1 font-medium">{label}</span>
    </div>
  )
}

/** Confirmation-email status of an appointment, with send / resend. Shows only what the server reported. */
function MailPanel({ appt, hasEmail }: { appt: Appointment; hasEmail: boolean }) {
  const { t, locale } = useAdminT()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const m = appt.mail
  const status = busy ? 'sending' : m?.status
  const line = !hasEmail
    ? t.mail.none
    : status === 'sending'
      ? t.mail.sending
      : status === 'sent'
        ? t.mail.sent(m!.to, m!.sent)
        : status === 'failed'
          ? t.mail.failed
          : status === 'not_configured'
            ? t.mail.notConfigured
            : t.mail.notYet
  const send = async () => {
    setBusy(true)
    setNote(null)
    const r = await sendConfirmation(appt.id, undefined, { resend: (m?.sent ?? 0) > 0, lang: locale })
    setBusy(false)
    if (r.kind === 'sent') toast(t.mail.done)
    else if (r.kind === 'cooldown') setNote(t.mail.cooldown(r.retryAfter))
    else if (r.kind === 'rate_limited') setNote(t.mail.rateLimited)
    else if (r.kind !== 'already_sent') toast(t.mail.notDone, 'error')
  }
  const ok = status === 'sent'
  return (
    <div className="rounded-2xl border border-paper/[0.07] bg-white/60 p-4" data-testid="mail-panel" data-state={status ?? 'none'}>
      <div className="label mb-2 flex items-center gap-1.5 text-paper/45">
        <Mail className="size-3.5" strokeWidth={1.5} /> {t.mail.title}
      </div>
      <p className={`text-sm [overflow-wrap:anywhere] ${ok ? 'text-[#2f7d57]' : status === 'failed' ? 'text-[#b4473a]' : 'text-paper/70'}`}>{line}</p>
      {note && <p className="mt-1 text-xs text-paper/55">{note}</p>}
      {hasEmail && status !== 'sending' && (
        <button type="button" onClick={send} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full border border-paper/15 bg-white px-4 text-sm font-medium hover:border-paper/40" data-testid="mail-send">
          <RotateCw className="size-3.5" strokeWidth={1.6} /> {(m?.sent ?? 0) > 0 ? t.mail.resend : t.mail.send}
        </button>
      )}
    </div>
  )
}
