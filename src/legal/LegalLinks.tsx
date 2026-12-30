import { Fragment } from 'react'
import { useI18n } from '../i18n'
import { openCookieSettings } from '../lib/consent'
import { consentText } from './consentText'

/** Privacy · Cookies · Terms · Cookie settings — used in the website footer and on the legal pages. */
export function LegalLinks({ className = '' }: { className?: string }) {
  const { locale } = useI18n()
  const c = consentText[locale]
  const items: [string, string][] = [
    ['/privacy', c.links.privacy],
    ['/cookies', c.links.cookies],
    ['/terms', c.links.terms],
  ]
  return (
    <nav aria-label={c.legalNav} className={`flex flex-wrap gap-x-5 gap-y-2 ${className}`} data-testid="legal-links">
      {items.map(([href, label]) => (
        <Fragment key={href}>
          <a href={href} className="hover:text-paper">
            {label}
          </a>
        </Fragment>
      ))}
      <button type="button" onClick={openCookieSettings} className="uppercase tracking-[inherit] hover:text-paper" data-testid="footer-cookie-settings">
        {c.links.settings}
      </button>
    </nav>
  )
}
