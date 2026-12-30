import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { prefGet, prefSet } from '../lib/consent'
import en, { type Dict } from './en'
import de from './de'
import sq from './sq'
import mk from './mk'
import tr from './tr'

/** Order shown in the switcher: Albanian, Macedonian, Turkish, English, German. */
export const LOCALES = ['sq', 'mk', 'tr', 'en', 'de'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

const dictionaries: Record<Locale, Dict> = { en, de, sq, mk, tr }
/** BCP 47 tags used for Intl date/number formatting. */
const intlTags: Record<Locale, string> = { en: 'en-GB', de: 'de-DE', sq: 'sq-AL', mk: 'mk-MK', tr: 'tr-TR' }
/** The site-wide choice. The dashboard also keeps one per signed-in person. */
export const STORAGE_KEY = 'yb.locale'

/** Public language: kept across visits only with functional consent. Staff keep one per account. */
const remember = (key: string, l: string) => (key === STORAGE_KEY ? prefSet(key, l) : window.localStorage.setItem(key, l))

const isLocale = (v: unknown): v is Locale => typeof v === 'string' && (LOCALES as readonly string[]).includes(v)

/**
 * An explicit ?lang= link, else the last choice (this key, then the site-wide
 * one), else the browser language when it is one of the five, else English.
 */
function initialLocale(storageKey: string): Locale {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('lang')
    if (isLocale(fromUrl)) return fromUrl
    // the site-wide key is an optional (functional) preference: see src/lib/consent.ts
    const stored = (storageKey === STORAGE_KEY ? null : window.localStorage.getItem(storageKey)) ?? prefGet(STORAGE_KEY)
    if (isLocale(stored)) return stored
    for (const l of navigator.languages ?? [navigator.language]) {
      const base = l?.slice(0, 2).toLowerCase()
      if (isLocale(base)) return base
    }
  } catch {
    /* storage unavailable (private mode etc.) */
  }
  return DEFAULT_LOCALE
}

/**
 * Calendar names for languages a browser may ship without (Chromium has no
 * Albanian locale data, and some builds lack Macedonian), so Intl never
 * silently falls back to English.
 */
const CAL: Partial<Record<Locale, { weekdays: string[]; weekdaysShort: string[]; months: string[]; monthsShort: string[] }>> = {
  sq: {
    weekdays: ['e diel', 'e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë'],
    weekdaysShort: ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'],
    months: ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'],
    monthsShort: ['jan', 'shk', 'mar', 'pri', 'maj', 'qer', 'korr', 'gush', 'sht', 'tet', 'nën', 'dhj'],
  },
  mk: {
    weekdays: ['недела', 'понеделник', 'вторник', 'среда', 'четврток', 'петок', 'сабота'],
    weekdaysShort: ['нед.', 'пон.', 'вто.', 'сре.', 'чет.', 'пет.', 'саб.'],
    months: ['јануари', 'февруари', 'март', 'април', 'мај', 'јуни', 'јули', 'август', 'септември', 'октомври', 'ноември', 'декември'],
    monthsShort: ['јан.', 'фев.', 'мар.', 'апр.', 'мај', 'јун.', 'јул.', 'авг.', 'сеп.', 'окт.', 'ное.', 'дек.'],
  },
  tr: {
    weekdays: ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'],
    weekdaysShort: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'],
    months: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
    monthsShort: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
  },
}

const supported = (tag: string) => {
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([tag]).length > 0
  } catch {
    return false
  }
}

export function makeFormat(locale: Locale) {
  const tag = intlTags[locale]
  const cal = CAL[locale]
  const native = !cal || supported(tag)

  /** Fallback for the patterns the site uses (weekday / day / month / year). */
  const fbDate = (d: Date, o: Intl.DateTimeFormatOptions) => {
    const wd = o.weekday ? (o.weekday === 'long' ? cal!.weekdays : cal!.weekdaysShort)[d.getDay()] : ''
    const mo = o.month ? (o.month === 'long' ? cal!.months : cal!.monthsShort)[d.getMonth()] : ''
    const dm = [o.day ? d.getDate() : '', mo, o.year ? d.getFullYear() : ''].filter(Boolean).join(' ')
    return [wd, dm].filter(Boolean).join(', ')
  }

  return {
    tag,
    /** e.g. "Sat 22 November" / "Sa., 22. November" / "Sht, 22 nëntor" */
    date: (d: Date, opts: Intl.DateTimeFormatOptions) => (native ? d.toLocaleDateString(tag, opts) : fbDate(d, opts)),
    weekday: (d: Date, style: 'long' | 'short' = 'long') =>
      native ? d.toLocaleDateString(tag, { weekday: style }) : (style === 'long' ? cal!.weekdays : cal!.weekdaysShort)[d.getDay()],
    // fallback: Albanian/Macedonian/Turkish use a decimal comma; de-DE matches their thousands dot closely enough
    number: (n: number, opts?: Intl.NumberFormatOptions) => n.toLocaleString(native ? tag : locale === 'sq' ? 'fr-FR' : 'de-DE', opts),
    /** "1.250 MKD" — prices are whole denars */
    price: (n: number) => `${n.toLocaleString(native ? tag : locale === 'sq' ? 'fr-FR' : 'de-DE', { maximumFractionDigits: 0 })} MKD`,
  }
}

interface Ctx {
  locale: Locale
  t: Dict
  setLocale: (l: Locale) => void
  fmt: ReturnType<typeof makeFormat>
}

const I18nContext = createContext<Ctx | null>(null)

interface ProviderProps {
  children: ReactNode
  /** Where the choice is remembered. The dashboard uses one key per signed-in user. */
  storageKey?: string
  /** Public site: keep <title> and meta description in sync. The dashboard sets its own. */
  manageDocument?: boolean
}

export function I18nProvider({ children, storageKey = STORAGE_KEY, manageDocument = true }: ProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale(storageKey))

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l)
    try {
      remember(storageKey, l)
    } catch {
      /* ignore */
    }
  }, [storageKey])

  const t = dictionaries[locale]

  // keep the document language, title and description in sync
  useEffect(() => {
    document.documentElement.lang = locale
    if (manageDocument) {
      document.title = t.meta.title
      document.querySelector('meta[name="description"]')?.setAttribute('content', t.meta.description)
    }
    // a ?lang= link has done its job once applied; keep URLs clean
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has('lang')) {
        url.searchParams.delete('lang')
        window.history.replaceState(null, '', url)
      }
      remember(storageKey, locale)
    } catch {
      /* ignore */
    }
  }, [locale, t, storageKey, manageDocument])

  const value = useMemo(() => ({ locale, t, setLocale, fmt: makeFormat(locale) }), [locale, t, setLocale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}

/** "today" / "tomorrow" / weekday name, in the active language. */
export function relativeDay(offset: number, date: Date, t: Dict, fmt: Ctx['fmt']) {
  if (offset === 0) return t.common.todayLower
  if (offset === 1) return t.common.tomorrowLower
  return fmt.weekday(date)
}

export type { Dict }
