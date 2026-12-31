import { useEffect, useState } from 'react'
import { AlertTriangle, Banknote, CheckCircle2, Lock, Printer } from 'lucide-react'
import { closingFor, useStore } from '../data/store'
import type { Appointment, DailyClosing as Closing } from '../data/types'
import { apptState, cashDifference, dayFigures, hhmm, isCollected, startOfDay } from '../data/select'
import { clientName, toKey } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { Btn, Card, Empty, Field, Kpi, PageHeader, Sheet, inputCls, useAct, useNow } from '../ui'
import { AppointmentSheet, ApptRow, DayPicker, useServiceList } from '../appointments'

const KIND_CLS = {
  balanced: 'border-[#2f8f62]/30 bg-[#2f8f62]/[0.08] text-[#1f6e48]',
  extra: 'border-[#3f74b8]/30 bg-[#3f74b8]/[0.08] text-[#2b5a96]',
  short: 'border-[#b84a66]/30 bg-[#b84a66]/[0.07] text-[#9a3550]',
}

/**
 * Yusuf's end of day: what each barber earned (recorded cash only), the
 * physical cash count against the expected cash, the difference and the
 * confirmation. Confirmed closings are kept as history and never edited; a
 * change is a new correction record. Payment records are never touched here,
 * and nothing is split between the barbers.
 */
export function DailyClosing() {
  const { t, money, fmt } = useAdminT()
  const { data, session, confirmClosing } = useStore()
  const act = useAct()
  const services = useServiceList()
  const now = useNow()
  const [date, setDate] = useState(() => new Date())
  const [open, setOpen] = useState<Appointment | null>(null)
  const [actual, setActual] = useState('')
  const [notes, setNotes] = useState('')
  const [review, setReview] = useState(false)
  const [correcting, setCorrecting] = useState(false)

  const key = toKey(date)
  useEffect(() => {
    setActual('')
    setNotes('')
    setCorrecting(false)
    setReview(false)
  }, [key])

  const f = dayFigures(data, date, now)
  const closing = closingFor(data, key)
  const future = startOfDay(date).getTime() > startOfDay(now).getTime()
  const paid = f.day.filter(isCollected).sort((a, b) => a.start.localeCompare(b.start))
  const unpaid = f.day.filter((a) => apptState(a, now) === 'unpaid')
  const counted = actual === '' ? null : Number(actual)
  const diff = counted === null ? null : cashDifference(f.expected, counted)
  const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`
  const diffText = (d: { difference: number; kind: 'balanced' | 'extra' | 'short' }) => (d.kind === 'balanced' ? t.closing.balanced : d.kind === 'extra' ? t.closing.extra(signed(d.difference)) : t.closing.short(signed(d.difference)))
  const showForm = !future && (!closing || correcting)
  const history = [...(data.closings ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.revision - a.revision)
  const superseded = new Set(history.map((c) => c.supersedes).filter(Boolean))
  const when = (iso: string) => `${fmt.date(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' })} ${hhmm(iso)}`
  const barberName = (id: string) => data.barbers.find((b) => b.id === id)?.name ?? id

  const submit = async () => {
    if (counted === null) return
    const okk = await act(confirmClosing({ date: key, actual: counted, notes, correction: !!closing }), t.closing.saved)
    if (okk) {
      setReview(false)
      setCorrecting(false)
      setActual('')
      setNotes('')
    } else setReview(false)
  }

  return (
    <div>
      <PageHeader
        title={<b>{t.closing.title}</b>}
        intro={t.closing.intro}
        actions={
          <Btn onClick={() => window.print()}>
            <Printer className="size-4" strokeWidth={1.5} /> {t.closing.print}
          </Btn>
        }
      />
      <div className="mb-5">
        <DayPicker date={date} onChange={setDate} />
      </div>

      {/* the three revenue figures: each barber and the business */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="closing-figures">
        <div className="col-span-2">
          <Kpi label={t.closing.total} value={<span data-testid="closing-total">{money(f.total)}</span>} hint={t.appts.count(f.paid)} accent />
        </div>
        {data.barbers.map((b) => (
          <Kpi key={b.id} label={t.overview.barberRevenue(b.name)} value={<span data-testid={`closing-rev-${b.id}`}>{money(f.revenue[b.id] ?? 0)}</span>} hint={t.appts.count(paid.filter((a) => a.barberId === b.id).length)} />
        ))}
        <Kpi label={t.closing.completed} value={<span data-testid="closing-paid">{fmt.number(f.paid)}</span>} />
        <Kpi label={t.closing.unpaid} value={<span data-testid="closing-unpaid">{fmt.number(f.unpaid)}</span>} hint={t.closing.unpaidHint} />
        <Kpi label={t.closing.cancelled} value={<span data-testid="closing-cancelled">{fmt.number(f.cancelled)}</span>} hint={f.noShow ? `${t.closing.noShow}: ${fmt.number(f.noShow)}` : undefined} />
        <Kpi label={t.closing.open} value={fmt.number(f.scheduled)} hint={t.closing.openHint} />
      </div>

      {/* the confirmed closing of this day */}
      {closing && (
        <Card className="mt-4" title={t.closing.closedTitle} aside={<Lock className="size-4 text-paper/45" />}>
          <div data-testid="closing-closed" className="space-y-3">
            <p className="text-sm text-paper/60">
              {t.closing.closedBy(closing.confirmedBy.name, when(closing.confirmedAt))}
              {closing.revision > 1 && <span className="ml-2 rounded-full bg-[#d2b07a]/20 px-2 py-0.5 text-xs text-[#7a5c2b]">{t.closing.revision(closing.revision)}</span>}
            </p>
            <ClosingFigures c={closing} money={money} signed={signed} diffText={diffText} barberName={barberName} />
            {closing.expected !== f.expected && (
              <p data-testid="closing-changed" className="flex items-start gap-2 rounded-xl border border-[#c9932c]/40 bg-[#f3c969]/15 p-3 text-sm text-[#6b4708]">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {t.closing.changedSince(money(f.expected), money(closing.expected))}
              </p>
            )}
            {!correcting && (
              <Btn onClick={() => setCorrecting(true)} data-testid="closing-correction">
                {t.closing.correction}
              </Btn>
            )}
          </div>
        </Card>
      )}

      {/* count the physical cash */}
      {showForm && (
        <Card className="mt-4" title={correcting ? t.closing.correction : t.closing.count} aside={<Banknote className="size-5 text-[#a5803f]" strokeWidth={1.5} />}>
          <div className="space-y-4" data-testid="closing-form">
            <p className="text-sm text-paper/60">{correcting ? t.closing.correctionIntro : t.closing.countIntro}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-paper/[0.07] bg-white/60 p-4">
                <div className="label text-paper/45">{t.closing.expected}</div>
                <div className="mt-2 text-2xl font-semibold tabular-nums" data-testid="closing-expected">
                  {money(f.expected)}
                </div>
                <div className="mt-1 text-xs text-paper/45">{t.closing.expectedHint}</div>
              </div>
              <Field label={t.closing.actual}>
                <input
                  data-testid="closing-actual"
                  inputMode="numeric"
                  value={actual}
                  onChange={(e) => setActual(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                  className={`${inputCls} h-14 text-2xl font-semibold tabular-nums`}
                  placeholder="0"
                />
              </Field>
              <div className={`rounded-2xl border p-4 ${diff ? KIND_CLS[diff.kind] : 'border-paper/[0.07] bg-white/60 text-paper/45'}`} data-testid="closing-diff" data-kind={diff?.kind ?? ''}>
                <div className="label opacity-70">{t.closing.difference}</div>
                <div className="mt-2 text-2xl font-semibold tabular-nums">{diff ? signed(diff.difference) : '–'}</div>
                <div className="mt-1 text-sm font-medium">{diff ? diffText(diff) : t.closing.enterActual}</div>
              </div>
            </div>
            {f.unpaid > 0 && <p className="text-xs text-[#83570a]">{t.closing.unpaidWarn(f.unpaid)}</p>}
            <Field label={correcting ? t.closing.notesRequired : t.closing.notes}>
              <textarea data-testid="closing-notes" value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 1000))} rows={3} placeholder={t.closing.notesHint} className={`${inputCls} h-auto py-3`} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn tone="primary" size="lg" disabled={counted === null || (correcting && !notes.trim())} onClick={() => setReview(true)} data-testid="closing-confirm">
                <CheckCircle2 className="size-5" strokeWidth={1.5} /> {t.closing.confirm}
              </Btn>
              {correcting && <Btn onClick={() => setCorrecting(false)}>{t.common.back}</Btn>}
            </div>
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={`${t.closing.unpaid} · ${unpaid.length}`}>
          {unpaid.length === 0 ? (
            <Empty>{t.closing.unpaidNone}</Empty>
          ) : (
            <ul className="-mx-3 -my-1">
              {unpaid.map((a) => (
                <ApptRow key={a.id} a={a} onOpen={setOpen} showBarber />
              ))}
            </ul>
          )}
        </Card>
        <Card title={t.closing.payments}>
          {paid.length === 0 ? (
            <Empty>{t.closing.paymentsNone}</Empty>
          ) : (
            <div className="cc-scroll -mx-1 overflow-x-auto">
              <table className="w-full min-w-[460px] text-sm">
                <thead>
                  <tr className="label text-left text-paper/45">
                    <th className="px-1 pb-2 font-normal">{t.appt.time}</th>
                    <th className="px-1 pb-2 font-normal">{t.finances.cols.customer}</th>
                    <th className="px-1 pb-2 font-normal">{t.finances.cols.barber}</th>
                    <th className="px-1 pb-2 text-right font-normal">{t.finances.cols.amount}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper/[0.06]">
                  {paid.map((a) => (
                    <tr key={a.id} className="cursor-pointer hover:bg-white/60" onClick={() => setOpen(a)}>
                      <td className="px-1 py-2 font-mono tabular-nums">{hhmm(a.start)}</td>
                      <td className="px-1 py-2">
                        <div className="font-medium">{clientName(data.clients.find((c) => c.id === a.clientId))}</div>
                        <div className="text-xs text-paper/50">{services(a)}</div>
                      </td>
                      <td className="px-1 py-2">{barberName(a.barberId)}</td>
                      <td className="px-1 py-2 text-right font-semibold tabular-nums">{money(a.payment!.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-paper/15 font-semibold">
                    <td className="px-1 pt-3" colSpan={3}>
                      {t.common.total}
                    </td>
                    <td className="px-1 pt-3 text-right tabular-nums">{money(f.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* every confirmed closing, newest first; nothing is overwritten */}
      <Card className="mt-4" title={`${t.closing.history} · ${history.length}`}>
        {history.length === 0 ? (
          <Empty>{t.closing.historyNone}</Empty>
        ) : (
          <div className="cc-scroll -mx-1 overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm" data-testid="closing-history">
              <thead>
                <tr className="label text-left text-paper/45">
                  <th className="px-1 pb-2 font-normal">{t.closing.cols.date}</th>
                  <th className="px-1 pb-2 text-right font-normal">{t.closing.cols.expected}</th>
                  <th className="px-1 pb-2 text-right font-normal">{t.closing.cols.actual}</th>
                  <th className="px-1 pb-2 text-right font-normal">{t.closing.cols.difference}</th>
                  <th className="px-1 pb-2 font-normal">{t.closing.cols.by}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper/[0.06]">
                {history.map((c) => {
                  const k = cashDifference(c.expected, c.actual).kind
                  return (
                    <tr key={c.id} data-testid="closing-row" className={`cursor-pointer align-top hover:bg-white/60 ${superseded.has(c.id) ? 'text-paper/45' : ''}`} onClick={() => setDate(new Date(`${c.date}T12:00:00`))}>
                      <td className="px-1 py-2">
                        <div className="font-medium tabular-nums">{fmt.date(new Date(`${c.date}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
                        {c.revision > 1 && <div className="text-xs text-[#7a5c2b]">{t.closing.revision(c.revision)}</div>}
                        {superseded.has(c.id) && <div className="text-xs">{t.closing.superseded}</div>}
                        <div className="mt-0.5 max-w-[16rem] truncate text-xs text-paper/50">{c.notes || t.closing.noNotes}</div>
                      </td>
                      <td className="px-1 py-2 text-right tabular-nums">{money(c.expected)}</td>
                      <td className="px-1 py-2 text-right tabular-nums">{money(c.actual)}</td>
                      <td className={`px-1 py-2 text-right font-semibold tabular-nums ${k === 'short' ? 'text-[#9a3550]' : k === 'extra' ? 'text-[#2b5a96]' : 'text-[#1f6e48]'}`}>{signed(c.difference)}</td>
                      <td className="px-1 py-2 text-paper/65">
                        {c.confirmedBy.name}
                        <div className="text-xs text-paper/45">{when(c.confirmedAt)}</div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* review before saving */}
      <Sheet open={review} onClose={() => setReview(false)} title={t.closing.review}>
        {counted !== null && diff && (
          <div className="space-y-5" data-testid="closing-review">
            <p className="text-sm text-paper/60">{t.closing.reviewIntro}</p>
            <dl className="divide-y divide-paper/[0.07] text-sm">
              <Row label={t.closing.businessDate} value={fmt.date(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
              {data.barbers.map((b) => (
                <Row key={b.id} label={t.overview.barberRevenue(b.name)} value={money(f.revenue[b.id] ?? 0)} />
              ))}
              <Row label={t.closing.total} value={money(f.total)} strong />
              <Row label={t.closing.expected} value={money(f.expected)} />
              <Row label={t.closing.actual} value={money(counted)} strong />
              <Row label={t.closing.difference} value={`${signed(diff.difference)} · ${diffText(diff)}`} strong />
              <Row label={t.closing.completed} value={fmt.number(f.paid)} />
              <Row label={t.closing.unpaid} value={fmt.number(f.unpaid)} />
              <Row label={t.closing.cancelled} value={fmt.number(f.cancelled)} />
              {f.noShow > 0 && <Row label={t.closing.noShow} value={fmt.number(f.noShow)} />}
              <Row label={t.closing.notes} value={notes.trim() || t.closing.noNotes} />
              <Row label={t.closing.cols.by} value={session.name} />
            </dl>
            <div className="flex flex-wrap gap-2">
              <Btn tone="primary" size="lg" onClick={submit} data-testid="closing-final">
                <CheckCircle2 className="size-5" strokeWidth={1.5} /> {t.closing.confirmFinal}
              </Btn>
              <Btn onClick={() => setReview(false)}>{t.common.back}</Btn>
            </div>
          </div>
        )}
      </Sheet>

      <AppointmentSheet appt={open} onClose={() => setOpen(null)} />
    </div>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-paper/55">{label}</dt>
      <dd className={`text-right tabular-nums [overflow-wrap:anywhere] ${strong ? 'font-semibold' : ''}`}>{value}</dd>
    </div>
  )
}

/** The saved figures of a confirmed closing (as they were at confirmation). */
function ClosingFigures({ c, money, signed, diffText, barberName }: { c: Closing; money: (n: number) => string; signed: (n: number) => string; diffText: (d: { difference: number; kind: 'balanced' | 'extra' | 'short' }) => string; barberName: (id: string) => string }) {
  const { t, fmt } = useAdminT()
  const d = cashDifference(c.expected, c.actual)
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-paper/[0.07] bg-white/60 p-4">
        <div className="label text-paper/45">{t.closing.expected}</div>
        <div className="mt-2 text-xl font-semibold tabular-nums">{money(c.expected)}</div>
        <div className="mt-2 space-y-0.5 text-xs text-paper/55">
          {Object.entries(c.revenue).map(([id, v]) => (
            <div key={id} className="flex justify-between gap-2">
              <span>{barberName(id)}</span>
              <span className="tabular-nums">{money(v)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-2xl border border-paper/[0.07] bg-white/60 p-4">
        <div className="label text-paper/45">{t.closing.actual}</div>
        <div className="mt-2 text-xl font-semibold tabular-nums">{money(c.actual)}</div>
        <div className="mt-2 text-xs text-paper/55">
          {t.closing.completed}: {fmt.number(c.paidCount)} · {t.closing.unpaid}: {fmt.number(c.unpaidCount)} · {t.closing.cancelled}: {fmt.number(c.cancelledCount)}
        </div>
      </div>
      <div className={`rounded-2xl border p-4 ${KIND_CLS[d.kind]}`} data-testid="closing-saved-diff" data-kind={d.kind}>
        <div className="label opacity-70">{t.closing.difference}</div>
        <div className="mt-2 text-xl font-semibold tabular-nums">{signed(c.difference)}</div>
        <div className="mt-1 text-sm font-medium">{diffText(d)}</div>
      </div>
      {c.notes && <p className="text-sm text-paper/70 sm:col-span-3">“{c.notes}”</p>}
    </div>
  )
}
