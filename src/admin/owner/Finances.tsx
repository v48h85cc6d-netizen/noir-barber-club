import { useState } from 'react'
import { useStore } from '../data/store'
import type { Appointment, DemoData } from '../data/types'
import { addDays, inRange, isCollected, isUnpaid, periodRange, revenueOf, type Period } from '../data/select'
import { clientName } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { AreaChart, BarList } from '../charts'
import { Card, Empty, Kpi, PageHeader, Segmented, useNow } from '../ui'
import { AppointmentSheet, DayPicker, useServiceList } from '../appointments'

/** Revenue of one period: total, per barber, per service, per day and every payment record. */
export function FinanceReport({ data, period, date, showBarbers }: { data: DemoData; period: Period; date: Date; showBarbers: boolean }) {
  const { t, money, fmt, serviceName } = useAdminT()
  const services = useServiceList()
  const [open, setOpen] = useState<Appointment | null>(null)
  const [from, to] = periodRange(period, date)
  const list = inRange(data.appointments, from, to)
  const paid = list.filter(isCollected).sort((a, b) => b.start.localeCompare(a.start))
  const total = revenueOf(list)
  const unpaid = list.filter(isUnpaid)

  // per day (week/month) or per hour (day)
  const trend =
    period === 'day'
      ? Array.from({ length: 12 }, (_, i) => {
          const h = 9 + i
          return { label: `${h}:00`, short: String(h), value: paid.filter((a) => new Date(a.start).getHours() === h).reduce((s, a) => s + a.payment!.amount, 0) }
        })
      : (() => {
          const out = []
          for (let d = new Date(from); d < to; d = addDays(d, 1)) {
            const next = addDays(d, 1)
            out.push({ label: fmt.date(d, { weekday: 'short', day: 'numeric', month: 'short' }), short: String(d.getDate()), value: revenueOf(inRange(list, d, next)) })
          }
          return out
        })()

  // a service's share: the price recorded for it inside each paid appointment
  const byService = data.services
    .map((s) => ({ key: s.id, label: serviceName(s.id), value: paid.reduce((sum, a) => sum + (a.items.find((i) => i.serviceId === s.id)?.price ?? 0), 0), count: paid.filter((a) => a.items.some((i) => i.serviceId === s.id)).length }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((x) => ({ ...x, sub: t.appts.count(x.count) }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={showBarbers ? t.finances.total : t.bApp.myRevenue} value={money(total)} accent hint={unpaid.length ? t.finances.unpaid(unpaid.length, money(unpaid.reduce((s, a) => s + a.price, 0))) : undefined} />
        {showBarbers &&
          data.barbers.map((b) => {
            const v = revenueOf(list.filter((a) => a.barberId === b.id))
            return <Kpi key={b.id} label={b.name} value={money(v)} hint={total ? t.finances.share(`${fmt.number((v / total) * 100, { maximumFractionDigits: 0 })}%`) : undefined} />
          })}
        <Kpi label={t.finances.completedServices} value={fmt.number(paid.reduce((s, a) => s + a.items.length, 0))} hint={t.appts.count(paid.length)} />
        <Kpi label={t.finances.customers} value={fmt.number(new Set(paid.map((a) => a.clientId)).size)} />
        {!showBarbers && <Kpi label={t.finances.avg} value={money(paid.length ? Math.round(total / paid.length) : 0)} />}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card title={period === 'day' ? t.finances.trendHours : t.finances.trend}>
          <AreaChart data={trend} format={money} caption={period === 'day' ? t.finances.trendHours : t.finances.trend} />
        </Card>
        <Card title={t.finances.byService}>{byService.length ? <BarList items={byService} format={money} caption={t.finances.byService} /> : <Empty>{t.finances.historyNone}</Empty>}</Card>
      </div>

      <Card title={`${t.finances.history} · ${paid.length}`}>
        {paid.length === 0 ? (
          <Empty>{t.finances.historyNone}</Empty>
        ) : (
          <div className="cc-scroll -mx-1 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="label text-left text-paper/45">
                  <th className="px-1 pb-2 font-normal">{t.finances.cols.date}</th>
                  <th className="px-1 pb-2 font-normal">{t.finances.cols.customer}</th>
                  {showBarbers && <th className="px-1 pb-2 font-normal">{t.finances.cols.barber}</th>}
                  <th className="px-1 pb-2 font-normal">{t.finances.cols.services}</th>
                  <th className="px-1 pb-2 font-normal">{t.finances.cols.by}</th>
                  <th className="px-1 pb-2 text-right font-normal">{t.finances.cols.amount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper/[0.06]">
                {paid.slice(0, 300).map((a) => (
                  <tr key={a.id} className="cursor-pointer hover:bg-white/60" onClick={() => setOpen(a)}>
                    <td className="whitespace-nowrap px-1 py-2 tabular-nums">
                      {fmt.date(new Date(a.start), { day: 'numeric', month: 'short' })}
                      <div className="font-mono text-[0.68rem] text-paper/45">{a.ref}</div>
                    </td>
                    <td className="px-1 py-2 font-medium">{clientName(data.clients.find((c) => c.id === a.clientId))}</td>
                    {showBarbers && <td className="px-1 py-2">{data.barbers.find((b) => b.id === a.barberId)?.name}</td>}
                    <td className="px-1 py-2 text-paper/65">{services(a)}</td>
                    <td className="px-1 py-2 text-paper/65">{a.payment!.byName}</td>
                    <td className="px-1 py-2 text-right font-semibold tabular-nums">{money(a.payment!.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <AppointmentSheet appt={open} onClose={() => setOpen(null)} />
    </div>
  )
}

/** Owner: both barbers and the business total. */
export function Finances() {
  const { t } = useAdminT()
  const { data } = useStore()
  const now = useNow()
  const [period, setPeriod] = useState<Period>('week')
  const [date, setDate] = useState(now)
  return (
    <div>
      <PageHeader title={<b>{t.finances.title}</b>} intro={t.finances.intro} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          size="md"
          value={period}
          label={t.finances.title}
          onChange={setPeriod}
          options={[
            { id: 'day', label: t.common.day },
            { id: 'week', label: t.common.week },
            { id: 'month', label: t.common.month },
          ]}
        />
        <DayPicker date={date} onChange={setDate} period={period} />
      </div>
      <FinanceReport data={data} period={period} date={date} showBarbers />
    </div>
  )
}
