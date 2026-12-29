import { useState } from 'react'
import { serviceCategories } from '../../data/content'
import { useStore } from '../data/store'
import type { ServiceRecord } from '../data/types'
import { isBookable } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { Btn, Card, PageHeader, Switch, Tag, inputCls, useAct, useToast } from '../ui'

/** Prices, durations and on/off. No duration = not bookable online. */
export function Services() {
  const { t, pub } = useAdminT()
  const { data } = useStore()
  return (
    <div>
      <PageHeader title={<b>{t.services.title}</b>} intro={t.services.intro} />
      <div className="space-y-4">
        {serviceCategories.map((cat) => {
          const list = data.services.filter((s) => s.category === cat)
          if (!list.length) return null
          return (
            <Card key={cat} title={pub.steps.categories[cat]}>
              <ul className="space-y-3">
                {list.map((s) => (
                  <ServiceRow key={`${s.id}-${s.price}-${s.duration}`} s={s} />
                ))}
              </ul>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

function ServiceRow({ s }: { s: ServiceRecord }) {
  const { t, serviceName } = useAdminT()
  const { updateService } = useStore()
  const act = useAct()
  const toast = useToast()
  const [price, setPrice] = useState(String(s.price))
  const [duration, setDuration] = useState(s.duration ? String(s.duration) : '')
  const dirty = price !== String(s.price) || duration !== (s.duration ? String(s.duration) : '')
  const save = () => {
    const p = Number(price)
    const d = duration.trim() === '' ? null : Number(duration)
    if (!Number.isInteger(p) || p < 1 || p > 99999 || (d !== null && (!Number.isInteger(d) || d < 5 || d > 480))) return toast(t.services.invalid, 'error')
    act(updateService(s.id, { price: p, duration: d }), t.services.saved)
  }
  return (
    <li className="flex flex-wrap items-end gap-3 rounded-2xl border border-paper/[0.06] bg-white/50 p-3.5">
      <div className="min-w-[160px] flex-1">
        <div className="font-semibold [font-stretch:115%]">{serviceName(s.id)}</div>
        <div className="mt-1.5">
          {!s.active ? <Tag>{t.services.hidden}</Tag> : isBookable(s) ? <Tag tone="good">{t.services.bookable}</Tag> : <Tag tone="warn">{t.services.notBookable}</Tag>}
        </div>
      </div>
      <label className="block w-32">
        <span className="label text-paper/50">{t.services.price}</span>
        <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 5))} className={`${inputCls} tabular-nums`} />
      </label>
      <label className="block w-32">
        <span className="label text-paper/50">{t.services.duration}</span>
        <input inputMode="numeric" value={duration} placeholder={t.services.durationPh} onChange={(e) => setDuration(e.target.value.replace(/\D/g, '').slice(0, 3))} className={`${inputCls} tabular-nums`} />
      </label>
      <Btn tone={dirty ? 'primary' : 'ghost'} disabled={!dirty} onClick={save}>
        {t.common.save}
      </Btn>
      <span className="flex h-10 items-center gap-2 text-sm">
        <Switch checked={s.active} label={t.services.active} onChange={(v) => act(updateService(s.id, { active: v }))} />
        {s.active ? t.services.active : t.services.inactive}
      </span>
    </li>
  )
}
