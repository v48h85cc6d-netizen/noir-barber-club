import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { AlertCircle, ArrowRight, CalendarCheck, ChevronRight, Loader2 } from 'lucide-react'
import { useBooking } from '../context/booking'
import { useDb } from '../demo/db'
import { cancelByCustomer, findBooking, forgetBooking, myBookings, type CustomerView, type Proof } from '../demo/bookings'
import { endTime } from '../lib/schedule'
import { useI18n } from '../i18n'
import { DemoNote, Drawer, DrawerHeader, ease } from './BookingWidget'
import { SummaryRow } from './Summary'
import { MailNotice } from './MailNotice'

/** "My booking": customers find, view and cancel a booking with its reference — no account. */
export function ManageDrawer() {
  const { manage, closeManage } = useBooking()
  const { t } = useI18n()
  return (
    <Drawer open={!!manage} onClose={closeManage} label={t.manage.dialog}>
      {manage && <ManageFlow key={manage.nonce} initialRef={manage.ref} initialCode={manage.code} />}
    </Drawer>
  )
}

const box = 'mt-2 w-full rounded-lg border border-line bg-ash/50 px-3.5 py-3 text-[0.95rem] outline-none transition-colors placeholder:text-paper/30 focus:border-paper/60'

function ManageFlow({ initialRef, initialCode }: { initialRef?: string; initialCode?: string }) {
  const { closeManage, open } = useBooking()
  const { t, fmt } = useI18n()
  const db = useDb()
  const [ref, setRef] = useState(initialRef ?? '')
  const [phone, setPhone] = useState('')
  const [proof, setProof] = useState<{ ref: string; proof: Proof } | null>(initialRef && initialCode ? { ref: initialRef, proof: { code: initialCode } } : null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [justCancelled, setJustCancelled] = useState(false)
  const [mine, setMine] = useState(() => myBookings())

  // re-read on every data change, so a status set at the shop shows up live
  const [booking, setBooking] = useState<CustomerView | null>(null)
  useEffect(() => {
    setBooking(proof ? findBooking(proof.ref, proof.proof) : null)
  }, [proof, db])

  const find = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ref.trim() || !phone.trim()) return setError(t.manage.errRequired)
    const v = findBooking(ref, { phone })
    if (!v) return setError(t.manage.errNotFound)
    setError(null)
    setProof({ ref, proof: { phone } })
  }

  const cancel = async () => {
    if (!proof || busy) return
    setBusy(true)
    const r = await cancelByCustomer(proof.ref, proof.proof)
    setBusy(false)
    setConfirming(false)
    if (r.ok) {
      setJustCancelled(true)
      setError(null)
    } else setError(r.error === 'too_late' ? t.manage.errTooLate : r.error === 'already_cancelled' ? t.manage.errAlready : t.manage.errNotFound)
  }

  const r = t.panel.rows
  const start = booking ? new Date(booking.start) : null

  return (
    <>
      <DrawerHeader eyebrow={t.manage.eyebrow} title={booking ? booking.ref : t.manage.title} onClose={closeManage} closeLabel={t.common.close} />
      <div className="relative flex-1 overflow-y-auto overscroll-contain px-5 py-6 md:px-8">
        {error && (
          <p role="alert" className="mb-5 flex gap-2.5 rounded-xl border border-[#d96c5f]/40 bg-[#d96c5f]/10 p-3 text-sm text-[#f0b2a9]">
            <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} /> {error}
          </p>
        )}

        {booking && start ? (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}>
            <div className="label inline-flex items-center gap-2 rounded-full border border-paper/25 px-3 py-2 text-paper/70" role="status">
              <span className={`size-1.5 rounded-full ${booking.status === 'cancelled' ? 'bg-[#d96c5f]' : booking.status === 'completed' ? 'bg-paper/60' : 'bg-[#7fcfa6]'}`} />
              {t.manage.statuses[booking.status]}
              {booking.status === 'cancelled' && booking.cancelledBy && booking.cancelledBy !== 'customer' ? ` · ${t.manage.byShop}` : ''}
            </div>
            {justCancelled && <p className="mt-5 text-lg leading-snug">{t.manage.cancelledLead}</p>}
            <div className="mt-5 text-[0.95rem]">
              <SummaryRow label={r.name} value={`${booking.firstName} ${booking.lastName}`} step={0} />
              <SummaryRow label={r.services} value={booking.items.map((i) => t.services.items[i.serviceId].name).join(', ')} step={1} />
              <SummaryRow label={r.barber} value={booking.barberName} step={2} />
              <SummaryRow label={r.when} value={`${fmt.date(start, { weekday: 'long', day: 'numeric', month: 'long' })}, ${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')} – ${endTime(`${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`, booking.duration)}`} step={3} />
              <SummaryRow label={r.duration} value={`${booking.duration} ${t.common.min}`} step={1} />
              <SummaryRow label={r.pay} value={t.panel.inShop(fmt.price(booking.price))} step={4} />
            </div>
            {booking.status !== 'cancelled' && booking.status !== 'completed' && booking.status !== 'no_show' && (
              <MailNotice apptId={booking.id} code={proof && 'code' in proof.proof ? proof.proof.code : mine.find((x) => x.ref === booking.ref)?.code} className="mt-5" />
            )}

            {booking.canCancel && !confirming && (
              <button type="button" onClick={() => setConfirming(true)} className="mt-7 flex h-11 items-center gap-2 rounded-full border border-[#d96c5f]/60 px-5 text-sm text-[#f0b2a9] hover:bg-[#d96c5f]/10">
                {t.manage.cancel}
              </button>
            )}
            {confirming && (
              <div className="mt-7 rounded-xl border border-[#d96c5f]/40 bg-[#d96c5f]/10 p-4">
                <p className="text-sm text-paper/80">{t.manage.confirmCancel}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={cancel} disabled={busy} className="flex h-10 items-center gap-2 rounded-full bg-[#d96c5f] px-4 text-sm font-medium text-ink disabled:opacity-50">
                    {busy && <Loader2 className="size-4 animate-spin" />} {t.manage.yesCancel}
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} className="flex h-10 items-center rounded-full border border-paper/30 px-4 text-sm hover:border-paper">
                    {t.manage.keep}
                  </button>
                </div>
              </div>
            )}
            {!booking.canCancel && booking.status !== 'cancelled' && booking.status !== 'completed' && booking.status !== 'no_show' && <p className="mt-6 text-sm text-paper/55">{t.manage.callToChange}</p>}

            <div className="mt-7 flex flex-wrap gap-2">
              {booking.status === 'cancelled' && (
                <button type="button" onClick={open} className="flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-sm font-medium text-ink hover:bg-white">
                  <CalendarCheck className="size-4" strokeWidth={1.5} /> {t.manage.bookAgain}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setProof(null)
                  setJustCancelled(false)
                  setMine(myBookings())
                }}
                className="flex h-11 items-center rounded-full border border-paper/30 px-5 text-sm hover:border-paper"
              >
                {t.manage.another}
              </button>
            </div>
            <DemoNote className="mt-6" />
          </motion.div>
        ) : (
          <div>
            <p className="-mt-2 text-sm leading-relaxed text-paper/55">{t.manage.intro}</p>
            {mine.length > 0 && (
              <div className="mt-6">
                <div className="label mb-2.5 text-paper/40">{t.manage.onDevice}</div>
                <ul className="space-y-1.5">
                  {mine.map((m) => {
                    const v = findBooking(m.ref, { code: m.code })
                    if (!v) return null
                    const s = new Date(v.start)
                    return (
                      <li key={m.ref}>
                        <button type="button" onClick={() => setProof({ ref: m.ref, proof: { code: m.code } })} className="flex w-full items-center gap-4 rounded-xl border border-line bg-ash/40 p-3.5 text-left transition-colors hover:border-paper/35 hover:bg-ash">
                          <span className="min-w-0 flex-1">
                            <span className="block font-mono text-sm font-semibold">{v.ref}</span>
                            <span className="label mt-1 block truncate text-paper/40">
                              {fmt.date(s, { weekday: 'short', day: 'numeric', month: 'short' })} · {String(s.getHours()).padStart(2, '0')}:{String(s.getMinutes()).padStart(2, '0')} · {v.barberName} · {t.manage.statuses[v.status]}
                            </span>
                          </span>
                          <ChevronRight className="size-4 text-paper/40" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    for (const m of mine) forgetBooking(m.ref)
                    setMine([])
                  }}
                  className="mt-2 text-xs text-paper/45 underline underline-offset-4 hover:text-paper"
                >
                  {t.manage.forget}
                </button>
              </div>
            )}
            <form onSubmit={find} className="mt-7 grid gap-5" noValidate>
              <div className="label text-paper/40">{t.manage.findTitle}</div>
              <label className="block">
                <span className="label text-paper/45">{t.manage.refLabel}</span>
                <input value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="YB-XXXXXXXX" autoComplete="off" maxLength={14} className={`${box} font-mono tracking-wider`} />
              </label>
              <label className="block">
                <span className="label text-paper/45">{t.manage.phoneLabel}</span>
                <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.steps.placeholders.phone} autoComplete="tel" maxLength={22} className={box} />
              </label>
              <button type="submit" className="group/btn flex h-11 items-center gap-2 self-start rounded-full bg-paper pl-5 pr-1.5 text-sm font-medium text-ink">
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
