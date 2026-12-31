import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarCheck2, CalendarX2, ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { rulesOf, useStore, type AvailabilityScope } from '../data/store'
import type { Appointment, AvailabilityRule, BarberRecord } from '../data/types'
import { addDays, sameDay, startOfDay } from '../data/select'
import { bookingsClosed, barberOff, ruleState, toKey } from '../../demo/bookings'
import { useAdminT } from '../i18n'
import { BarberAvatar, Btn, Card, Empty, PageHeader, Switch, Tag, inputCls, useAct, useNow } from '../ui'
import { AppointmentSheet, ApptRow } from '../appointments'

/** Monday-first weekday order; values are JS weekdays (0 = Sunday). */
const WEEK = [1, 2, 3, 4, 5, 6, 0]
/** A date that falls on the given JS weekday, for localized weekday names. */
const sampleDay = (w: number) => new Date(2024, 0, 7 + w)

/**
 * Today at a glance: does the shop accept online bookings, and is each barber
 * ON or OFF. Shown on the owner overview and on the availability page.
 */
export function AvailabilityToday() {
  const { t } = useAdminT()
  const { data } = useStore()
  const now = useNow()
  const closed = bookingsClosed(data, now)
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid="availability-today">
      <StatusChip testId="status-shop" off={closed} label={t.avail.shopToday} value={closed ? t.avail.noBookings : t.avail.accepting} />
      {data.barbers.map((b) => {
        const off = barberOff(b, now)
        return <StatusChip key={b.id} testId={`status-${b.id}`} off={off} label={b.name} value={off ? t.avail.off : t.avail.on} avatar={b} />
      })}
    </div>
  )
}

function StatusChip({ off, label, value, avatar, testId }: { off: boolean; label: string; value: string; avatar?: BarberRecord; testId: string }) {
  return (
    <div data-testid={testId} data-off={off} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${off ? 'border-[#b84a66]/30 bg-[#b84a66]/[0.06]' : 'border-[#2f8f62]/25 bg-[#2f8f62]/[0.06]'}`}>
      {avatar ? <BarberAvatar image={avatar.image} name={avatar.name} size={36} /> : off ? <CalendarX2 className="size-6 text-[#9a3550]" strokeWidth={1.5} /> : <CalendarCheck2 className="size-6 text-[#1f6e48]" strokeWidth={1.5} />}
      <div className="min-w-0">
        <div className="label truncate text-paper/50">{label}</div>
        <div className={`font-semibold ${off ? 'text-[#9a3550]' : 'text-[#1f6e48]'}`}>
          <span aria-hidden className={`mr-1.5 inline-block size-2 rounded-full align-middle ${off ? 'bg-[#b84a66]' : 'bg-[#2f8f62]'}`} />
          {value}
        </div>
      </div>
    </div>
  )
}

/** Owner: global booking availability and each barber's ON/OFF. */
export function Availability() {
  const { t } = useAdminT()
  const { data } = useStore()
  const [open, setOpen] = useState<Appointment | null>(null)
  return (
    <div>
      <PageHeader title={<b>{t.avail.title}</b>} intro={t.avail.intro} />
      <AvailabilityToday />

      <section className="mt-6" aria-labelledby="av-shop">
        <h2 id="av-shop" className="display text-[clamp(1.4rem,3vw,1.9rem)]">
          <b>{t.avail.shopTitle}</b>
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-paper/55">{t.avail.shopIntro}</p>
        <div className="mt-4">
          <RulePanel scope="shop" onOpen={setOpen} />
        </div>
      </section>

      <section className="mt-10" aria-labelledby="av-barbers">
        <h2 id="av-barbers" className="display text-[clamp(1.4rem,3vw,1.9rem)]">
          <b>{t.avail.barbersTitle}</b>
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-paper/55">{t.avail.barbersIntro}</p>
        <div className="mt-4 space-y-6">
          {data.barbers.map((b) => (
            <RulePanel key={b.id} scope={b.id} barber={b} onOpen={setOpen} />
          ))}
        </div>
      </section>
      <AppointmentSheet appt={open} onClose={() => setOpen(null)} />
    </div>
  )
}

/** Calendar + recurring rules + one-time dates for one scope. */
function RulePanel({ scope, barber, onOpen }: { scope: AvailabilityScope; barber?: BarberRecord; onOpen: (a: Appointment) => void }) {
  const { t, fmt } = useAdminT()
  const { data, setDayAvailability } = useStore()
  const act = useAct()
  const now = useNow()
  const rules = rulesOf(data, scope)
  const isShop = scope === 'shop'
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const [picked, setPicked] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [warn, setWarn] = useState(false)

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const lead = (first.getDay() + 6) % 7
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))]
  }, [month])

  const apptsOn = (d: Date) => data.appointments.filter((a) => a.status !== 'cancelled' && sameDay(new Date(a.start), d) && (isShop || a.barberId === scope))
  const pickedDate = picked ? new Date(`${picked}T12:00:00`) : null
  const pickedState = pickedDate ? ruleState(rules, pickedDate) : null
  const pickedAppts = pickedDate ? apptsOn(pickedDate).sort((a, b) => a.start.localeCompare(b.start)) : []
  const offWord = isShop ? t.avail.noBookings : t.avail.off
  const onWord = isShop ? t.avail.accepting : t.avail.on

  const apply = async (off: boolean) => {
    if (!picked) return
    if (off && pickedAppts.length && !warn) return setWarn(true)
    if (await act(setDayAvailability(scope, picked, off, note), t.avail.saved)) {
      setWarn(false)
      setNote('')
    }
  }

  const upcoming = rules.filter((r) => r.type === 'date' && r.date! >= toKey(now)).sort((a, b) => a.date!.localeCompare(b.date!))
  const weekly = rules.filter((r) => r.type === 'weekly')

  return (
    <Card pad={false} className="overflow-hidden">
      <div className="p-4 md:p-6" data-testid={`rules-${scope}`}>
        {barber && (
          <div className="mb-4 flex items-center gap-3">
            <BarberAvatar image={barber.image} name={barber.name} size={44} />
            <div>
              <div className="text-lg font-semibold">{barber.name}</div>
              <div className="text-sm text-paper/55">{barberOff(barber, now) ? t.avail.offToday : t.avail.onToday}</div>
            </div>
          </div>
        )}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          {/* month calendar */}
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <button type="button" aria-label={t.avail.prevMonth} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid size-10 place-items-center rounded-full border border-paper/10 bg-white/60 hover:bg-white">
                <ChevronLeft className="size-4" />
              </button>
              <div className="font-semibold capitalize">{fmt.date(month, { month: 'long', year: 'numeric' })}</div>
              <button type="button" aria-label={t.avail.nextMonth} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid size-10 place-items-center rounded-full border border-paper/10 bg-white/60 hover:bg-white">
                <ChevronRight className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEK.map((w) => (
                <div key={w} className="label pb-1 text-[0.6rem] text-paper/45">
                  {fmt.weekday(sampleDay(w), 'short')}
                </div>
              ))}
              {cells.map((d, i) => {
                if (!d) return <div key={`e${i}`} />
                const k = toKey(d)
                const st = ruleState(rules, d)
                const exception = st.rule?.type === 'date'
                const n = apptsOn(d).length
                const past = startOfDay(d) < startOfDay(now)
                const on = picked === k
                return (
                  <button
                    key={k}
                    type="button"
                    data-testid={`day-${scope}-${k}`}
                    data-off={st.off}
                    aria-pressed={on}
                    aria-label={`${fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' })} · ${st.off ? offWord : onWord}${n ? ` · ${t.appts.count(n)}` : ''}`}
                    onClick={() => {
                      setPicked(on ? null : k)
                      setWarn(false)
                    }}
                    className={`relative flex aspect-square min-h-10 flex-col items-center justify-center rounded-xl border text-sm tabular-nums transition-colors ${
                      on ? 'border-paper bg-paper text-ink' : st.off ? 'border-[#b84a66]/25 bg-[#b84a66]/[0.09] text-[#9a3550]' : 'border-paper/[0.07] bg-white/60 hover:border-paper/30'
                    } ${past && !on ? 'opacity-45' : ''} ${sameDay(d, now) && !on ? 'ring-1 ring-[#a5803f]' : ''}`}
                  >
                    <span className={`font-semibold ${st.off && !on ? 'line-through decoration-[#9a3550]/40' : ''}`}>{d.getDate()}</span>
                    {exception && <span aria-hidden className={`absolute right-1 top-1 size-1.5 rounded-full ${on ? 'bg-ink' : 'bg-[#a5803f]'}`} />}
                    {n > 0 && <span className={`text-[0.58rem] leading-none ${on ? 'text-ink/70' : 'text-paper/45'}`}>{n}</span>}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-paper/55">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded border border-[#b84a66]/25 bg-[#b84a66]/[0.12]" /> {offWord}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[#a5803f]" /> {t.avail.oneTime}
              </span>
              <span>{t.avail.countLegend}</span>
            </div>
          </div>

          {/* the selected day, or the rules */}
          <div className="space-y-5">
            {pickedDate && pickedState && (
              <div className="rounded-2xl border border-paper/[0.08] bg-white/70 p-4" data-testid={`dayPanel-${scope}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">{fmt.date(pickedDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
                  <Tag tone={pickedState.off ? 'bad' : 'good'}>{pickedState.off ? offWord : onWord}</Tag>
                </div>
                <p className="mt-1 text-xs text-paper/50">{pickedState.rule ? (pickedState.rule.type === 'weekly' ? t.avail.byWeekly : t.avail.byOneTime) : t.avail.byDefault}</p>
                {!pickedState.off && (
                  <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder={t.avail.notePlaceholder} className={inputCls} data-testid={`note-${scope}`} />
                )}
                {warn && (
                  <div className="mt-3 rounded-xl border border-[#c9932c]/40 bg-[#f3c969]/15 p-3 text-sm text-[#6b4708]" data-testid={`warn-${scope}`}>
                    <p className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {isShop ? t.avail.warnShop(pickedAppts.length) : t.avail.warnBarber(barber!.name, pickedAppts.length)}
                    </p>
                    <ul className="-mx-3 mt-2">
                      {pickedAppts.map((a) => (
                        <ApptRow key={a.id} a={a} onOpen={onOpen} showBarber={isShop} />
                      ))}
                    </ul>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {pickedState.off ? (
                    <Btn tone="primary" onClick={() => apply(false)} data-testid={`set-on-${scope}`}>
                      <RotateCcw className="size-4" strokeWidth={1.5} /> {isShop ? t.avail.setAvailable : t.avail.markOn(barber!.name)}
                    </Btn>
                  ) : (
                    <Btn tone={warn ? 'danger' : 'primary'} onClick={() => apply(true)} data-testid={`set-off-${scope}`}>
                      <CalendarX2 className="size-4" strokeWidth={1.5} /> {warn ? t.avail.confirmAnyway : isShop ? t.avail.setNoBookings : t.avail.markOff(barber!.name)}
                    </Btn>
                  )}
                  {warn && <Btn onClick={() => setWarn(false)}>{t.common.back}</Btn>}
                </div>
                {!warn && pickedAppts.length > 0 && <p className="mt-2 text-xs text-paper/50">{t.appts.count(pickedAppts.length)} · {t.avail.keepAppts}</p>}
              </div>
            )}

            <WeeklyRules scope={scope} rules={weekly} name={barber?.name} />

            <div>
              <div className="label mb-2 text-paper/45">{t.avail.oneTimeTitle}</div>
              {upcoming.length === 0 ? (
                <p className="text-sm text-paper/50">{t.avail.oneTimeNone}</p>
              ) : (
                <ul className="divide-y divide-paper/[0.06] text-sm" data-testid={`oneTime-${scope}`}>
                  {upcoming.map((r) => (
                    <OneTimeRow key={r.id} scope={scope} r={r} offWord={offWord} onWord={onWord} />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}

function OneTimeRow({ scope, r, offWord, onWord }: { scope: AvailabilityScope; r: AvailabilityRule; offWord: string; onWord: string }) {
  const { t, fmt } = useAdminT()
  const { deleteRule, updateRule } = useStore()
  const act = useAct()
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
      <span className="font-medium tabular-nums">{fmt.date(new Date(`${r.date}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      <Tag tone={r.effect === 'off' ? 'bad' : 'good'}>{r.effect === 'off' ? offWord : onWord}</Tag>
      {!r.enabled && <Tag>{t.avail.paused}</Tag>}
      {r.note && <span className="min-w-0 truncate text-paper/55">{r.note}</span>}
      <span className="ml-auto flex items-center gap-2">
        <Switch checked={r.enabled} onChange={(v) => act(updateRule(scope, r.id, { enabled: v }), t.avail.ruleUpdated)} label={t.avail.active} />
        <button type="button" onClick={() => window.confirm(t.avail.deleteConfirm) && act(deleteRule(scope, r.id), t.avail.ruleDeleted)} aria-label={t.avail.delete} className="grid size-9 place-items-center rounded-full text-paper/50 hover:bg-[#b84a66]/[0.08] hover:text-[#9a3550]">
          <Trash2 className="size-4" strokeWidth={1.5} />
        </button>
      </span>
      <span className="basis-full text-[0.7rem] text-paper/40">{t.avail.changed(r.updatedBy, fmt.date(new Date(r.updatedAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</span>
    </li>
  )
}

function DayChips({ value, onChange, testId }: { value: number[]; onChange: (v: number[]) => void; testId: string }) {
  const { fmt } = useAdminT()
  return (
    <div className="flex flex-wrap gap-1.5" data-testid={testId}>
      {WEEK.map((w) => {
        const on = value.includes(w)
        return (
          <button
            key={w}
            type="button"
            aria-pressed={on}
            data-day={w}
            onClick={() => onChange(on ? value.filter((x) => x !== w) : [...value, w])}
            className={`h-10 min-w-12 rounded-full border px-3 text-sm capitalize transition-colors ${on ? 'border-paper bg-paper text-ink' : 'border-paper/12 bg-white/60 text-paper/70 hover:border-paper/30'}`}
          >
            {fmt.weekday(sampleDay(w), 'short')}
          </button>
        )
      })}
    </div>
  )
}

function WeeklyRules({ scope, rules, name }: { scope: AvailabilityScope; rules: AvailabilityRule[]; name?: string }) {
  const { t, fmt } = useAdminT()
  const { addWeeklyRule, updateRule, deleteRule } = useStore()
  const act = useAct()
  const [days, setDays] = useState<number[]>([])
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editDays, setEditDays] = useState<number[]>([])
  const dayNames = (w: number[]) => WEEK.filter((x) => w.includes(x)).map((x) => fmt.weekday(sampleDay(x), 'long')).join(', ')
  return (
    <div>
      <div className="label mb-1 text-paper/45">{t.avail.weekly}</div>
      <p className="mb-3 text-xs text-paper/50">{name ? t.avail.weeklyIntroBarber(name) : t.avail.weeklyIntroShop}</p>
      {rules.length === 0 ? (
        <p className="mb-3 text-sm text-paper/50">{t.avail.weeklyNone}</p>
      ) : (
        <ul className="mb-3 space-y-2" data-testid={`weekly-${scope}`}>
          {rules.map((r) => (
            <li key={r.id} className="rounded-xl border border-paper/[0.08] bg-white/60 p-3">
              {editing === r.id ? (
                <div className="space-y-2">
                  <DayChips value={editDays} onChange={setEditDays} testId={`editDays-${scope}`} />
                  <div className="flex gap-2">
                    <Btn size="sm" tone="primary" disabled={!editDays.length} onClick={async () => (await act(updateRule(scope, r.id, { weekdays: editDays }), t.avail.ruleUpdated)) && setEditing(null)}>
                      {t.common.save}
                    </Btn>
                    <Btn size="sm" onClick={() => setEditing(null)}>
                      {t.common.back}
                    </Btn>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={`font-medium capitalize ${r.enabled ? '' : 'text-paper/45 line-through'}`}>{dayNames(r.weekdays ?? [])}</span>
                  {!r.enabled && <Tag>{t.avail.paused}</Tag>}
                  {r.note && <span className="min-w-0 truncate text-sm text-paper/55">{r.note}</span>}
                  <span className="ml-auto flex items-center gap-1">
                    <Switch checked={r.enabled} onChange={(v) => act(updateRule(scope, r.id, { enabled: v }), t.avail.ruleUpdated)} label={t.avail.active} />
                    <button
                      type="button"
                      aria-label={t.avail.edit}
                      onClick={() => {
                        setEditing(r.id)
                        setEditDays(r.weekdays ?? [])
                      }}
                      className="grid size-9 place-items-center rounded-full text-paper/50 hover:bg-white hover:text-paper"
                    >
                      <Pencil className="size-4" strokeWidth={1.5} />
                    </button>
                    <button type="button" onClick={() => window.confirm(t.avail.deleteConfirm) && act(deleteRule(scope, r.id), t.avail.ruleDeleted)} aria-label={t.avail.delete} className="grid size-9 place-items-center rounded-full text-paper/50 hover:bg-[#b84a66]/[0.08] hover:text-[#9a3550]">
                      <Trash2 className="size-4" strokeWidth={1.5} />
                    </button>
                  </span>
                  <span className="basis-full text-[0.7rem] text-paper/40">{t.avail.changed(r.updatedBy, fmt.date(new Date(r.updatedAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-2 rounded-xl border border-dashed border-paper/15 p-3">
        <div className="text-sm font-medium">{t.avail.addWeekly}</div>
        <DayChips value={days} onChange={setDays} testId={`addDays-${scope}`} />
        <div className="flex flex-wrap gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder={t.avail.notePlaceholder} className={`${inputCls} mt-0 min-w-0 flex-1`} />
          <Btn
            tone="primary"
            disabled={!days.length}
            data-testid={`addWeekly-${scope}`}
            onClick={async () => {
              if (await act(addWeeklyRule(scope, days, note), t.avail.ruleAdded)) {
                setDays([])
                setNote('')
              }
            }}
          >
            <Plus className="size-4" /> {t.avail.add}
          </Btn>
        </div>
      </div>
    </div>
  )
}

/** Besir: his own ON/OFF today and his days off, read-only (only Yusuf changes them). */
export function MyAvailability({ me }: { me: BarberRecord }) {
  const { t, fmt } = useAdminT()
  const now = useNow()
  const rules = me.availability ?? []
  const off = barberOff(me, now)
  const weekly = rules.filter((r) => r.type === 'weekly' && r.enabled)
  const next14 = Array.from({ length: 28 }, (_, i) => addDays(now, i)).filter((d) => barberOff(me, d))
  return (
    <Card title={t.avail.myTitle}>
      <div className="space-y-4" data-testid="my-availability">
        <StatusChip testId={`my-status`} off={off} label={t.avail.today} value={off ? t.avail.off : t.avail.on} avatar={me} />
        <div>
          <div className="label mb-1 text-paper/45">{t.avail.myWeekly}</div>
          {weekly.length ? (
            <p className="text-sm capitalize">{WEEK.filter((w) => weekly.some((r) => r.weekdays?.includes(w))).map((w) => fmt.weekday(sampleDay(w), 'long')).join(', ')}</p>
          ) : (
            <p className="text-sm text-paper/50">{t.avail.weeklyNone}</p>
          )}
        </div>
        <div>
          <div className="label mb-1 text-paper/45">{t.avail.myDates}</div>
          {next14.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {next14.map((d) => (
                <li key={d.toISOString()}>
                  <Tag tone="bad">{fmt.date(d, { weekday: 'short', day: 'numeric', month: 'short' })}</Tag>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{t.avail.myNone}</Empty>
          )}
        </div>
        <p className="text-xs text-paper/45">{t.avail.readOnly}</p>
      </div>
    </Card>
  )
}
