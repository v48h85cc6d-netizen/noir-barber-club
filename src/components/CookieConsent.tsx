import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { acceptAll, closeCookieSettings, openCookieSettings, rejectOptional, saveConsent, useConsent, useCookieSettingsOpen, type OptionalCategory } from '../lib/consent'
import { consentText } from '../legal/consentText'
import { useI18n } from '../i18n'

const ease = [0.16, 1, 0.3, 1] as const
const btn = 'flex h-11 items-center justify-center rounded-full px-5 text-sm font-medium transition-colors'

/**
 * First-visit cookie notice + privacy preferences. Shown until the visitor makes
 * a valid choice (or the consent version / 12-month validity runs out). Not a
 * full-screen wall: the page stays usable, and nothing optional runs meanwhile.
 */
export function CookieConsent({ ready = true }: { ready?: boolean }) {
  const consent = useConsent()
  const settingsOpen = useCookieSettingsOpen()
  const { locale } = useI18n()
  const c = consentText[locale]
  const showBanner = ready && !consent && !settingsOpen

  return (
    <>
      <AnimatePresence>
        {showBanner && (
          <motion.section
            role="dialog"
            aria-modal="false"
            aria-labelledby="cc-title"
            aria-describedby="cc-body"
            data-testid="cookie-banner"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.6, ease }}
            className="fixed inset-x-3 bottom-3 z-[105] rounded-2xl border border-line bg-coal/95 p-5 text-paper shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-md sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[26rem] sm:p-6"
          >
            <h2 id="cc-title" className="label text-paper/60">
              {c.title}
            </h2>
            <p id="cc-body" className="mt-3 text-[0.92rem] leading-relaxed text-paper/80">
              {c.body}{' '}
              <a href="/cookies" className="underline underline-offset-2 hover:text-paper">
                {c.links.cookies}
              </a>
            </p>
            {/* Accept and Reject are equally prominent */}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={rejectOptional} className={`${btn} border border-paper/40 hover:border-paper`} data-testid="cookie-reject">
                {c.reject}
              </button>
              <button type="button" onClick={acceptAll} className={`${btn} border border-paper bg-paper text-ink hover:bg-white`} data-testid="cookie-accept">
                {c.acceptAll}
              </button>
            </div>
            <button type="button" onClick={openCookieSettings} className="mt-3 w-full text-center text-sm text-paper/60 underline underline-offset-4 hover:text-paper" data-testid="cookie-customize">
              {c.customize}
            </button>
          </motion.section>
        )}
      </AnimatePresence>
      <AnimatePresence>{settingsOpen && <CookieSettings key="settings" />}</AnimatePresence>
    </>
  )
}

function CookieSettings() {
  const consent = useConsent()
  const { locale, fmt } = useI18n()
  const c = consentText[locale]
  // optional categories start OFF unless the visitor already allowed them
  const [choice, setChoice] = useState<Record<OptionalCategory, boolean>>({
    functional: !!consent?.functional,
    analytics: !!consent?.analytics,
    marketing: !!consent?.marketing,
  })
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeCookieSettings()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [])

  const done = (fn: () => void) => {
    fn()
    closeCookieSettings()
  }
  const rows: ('necessary' | OptionalCategory)[] = ['necessary', 'functional', 'analytics', 'marketing']

  return (
    <motion.div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
      <button type="button" aria-label={c.close} onClick={closeCookieSettings} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" tabIndex={-1} />
      <motion.div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cs-title"
        data-testid="cookie-settings"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={{ duration: 0.5, ease }}
        className="relative flex max-h-[88svh] w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-coal text-paper outline-none sm:max-w-lg sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
          <div>
            <div className="label text-paper/45">{c.title}</div>
            <h2 id="cs-title" className="mt-2 text-2xl font-bold [font-stretch:115%]">
              {c.settingsTitle}
            </h2>
          </div>
          <button type="button" onClick={closeCookieSettings} aria-label={c.close} className="grid size-10 shrink-0 place-items-center rounded-full border border-line hover:border-paper/50">
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
          <p className="text-sm leading-relaxed text-paper/60">{c.settingsIntro}</p>
          <ul className="mt-5 divide-y divide-line rounded-2xl border border-line">
            {rows.map((k) => {
              const fixed = k === 'necessary'
              const on = fixed || choice[k as OptionalCategory]
              const id = `cs-${k}`
              return (
                <li key={k} className="p-4" data-testid={`cookie-cat-${k}`}>
                  <div className="flex items-center justify-between gap-4">
                    <span id={id} className="font-medium">
                      {c.cats[k].name}
                    </span>
                    {fixed ? (
                      <span className="label shrink-0 text-paper/50">{c.alwaysOn}</span>
                    ) : (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-labelledby={id}
                        data-testid={`cookie-switch-${k}`}
                        onClick={() => setChoice((s) => ({ ...s, [k]: !s[k as OptionalCategory] }))}
                        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-300 ${on ? 'border-paper bg-paper' : 'border-paper/30 bg-ash'}`}
                      >
                        <span className="sr-only">{on ? c.on : c.off}</span>
                        <span className={`absolute top-1/2 size-5 -translate-y-1/2 rounded-full transition-all duration-300 ${on ? 'left-[1.45rem] bg-ink' : 'left-1 bg-paper/70'}`} />
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-[0.83rem] leading-relaxed text-paper/55">{c.cats[k].desc}</p>
                  {(k === 'analytics' || k === 'marketing') && <p className="mt-1.5 text-[0.78rem] leading-relaxed text-paper/40">{c.noneInstalled}</p>}
                </li>
              )
            })}
          </ul>
          {consent && <p className="mt-4 text-xs text-paper/40">{c.lastChoice(fmt.date(new Date(consent.at), { day: 'numeric', month: 'long', year: 'numeric' }))}</p>}
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <a href="/privacy" className="text-paper/60 underline underline-offset-2 hover:text-paper">
              {c.links.privacy}
            </a>
            <a href="/cookies" className="text-paper/60 underline underline-offset-2 hover:text-paper">
              {c.links.cookies}
            </a>
          </p>
        </div>

        <div className="grid gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:grid-cols-2 sm:px-7">
          <button type="button" onClick={() => done(() => saveConsent(choice, 'custom'))} className={`${btn} border border-paper bg-paper text-ink hover:bg-white sm:col-span-2`} data-testid="cookie-save">
            {c.save}
          </button>
          <button type="button" onClick={() => done(rejectOptional)} className={`${btn} border border-paper/40 hover:border-paper`} data-testid="cookie-settings-reject">
            {c.reject}
          </button>
          <button type="button" onClick={() => done(acceptAll)} className={`${btn} border border-paper/40 hover:border-paper`} data-testid="cookie-settings-accept">
            {c.acceptAll}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
