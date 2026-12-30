import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { LOCALES, useI18n, type Locale } from '../i18n'
import { site } from '../data/site'
import { openCookieSettings } from '../lib/consent'
import { CookieConsent } from '../components/CookieConsent'
import { consentText } from './consentText'
import { LegalLinks } from './LegalLinks'
import { LEGAL_UPDATED, STORAGE_ITEMS, type LegalTexts } from './docs/types'
import en from './docs/en'
import de from './docs/de'
import sq from './docs/sq'
import mk from './docs/mk'
import tr from './docs/tr'

const DOCS: Record<Locale, LegalTexts> = { en, de, sq, mk, tr }
export type LegalPage = 'privacy' | 'cookies' | 'terms'
const PAGES: LegalPage[] = ['privacy', 'cookies', 'terms']

const fill = (s: string) =>
  s
    .replaceAll('{phone}', site.phone)
    .replaceAll('{email}', site.email)
    .replaceAll('{address}', site.location.address ?? site.name)

/** /privacy, /cookies, /terms — same dark look as the website, in the selected language. */
export default function LegalApp({ page }: { page: LegalPage }) {
  const { locale, setLocale, fmt } = useI18n()
  const docs = DOCS[locale]
  const c = consentText[locale]
  const doc = docs[page]

  useEffect(() => {
    document.title = `${doc.title} — ${site.name}`
  }, [doc.title])

  return (
    <div className="min-h-svh bg-ink text-paper">
      <header className="shell flex flex-wrap items-center justify-between gap-4 border-b border-line py-5">
        <a href="/" className="label flex items-center gap-2 text-paper/70 hover:text-paper" data-testid="legal-home">
          <ArrowLeft className="size-4" strokeWidth={1.5} /> {c.backHome}
        </a>
        <div className="flex gap-1" role="group" aria-label="Language">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLocale(l)}
              aria-pressed={l === locale}
              className={`label h-9 min-w-9 rounded-full px-2.5 ${l === locale ? 'bg-paper text-ink' : 'text-paper/55 hover:text-paper'}`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <main className="shell grid gap-10 py-12 md:py-20 lg:grid-cols-12">
        <nav aria-label={c.legalNav} className="lg:col-span-3">
          <div className="label mb-4 text-paper/40">{c.legalNav}</div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm lg:flex-col">
            {PAGES.map((p) => (
              <li key={p}>
                <a href={`/${p}`} aria-current={p === page ? 'page' : undefined} className={p === page ? 'text-paper underline underline-offset-4' : 'text-paper/60 hover:text-paper'}>
                  {docs[p].title}
                </a>
              </li>
            ))}
            <li>
              <button type="button" onClick={openCookieSettings} className="text-paper/60 hover:text-paper" data-testid="legal-cookie-settings">
                {c.links.settings}
              </button>
            </li>
          </ul>
        </nav>

        <article className="max-w-3xl lg:col-span-8 lg:col-start-5" data-testid={`legal-${page}`}>
          <h1 className="display text-[clamp(2.4rem,6vw,4.8rem)]">{doc.title}</h1>
          <p className="label mt-5 text-paper/40">{c.updated(fmt.date(new Date(`${LEGAL_UPDATED}T12:00`), { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
          <p className="mt-8 text-lg leading-relaxed text-paper/80">{fill(doc.intro)}</p>

          {page === 'cookies' && <StorageTable docs={docs} />}

          {doc.sections.map((s) => (
            <section key={s.h} className="mt-10">
              <h2 className="text-xl font-semibold [font-stretch:110%]">{s.h}</h2>
              {s.p?.map((p, i) => (
                <p key={i} className="mt-3 leading-relaxed text-paper/70">
                  {fill(p)}
                </p>
              ))}
              {s.list && (
                <ul className="mt-3 space-y-2.5">
                  {s.list.map((li, i) => (
                    <li key={i} className="flex gap-3 leading-relaxed text-paper/70">
                      <span className="mt-[0.65em] size-1 shrink-0 rounded-full bg-paper/40" aria-hidden />
                      <span>{fill(li)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </article>
      </main>

      <footer className="shell label flex flex-col justify-between gap-3 border-t border-line py-8 text-paper/35 sm:flex-row">
        <span>
          © {new Date().getFullYear()} {site.name}
        </span>
        <LegalLinks />
      </footer>
      <CookieConsent />
    </div>
  )
}

function StorageTable({ docs }: { docs: LegalTexts }) {
  const tb = docs.table
  return (
    <div className="mt-10">
      <h2 className="text-xl font-semibold [font-stretch:110%]">{tb.caption}</h2>
      {/* cards on phones, a table from md up */}
      <ul className="mt-4 space-y-3 md:hidden">
        {STORAGE_ITEMS.map((it) => (
          <li key={it.key} className="rounded-2xl border border-line bg-coal p-4 text-sm">
            <div className="font-mono text-[0.85rem] text-paper">{it.key}</div>
            <div className="label mt-1 text-paper/45">{tb.categoryNames[it.category]}</div>
            <p className="mt-2 text-paper/70">{tb.rows[it.key].purpose}</p>
            <p className="mt-1 text-paper/50">
              {tb.cols.duration}: {tb.rows[it.key].duration} · {it.type}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-line md:block">
        <table className="w-full text-left text-sm" data-testid="storage-table">
          <thead className="label bg-coal text-paper/45">
            <tr>
              {(['name', 'category', 'purpose', 'duration', 'type'] as const).map((k) => (
                <th key={k} className="px-4 py-3 font-normal">
                  {tb.cols[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {STORAGE_ITEMS.map((it) => (
              <tr key={it.key} className="align-top text-paper/70">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-[0.82rem] text-paper">{it.key}</td>
                <td className="px-4 py-3">{tb.categoryNames[it.category]}</td>
                <td className="px-4 py-3">{tb.rows[it.key].purpose}</td>
                <td className="px-4 py-3">{tb.rows[it.key].duration}</td>
                <td className="whitespace-nowrap px-4 py-3 text-paper/50">{it.type}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-paper/50">{tb.noneOptional}</p>
    </div>
  )
}
