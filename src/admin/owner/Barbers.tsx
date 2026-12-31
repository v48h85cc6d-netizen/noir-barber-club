import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useStore } from '../data/store'
import type { BarberRecord } from '../data/types'
import { toKey } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { BarberAvatar, Btn, Card, Field, PageHeader, Segmented, Select, Switch, inputCls, useAct } from '../ui'

/** Monday first, as in the shop's week. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0]
const HOURS = Array.from({ length: 29 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** Yusuf manages both barbers' hours, breaks and blocked times (and their profile text). */
export function Barbers() {
  const { t } = useAdminT()
  const { data } = useStore()
  const [id, setId] = useState(data.barbers[0]?.id ?? 'yusuf')
  const b = data.barbers.find((x) => x.id === id) ?? data.barbers[0]
  return (
    <div>
      <PageHeader title={<b>{t.barbers.title}</b>} intro={t.barbers.intro} />
      <div className="mb-5">
        <Segmented size="md" value={id} label={t.barbers.title} onChange={setId} options={data.barbers.map((x) => ({ id: x.id, label: x.name }))} />
      </div>
      {b && <BarberPanel key={b.id} b={b} />}
    </div>
  )
}

function BarberPanel({ b }: { b: BarberRecord }) {
  const { t, fmt } = useAdminT()
  const { data, setBarberHours, addBreak, removeBreak, addBlock, removeBlock, updateBarber } = useStore()
  const act = useAct()
  const [brDay, setBrDay] = useState(1)
  const [brStart, setBrStart] = useState('13:00')
  const [brEnd, setBrEnd] = useState('13:30')
  const today = toKey(new Date())
  const [blk, setBlk] = useState({ from: today, to: today, whole: true, start: '12:00', end: '14:00', reason: '' })
  const [prof, setProf] = useState({ name: b.name, phone: b.phone, specialty: b.specialty, years: String(b.years), bio: b.bio })
  useEffect(() => setProf({ name: b.name, phone: b.phone, specialty: b.specialty, years: String(b.years), bio: b.bio }), [b])

  const weekday = (d: number) => fmt.weekday(new Date(2024, 0, 7 + d), 'long')
  const conflicts = (from: string, to: string, start?: string, end?: string) =>
    data.appointments.filter((a) => {
      if (a.barberId !== b.id || a.status === 'cancelled') return false
      const k = toKey(new Date(a.start))
      if (k < from || k > to) return false
      if (!start || !end) return true
      const s = new Date(a.start)
      const m = s.getHours() * 60 + s.getMinutes()
      const [sh, sm] = start.split(':').map(Number)
      const [eh, em] = end.split(':').map(Number)
      return m < eh * 60 + em && m + a.duration > sh * 60 + sm
    }).length

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title={t.barbers.hours} aside={<BarberAvatar image={b.image} name={b.name} size={34} />}>
        <p className="mb-4 text-xs text-paper/50">{t.barbers.hoursNote}</p>
        <ul className="space-y-2">
          {WEEK.map((d) => {
            const h = b.hours[d]
            return (
              <li key={d} className="flex flex-wrap items-center gap-3 rounded-xl border border-paper/[0.06] bg-white/50 px-3 py-2.5">
                <Switch checked={!!h} label={`${t.barbers.works}: ${weekday(d)}`} onChange={(on) => act(setBarberHours(b.id, d, on ? { start: '09:00', end: '20:00' } : null))} />
                <span className="w-28 font-medium capitalize">{weekday(d)}</span>
                {h ? (
                  <span className="flex items-center gap-2">
                    <Select value={h.start} label={`${weekday(d)} ${t.common.from}`} onChange={(v) => act(setBarberHours(b.id, d, { ...h, start: v }))}>
                      {HOURS.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </Select>
                    –
                    <Select value={h.end} label={`${weekday(d)} ${t.common.to}`} onChange={(v) => act(setBarberHours(b.id, d, { ...h, end: v }))}>
                      {HOURS.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </Select>
                  </span>
                ) : (
                  <span className="text-sm text-paper/45">{t.common.closed}</span>
                )}
              </li>
            )
          })}
        </ul>
      </Card>

      <Card title={t.barbers.breaks}>
        <p className="mb-4 text-xs text-paper/50">{t.barbers.breaksNote}</p>
        {b.breaks.length === 0 ? (
          <p className="mb-4 text-sm text-paper/50">{t.barbers.noBreaks}</p>
        ) : (
          <ul className="mb-4 divide-y divide-paper/[0.06]">
            {[...b.breaks]
              .sort((x, y) => WEEK.indexOf(x.day) - WEEK.indexOf(y.day) || x.start.localeCompare(y.start))
              .map((br) => (
                <li key={br.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="capitalize">
                    {weekday(br.day)} · <span className="font-mono">{br.start}–{br.end}</span>
                  </span>
                  <Btn size="sm" tone="danger" aria-label={t.common.remove} onClick={() => act(removeBreak(b.id, br.id))}>
                    <Trash2 className="size-3.5" />
                  </Btn>
                </li>
              ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <Select value={String(brDay)} label={t.appt.date} onChange={(v) => setBrDay(Number(v))}>
            {WEEK.map((d) => (
              <option key={d} value={d}>
                {weekday(d)}
              </option>
            ))}
          </Select>
          <Select value={brStart} label={t.common.from} onChange={setBrStart}>
            {HOURS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          <Select value={brEnd} label={t.common.to} onChange={setBrEnd}>
            {HOURS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          <Btn tone="gold" onClick={() => act(addBreak(b.id, brDay, brStart, brEnd))}>
            <Plus className="size-4" /> {t.barbers.addBreak}
          </Btn>
        </div>
      </Card>

      <Card title={t.barbers.blocks}>
        <p className="mb-4 text-xs text-paper/50">{t.barbers.blocksNote}</p>
        {b.blocks.length === 0 ? (
          <p className="mb-4 text-sm text-paper/50">{t.barbers.noBlocks}</p>
        ) : (
          <ul className="mb-4 divide-y divide-paper/[0.06]">
            {[...b.blocks]
              .sort((x, y) => x.from.localeCompare(y.from))
              .map((x) => (
                <li key={x.id} className={`flex items-center justify-between gap-3 py-2 text-sm ${x.to < today ? 'opacity-50' : ''}`}>
                  <span>
                    {fmt.date(new Date(`${x.from}T12:00`), { day: 'numeric', month: 'short' })}
                    {x.to !== x.from && ` – ${fmt.date(new Date(`${x.to}T12:00`), { day: 'numeric', month: 'short' })}`} ·{' '}
                    <span className="font-mono">{x.start ? `${x.start}–${x.end}` : t.common.allDay}</span>
                    {x.reason && <span className="text-paper/55"> · {x.reason}</span>}
                  </span>
                  <Btn size="sm" tone="danger" aria-label={t.common.remove} onClick={() => act(removeBlock(b.id, x.id))}>
                    <Trash2 className="size-3.5" />
                  </Btn>
                </li>
              ))}
          </ul>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t.barbers.blockFrom}>
            <input type="date" value={blk.from} min={today} onChange={(e) => e.target.value && setBlk({ ...blk, from: e.target.value, to: blk.to < e.target.value ? e.target.value : blk.to })} className={inputCls} />
          </Field>
          <Field label={t.barbers.blockTo}>
            <input type="date" value={blk.to} min={blk.from} onChange={(e) => e.target.value && setBlk({ ...blk, to: e.target.value })} className={inputCls} />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Switch checked={blk.whole} label={t.barbers.wholeDay} onChange={(v) => setBlk({ ...blk, whole: v })} />
            <span className="text-sm">{t.barbers.wholeDay}</span>
          </div>
          {!blk.whole && (
            <>
              <Field label={t.barbers.blockStart}>
                <Select className="mt-2 w-full" value={blk.start} label={t.barbers.blockStart} onChange={(v) => setBlk({ ...blk, start: v })}>
                  {HOURS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t.barbers.blockEnd}>
                <Select className="mt-2 w-full" value={blk.end} label={t.barbers.blockEnd} onChange={(v) => setBlk({ ...blk, end: v })}>
                  {HOURS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </Select>
              </Field>
            </>
          )}
          <div className="sm:col-span-2">
            <Field label={t.common.reason}>
              <input value={blk.reason} onChange={(e) => setBlk({ ...blk, reason: e.target.value })} maxLength={80} className={inputCls} />
            </Field>
          </div>
          <Btn
            tone="gold"
            className="sm:col-span-2"
            onClick={async () => {
              const n = conflicts(blk.from, blk.to, blk.whole ? undefined : blk.start, blk.whole ? undefined : blk.end)
              const ok = await act(addBlock(b.id, { from: blk.from, to: blk.to, reason: blk.reason.trim(), ...(blk.whole ? {} : { start: blk.start, end: blk.end }) }))
              if (ok && n) window.alert(t.barbers.conflict(n))
              if (ok) setBlk({ ...blk, reason: '' })
            }}
          >
            <Plus className="size-4" /> {t.barbers.addBlock}
          </Btn>
        </div>
      </Card>

      <Card title={t.barbers.profile}>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            act(updateBarber(b.id, { name: prof.name, phone: prof.phone, specialty: prof.specialty, bio: prof.bio, years: Number(prof.years) || 0 }))
          }}
        >
          <Field label={t.barbers.name}>
            <input value={prof.name} onChange={(e) => setProf({ ...prof, name: e.target.value })} maxLength={40} className={inputCls} />
          </Field>
          <Field label={t.barbers.phone}>
            <input type="tel" value={prof.phone} onChange={(e) => setProf({ ...prof, phone: e.target.value })} maxLength={22} className={inputCls} />
          </Field>
          <Field label={t.barbers.specialty}>
            <input value={prof.specialty} onChange={(e) => setProf({ ...prof, specialty: e.target.value })} maxLength={60} className={inputCls} />
          </Field>
          <Field label={t.barbers.years}>
            <input inputMode="numeric" value={prof.years} onChange={(e) => setProf({ ...prof, years: e.target.value.replace(/\D/g, '').slice(0, 2) })} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={t.barbers.bio}>
              <textarea rows={2} value={prof.bio} onChange={(e) => setProf({ ...prof, bio: e.target.value })} maxLength={240} className={`${inputCls} resize-none`} />
            </Field>
          </div>
          <Btn type="submit" tone="primary" className="sm:col-span-2">
            {t.common.save}
          </Btn>
        </form>
      </Card>
    </div>
  )
}
