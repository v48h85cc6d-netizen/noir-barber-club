import { useState } from 'react'
import { Printer } from 'lucide-react'
import { useStore } from '../data/store'
import type { Appointment } from '../data/types'
import { hhmm, isCollected, isUnpaid, revenueOf, sameDay } from '../data/select'
import { clientName } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { Btn, Card, Empty, Kpi, PageHeader } from '../ui'
import { AppointmentSheet, ApptRow, DayPicker, useServiceList } from '../appointments'

/**
 * Yusuf's end-of-day view: the cash of one day per barber, what is still
 * unpaid and every payment record. Reports only — money is never split.
 */
export function DailyClosing() {
  const { t, money, fmt } = useAdminT()
  const { data } = useStore()
  const services = useServiceList()
  const [date, setDate] = useState(() => new Date())
  const [open, setOpen] = useState<Appointment | null>(null)
  const day = data.appointments.filter((a) => sameDay(new Date(a.start), date))
  const paid = day.filter(isCollected).sort((a, b) => a.start.localeCompare(b.start))
  const unpaid = day.filter(isUnpaid)
  const stillOpen = day.filter((a) => ['booked', 'confirmed', 'arrived', 'in_chair'].includes(a.status))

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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="col-span-2">
          <Kpi label={t.closing.cash} value={money(revenueOf(day))} accent />
        </div>
        {data.barbers.map((b) => (
          <Kpi key={b.id} label={b.name} value={money(revenueOf(day.filter((a) => a.barberId === b.id)))} hint={t.appts.count(paid.filter((a) => a.barberId === b.id).length)} />
        ))}
        <Kpi label={t.closing.completed} value={fmt.number(day.filter((a) => a.status === 'completed').length)} />
        <Kpi label={t.closing.unpaid} value={fmt.number(unpaid.length)} hint={t.closing.unpaidHint} />
        <Kpi label={t.closing.open} value={fmt.number(stillOpen.length)} hint={t.closing.openHint} />
      </div>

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
                      <td className="px-1 py-2">{data.barbers.find((b) => b.id === a.barberId)?.name}</td>
                      <td className="px-1 py-2 text-right font-semibold tabular-nums">{money(a.payment!.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-paper/15 font-semibold">
                    <td className="px-1 pt-3" colSpan={3}>
                      {t.common.total}
                    </td>
                    <td className="px-1 pt-3 text-right tabular-nums">{money(revenueOf(day))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      </div>

      <AppointmentSheet appt={open} onClose={() => setOpen(null)} />
    </div>
  )
}
