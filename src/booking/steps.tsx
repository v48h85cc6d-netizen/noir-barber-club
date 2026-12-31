import { useMemo, useState } from 'react'
import { ArrowRight, Check, Info, Loader2 } from 'lucide-react'
import { serviceCategories } from '../data/content'
import { useBooking } from '../context/booking'
import { bookingDays, bookingsClosed, customerCanBook, fromKey, getSlots, shopOpen, toKey, validateDetails } from '../demo/bookings'
import { Img } from '../components/Img'
import { useI18n } from '../i18n'
import { useCatalog } from './catalog'
import { isLive, isoToShop } from '../lib/supabase'
import { useLiveDays, useLiveSlots } from '../supabase/public'
import { useSelection } from './Summary'

/* ———————————————————————— Shared ———————————————————————— */

const row = 'group flex w-full items-center gap-4 rounded-xl border p-3 text-left transition-[background-color,border-color] duration-300 md:p-3.5'
const rowIdle = 'border-line bg-ash/40 hover:border-paper/35 hover:bg-ash'
const rowOn = 'border-paper/70 bg-ash'
const box =
  'mt-2 w-full rounded-lg border border-line bg-ash/50 px-3.5 py-3 text-[0.95rem] outline-none transition-colors placeholder:text-paper/30 focus:border-paper/60 aria-[invalid=true]:border-[#d96c5f]/70'

function Thumb({ id, alt }: { id: string; alt: string }) {
  if (!id)
    return (
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg border border-line bg-ash text-sm font-semibold [font-stretch:120%] md:size-12">
        {alt.split(' ').map((w) => w[0]).join('').slice(0, 2)}
      </span>
    )
  return <Img id={id} alt={alt} sizes="48px" maxWidth={480} className="size-11 shrink-0 rounded-lg md:size-12" />
}

/* ———————————————————————— 1. Details ———————————————————————— */

export function StepDetails({ showErrors }: { showErrors: boolean }) {
  const { state, dispatch } = useBooking()
  const { t } = useI18n()
  const errors = validateDetails(state)
  const field = (k: 'firstName' | 'lastName' | 'phone', type: string, autoComplete: string) => {
    const err = showErrors ? errors[k] : undefined
    return (
      <label className="block">
        <span className="label text-paper/45">{t.steps.fields[k]}</span>
        <input
          type={type}
          inputMode={k === 'phone' ? 'tel' : undefined}
          autoComplete={autoComplete}
          value={state[k]}
          maxLength={k === 'phone' ? 22 : 40}
          placeholder={t.steps.placeholders[k]}
          aria-invalid={err ? true : undefined}
          onChange={(e) => dispatch({ type: 'details', patch: { [k]: e.target.value } })}
          className={box}
        />
        {err && <span className="mt-1.5 block text-xs text-[#f0b2a9]">{t.steps.errors[k][err]}</span>}
      </label>
    )
  }
  return (
    <div className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        {field('firstName', 'text', 'given-name')}
        {field('lastName', 'text', 'family-name')}
      </div>
      {field('phone', 'tel', 'tel')}
      <p className="rounded-lg border border-line bg-ash/40 p-4 text-xs leading-relaxed text-paper/55">
        <b className="text-paper/80">{t.steps.noAccountBold}</b> {t.steps.noAccount}
      </p>
    </div>
  )
}

/* ———————————————————————— 2. Services ———————————————————————— */

export function StepServices() {
  const { state, dispatch } = useBooking()
  const { t, fmt } = useI18n()
  const { services } = useCatalog()
  const sel = useSelection()
  return (
    <div className="space-y-6">
      <p className="-mt-2 text-sm text-paper/50">{t.steps.servicesIntro}</p>
      {serviceCategories.map((cat) => {
        const list = services.filter((s) => s.category === cat)
        if (!list.length) return null
        return (
          <div key={cat}>
            <div className="label mb-2.5 text-paper/40">{t.steps.categories[cat]}</div>
            <div className="space-y-1.5">
              {list.map((s) => {
                const on = state.serviceIds.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    disabled={!s.bookable}
                    onClick={() => dispatch({ type: 'toggleService', id: s.id })}
                    className={`${row} ${on ? rowOn : rowIdle} disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-line disabled:hover:bg-ash/40`}
                  >
                    <Thumb id={s.image} alt="" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold [font-stretch:115%]">{t.services.items[s.id].name}</span>
                      <span className="label mt-1 block text-paper/40">{s.duration ? `${s.duration} ${t.common.min}` : t.services.noDuration}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{fmt.price(s.price)}</span>
                    <span className={`grid size-5 shrink-0 place-items-center rounded-md border ${on ? 'border-paper bg-paper text-ink' : 'border-paper/30'}`} aria-hidden>
                      {on && <Check className="size-3.5" strokeWidth={2.5} />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      {services.some((s) => !s.bookable) && (
        <p className="flex gap-2.5 rounded-lg border border-dashed border-paper/20 p-3.5 text-xs leading-relaxed text-paper/55">
          <Info className="mt-px size-4 shrink-0" strokeWidth={1.5} /> {t.steps.notBookableNote}
        </p>
      )}
      <div className="flex items-end justify-between rounded-xl border border-line bg-ash/40 p-4" aria-live="polite">
        <span>
          <span className="label block text-paper/45">{t.steps.selected(sel.picked.length)}</span>
          <span className="mt-1 block text-sm text-paper/70">{sel.duration ? `${t.panel.rows.duration}: ${sel.duration} ${t.common.min}` : t.steps.pickOne}</span>
        </span>
        <span className="text-2xl font-bold tabular-nums [font-stretch:125%]">{fmt.price(sel.price)}</span>
      </div>
    </div>
  )
}

/* ———————————————————————— 3. Barber ———————————————————————— */

export function StepBarber({ onPicked }: { onPicked: () => void }) {
  const { state, dispatch } = useBooking()
  const { t } = useI18n()
  const { barbers, db } = useCatalog()
  const liveDays = useLiveDays(isLive ? barbers.map((b) => b.id) : [])
  const pick = (id: string) => {
    dispatch({ type: 'barber', id })
    // a date this barber cannot be booked on is cleared (live: from the database's calendar)
    const canBook = (date: string) => (isLive ? liveDays[id]?.[date] === null : customerCanBook(db, id, fromKey(date)))
    if (state.date && !canBook(state.date)) dispatch({ type: 'date', date: null })
    onPicked()
  }
  const people = t.barbers.people as Record<string, { role: string } | undefined>
  return (
    <div className="space-y-1.5">
      {barbers.map((b) => {
        const on = state.barberId === b.id
        return (
          <button key={b.id} type="button" aria-pressed={on} onClick={() => pick(b.id)} className={`${row} ${on ? rowOn : rowIdle}`}>
            <Thumb id={b.image} alt={b.name} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold [font-stretch:115%]">{b.name}</span>
              <span className="label mt-1 block truncate text-paper/40">{[people[b.id]?.role, b.specialty].filter(Boolean).join(' · ')}</span>
            </span>
            {on ? <Check className="size-4" /> : <ArrowRight className="size-4 text-paper/40" strokeWidth={1.5} />}
          </button>
        )
      })}
    </div>
  )
}

/* ———————————————————————— 4. Date & time ———————————————————————— */

export function StepDateTime({ onPicked }: { onPicked: () => void }) {
  const { state, dispatch } = useBooking()
  const { t, fmt } = useI18n()
  const { db, barbers } = useCatalog()
  const sel = useSelection()
  const [{ demoDays, todayKey }] = useState(() => ({ demoDays: isLive ? [] : bookingDays(db), todayKey: isLive ? isoToShop(new Date().toISOString()).date : toKey(new Date()) }))
  const barber = barbers.find((b) => b.id === state.barberId)
  const date = state.date ? fromKey(state.date) : null
  // live: the calendar and the free times come from the database (shop time zone)
  const liveDays = useLiveDays(isLive ? barbers.map((b) => b.id) : [])
  const liveSlots = useLiveSlots(isLive ? state.barberId : null, state.date, isLive && sel.duration ? state.serviceIds : [])
  const liveKeys = isLive ? [...new Set(Object.values(liveDays).flatMap((m) => (m ? Object.keys(m) : [])))].sort() : []
  const days = isLive ? liveKeys.map(fromKey) : demoDays
  const dayInfo = (d: Date) => {
    if (!isLive) return { noBookings: bookingsClosed(db, d), open: shopOpen(db, d), disabled: !customerCanBook(db, state.barberId, d) }
    const key = toKey(d)
    const reason = state.barberId ? liveDays[state.barberId]?.[key] : barbers.some((b) => liveDays[b.id]?.[key] === null) ? null : 'not_working'
    return { noBookings: reason === 'closed', open: barbers.some((b) => liveDays[b.id]?.[key] === null || liveDays[b.id]?.[key] === 'barber_off'), disabled: reason !== null }
  }
  // recomputed whenever bookings change (this tab or another), so taken times disappear live
  const demoSlots = useMemo(
    () => (!isLive && state.date && state.barberId && sel.duration ? getSlots(db, state.barberId, fromKey(state.date), sel.duration) : []),
    [db, state.date, state.barberId, sel.duration],
  )
  const slots = isLive ? (liveSlots.times ?? []).map((time) => ({ time, available: true })) : demoSlots
  const loadingDays = isLive && !days.length
  const loadingSlots = isLive && !!date && liveSlots.times === null
  const groups = [
    { label: t.steps.morning, test: (h: number) => h < 12 },
    { label: t.steps.afternoon, test: (h: number) => h >= 12 && h < 17 },
    { label: t.steps.evening, test: (h: number) => h >= 17 },
  ]
  const free = slots.filter((s) => s.available).length

  return (
    <div>
      <p className="-mt-2 mb-5 text-sm text-paper/50">{t.steps.dateIntro(barber?.name ?? null, sel.duration)}</p>
      <div className="grid grid-cols-4 gap-1.5 xs:grid-cols-5 sm:grid-cols-7">
        {loadingDays && (
          <div className="col-span-full flex justify-center py-6 text-paper/40" aria-busy="true">
            <Loader2 className="size-5 animate-spin" />
          </div>
        )}
        {days.map((d) => {
          const key = toKey(d)
          // Yusuf's "No bookings" days and days off are not selectable (and have no times)
          const { noBookings, open, disabled } = dayInfo(d)
          const on = state.date === key
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              aria-label={`${fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' })}${disabled ? (noBookings ? t.steps.noBookingsSuffix : open ? t.steps.barberOff : t.steps.closedSuffix) : ''}`}
              onClick={() => dispatch({ type: 'date', date: key })}
              className={`flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-xl border transition-colors ${
                on ? 'border-paper bg-paper text-ink' : disabled ? 'border-transparent text-paper/20' : 'border-line bg-ash/40 hover:border-paper/40'
              }`}
            >
              <span className="label text-[0.6rem] opacity-70">{key === todayKey ? t.common.today : fmt.weekday(d, 'short')}</span>
              <span className="text-2xl font-semibold tabular-nums [font-stretch:120%]">{d.getDate()}</span>
              <span className="label text-[0.55rem] opacity-55">{disabled ? (noBookings ? t.steps.noBookings : open ? t.steps.off : t.common.closed) : fmt.date(d, { month: 'short' })}</span>
            </button>
          )
        })}
      </div>

      {date && (
        <div className="mt-8">
          {!loadingSlots && <div className="mb-4 text-sm text-paper/50">{t.steps.freeCount(fmt.date(date, { weekday: 'long', day: 'numeric', month: 'long' }), free)}</div>}
          {loadingSlots ? (
            <div className="flex justify-center py-8 text-paper/40" aria-busy="true">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : free === 0 ? (
            <div className="rounded-xl border border-line p-8 text-center text-paper/70">{t.steps.fullyBooked}</div>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => {
                const list = slots.filter((s) => g.test(Number(s.time.slice(0, 2))))
                if (!list.length) return null
                return (
                  <div key={g.label}>
                    <div className="label mb-2.5 text-paper/40">{g.label}</div>
                    <div className="grid grid-cols-3 gap-1.5 xs:grid-cols-4 sm:grid-cols-5">
                      {list.map((s) => {
                        const on = state.time === s.time
                        return (
                          <button
                            key={s.time}
                            type="button"
                            disabled={!s.available}
                            aria-pressed={on}
                            aria-label={`${s.time}${s.available ? '' : t.steps.taken}`}
                            onClick={() => {
                              dispatch({ type: 'time', time: s.time })
                              onPicked()
                            }}
                            className={`h-11 rounded-lg border text-center text-sm font-medium tabular-nums transition-colors ${
                              on ? 'border-paper bg-paper text-ink' : s.available ? 'border-line bg-ash/40 hover:border-paper/40' : 'border-transparent text-paper/20 line-through'
                            }`}
                          >
                            {s.time}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
