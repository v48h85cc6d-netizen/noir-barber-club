/**
 * Booking confirmation email: one template, five languages.
 * Service names come from the website dictionaries so the email always uses
 * the same wording as the booking panel. Everything a customer typed is
 * HTML-escaped; the layout is table-based for email clients.
 */
import en from '../../src/i18n/en'
import de from '../../src/i18n/de'
import sq from '../../src/i18n/sq'
import mk from '../../src/i18n/mk'
import tr from '../../src/i18n/tr'
import { site } from '../../src/data/site'

export const MAIL_LANGS = ['sq', 'mk', 'tr', 'en', 'de'] as const
export type MailLang = (typeof MAIL_LANGS)[number]

const intlTag: Record<MailLang, string> = { en: 'en-GB', de: 'de-DE', sq: 'sq-AL', mk: 'mk-MK', tr: 'tr-TR' }
const siteDicts = { en, de, sq, mk, tr }

interface Copy {
  subject: string
  preheader: (ref: string, date: string, time: string) => string
  hello: (name: string) => string
  welcome: string
  thanks: string
  lookForward: string
  details: string
  labels: { ref: string; name: string; date: string; time: string; barber: string; services: string; duration: string; total: string; location: string }
  min: (n: number) => string
  cash: string
  manage: string
  manageNote: string
  map: string
  closing: string
  seeYou: string
  footer: string
}

const COPY: Record<MailLang, Copy> = {
  en: {
    subject: 'Your Booking Is Confirmed — YUSUF BARBER',
    preheader: (r, d, t) => `Booking ${r} · ${d}, ${t}`,
    hello: (n) => `Hello ${n},`,
    welcome: 'Welcome to YUSUF BARBER!',
    thanks: 'Thank you for choosing us. Your appointment has been successfully confirmed.',
    lookForward: 'We look forward to welcoming you.',
    details: 'Your booking details',
    labels: { ref: 'Booking reference', name: 'Name', date: 'Date', time: 'Time', barber: 'Barber', services: 'Services', duration: 'Total duration', total: 'Total price', location: 'Location' },
    min: (n) => `${n} min`,
    cash: 'Payment in cash at the shop.',
    manage: 'View or manage booking',
    manageNote: 'Keep your booking reference. You can view or cancel your appointment online until it starts.',
    map: 'Open in Apple Maps',
    closing: 'Thank you for choosing YUSUF BARBER.',
    seeYou: 'See you soon!',
    footer: 'You are receiving this email because an appointment was booked at YUSUF BARBER with this address.',
  },
  de: {
    subject: 'Deine Buchung ist bestätigt — YUSUF BARBER',
    preheader: (r, d, t) => `Buchung ${r} · ${d}, ${t}`,
    hello: (n) => `Hallo ${n},`,
    welcome: 'Willkommen bei YUSUF BARBER!',
    thanks: 'Danke, dass du dich für uns entschieden hast. Dein Termin wurde erfolgreich bestätigt.',
    lookForward: 'Wir freuen uns auf deinen Besuch.',
    details: 'Deine Buchungsdetails',
    labels: { ref: 'Buchungsnummer', name: 'Name', date: 'Datum', time: 'Uhrzeit', barber: 'Barbier', services: 'Leistungen', duration: 'Gesamtdauer', total: 'Gesamtpreis', location: 'Adresse' },
    min: (n) => `${n} Min.`,
    cash: 'Bezahlung bar im Laden.',
    manage: 'Buchung ansehen oder verwalten',
    manageNote: 'Bewahre deine Buchungsnummer auf. Du kannst deinen Termin bis zum Beginn online ansehen oder stornieren.',
    map: 'In Apple Karten öffnen',
    closing: 'Danke, dass du dich für YUSUF BARBER entschieden hast.',
    seeYou: 'Bis bald!',
    footer: 'Du erhältst diese E-Mail, weil mit dieser Adresse ein Termin bei YUSUF BARBER gebucht wurde.',
  },
  sq: {
    subject: 'Rezervimi yt u konfirmua — YUSUF BARBER',
    preheader: (r, d, t) => `Rezervimi ${r} · ${d}, ${t}`,
    hello: (n) => `Përshëndetje ${n},`,
    welcome: 'Mirë se vjen te YUSUF BARBER!',
    thanks: 'Faleminderit që na zgjodhe. Termini yt u konfirmua me sukses.',
    lookForward: 'Mezi presim të të mirëpresim.',
    details: 'Detajet e rezervimit',
    labels: { ref: 'Numri i rezervimit', name: 'Emri', date: 'Data', time: 'Ora', barber: 'Berberi', services: 'Shërbimet', duration: 'Kohëzgjatja totale', total: 'Çmimi total', location: 'Adresa' },
    min: (n) => `${n} min`,
    cash: 'Pagesa bëhet me para në dorë në lokal.',
    manage: 'Shiko ose menaxho rezervimin',
    manageNote: 'Ruaje numrin e rezervimit. Mund ta shikosh ose ta anulosh terminin online deri sa të fillojë.',
    map: 'Hape në Apple Maps',
    closing: 'Faleminderit që zgjodhe YUSUF BARBER.',
    seeYou: 'Shihemi së shpejti!',
    footer: 'E merr këtë email sepse me këtë adresë u rezervua një termin te YUSUF BARBER.',
  },
  mk: {
    subject: 'Твојата резервација е потврдена — YUSUF BARBER',
    preheader: (r, d, t) => `Резервација ${r} · ${d}, ${t}`,
    hello: (n) => `Здраво ${n},`,
    welcome: 'Добредојде во YUSUF BARBER!',
    thanks: 'Ти благодариме што нè избра. Твојот термин е успешно потврден.',
    lookForward: 'Со задоволство те очекуваме.',
    details: 'Детали за резервацијата',
    labels: { ref: 'Број на резервација', name: 'Име', date: 'Датум', time: 'Час', barber: 'Бербер', services: 'Услуги', duration: 'Вкупно времетраење', total: 'Вкупна цена', location: 'Адреса' },
    min: (n) => `${n} мин`,
    cash: 'Плаќање во готово во салонот.',
    manage: 'Види или управувај со резервацијата',
    manageNote: 'Зачувај го бројот на резервацијата. Можеш да го видиш или откажеш терминот онлајн до неговиот почеток.',
    map: 'Отвори во Apple Maps',
    closing: 'Ти благодариме што го избра YUSUF BARBER.',
    seeYou: 'Се гледаме наскоро!',
    footer: 'Ја добиваш оваа е-порака бидејќи со оваа адреса е закажан термин во YUSUF BARBER.',
  },
  tr: {
    subject: 'Randevun onaylandı — YUSUF BARBER',
    preheader: (r, d, t) => `Randevu ${r} · ${d}, ${t}`,
    hello: (n) => `Merhaba ${n},`,
    welcome: 'YUSUF BARBER’a hoş geldin!',
    thanks: 'Bizi seçtiğin için teşekkür ederiz. Randevun başarıyla onaylandı.',
    lookForward: 'Seni ağırlamayı dört gözle bekliyoruz.',
    details: 'Randevu bilgilerin',
    labels: { ref: 'Randevu numarası', name: 'Ad Soyad', date: 'Tarih', time: 'Saat', barber: 'Berber', services: 'Hizmetler', duration: 'Toplam süre', total: 'Toplam fiyat', location: 'Adres' },
    min: (n) => `${n} dk`,
    cash: 'Ödeme dükkânda nakit yapılır.',
    manage: 'Randevunu görüntüle veya yönet',
    manageNote: 'Randevu numaranı sakla. Randevunu başlayana kadar online görüntüleyebilir veya iptal edebilirsin.',
    map: 'Apple Haritalar’da aç',
    closing: 'YUSUF BARBER’ı seçtiğin için teşekkürler.',
    seeYou: 'Görüşmek üzere!',
    footer: 'Bu e-postayı, bu adresle YUSUF BARBER’da randevu alındığı için alıyorsun.',
  },
}

export interface ConfirmationData {
  lang: MailLang
  ref: string
  firstName: string
  lastName: string
  barber: string
  /** yyyy-mm-dd, HH:MM (shop local time) */
  date: string
  time: string
  duration: number
  price: number
  items: { id: string; price: number; duration: number }[]
  manageUrl: string
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function serviceName(lang: MailLang, id: string) {
  const items = siteDicts[lang].services.items as Record<string, { name: string }>
  return items[id]?.name ?? id
}

const endTime = (time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number)
  const t = h * 60 + m + minutes
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

export function renderConfirmation(d: ConfirmationData): { subject: string; html: string; text: string } {
  const c = COPY[d.lang]
  const tag = intlTag[d.lang]
  const [y, mo, da] = d.date.split('-').map(Number)
  const dateLabel = new Intl.DateTimeFormat(tag, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, mo - 1, da)))
  const timeLabel = `${d.time}–${endTime(d.time, d.duration)}`
  const money = (n: number) => `${new Intl.NumberFormat(tag).format(n)} MKD`
  const fullName = `${d.firstName} ${d.lastName}`
  // official location (src/data/site.ts): the exact Apple Maps link; the address only once confirmed
  const address = site.location.address
  const mapUrl = site.location.mapsUrl
  const services = d.items.map((i) => ({ name: serviceName(d.lang, i.id), price: money(i.price), duration: c.min(i.duration) }))

  const row = (label: string, value: string) =>
    `<tr><td style="padding:12px 0;border-bottom:1px solid #e4e2dd;font:12px/1.4 Menlo,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:#8b8a86;vertical-align:top;width:42%">${esc(label)}</td><td style="padding:12px 0;border-bottom:1px solid #e4e2dd;font:15px/1.45 Helvetica,Arial,sans-serif;color:#0a0a0b;vertical-align:top">${value}</td></tr>`

  const serviceRows = services
    .map((s) => `<div style="padding:2px 0">${esc(s.name)} <span style="color:#8b8a86">· ${esc(s.duration)} · ${esc(s.price)}</span></div>`)
    .join('')

  const html = `<!doctype html>
<html lang="${d.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#ebeae7">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader(d.ref, dateLabel, d.time))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ebeae7"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
  <tr><td style="background:#0a0a0b;border-radius:20px 20px 0 0;padding:34px 36px 30px">
    <div style="font:900 34px/1 'Arial Black',Helvetica,Arial,sans-serif;letter-spacing:.02em;color:#ebeae7">YUSUF<span style="font-size:13px;vertical-align:top">&reg;</span></div>
    <div style="margin-top:10px;font:12px/1 Menlo,Consolas,monospace;letter-spacing:.32em;color:#8b8a86">BARBER</div>
  </td></tr>
  <tr><td style="background:#ffffff;padding:36px 36px 8px">
    <p style="margin:0 0 6px;font:15px/1.5 Helvetica,Arial,sans-serif;color:#0a0a0b">${esc(c.hello(d.firstName))}</p>
    <h1 style="margin:0 0 18px;font:800 26px/1.2 Helvetica,Arial,sans-serif;color:#0a0a0b">${esc(c.welcome)}</h1>
    <p style="margin:0 0 10px;font:15px/1.6 Helvetica,Arial,sans-serif;color:#3a3a3c">${esc(c.thanks)}</p>
    <p style="margin:0 0 26px;font:15px/1.6 Helvetica,Arial,sans-serif;color:#3a3a3c">${esc(c.lookForward)}</p>
    <div style="background:#0a0a0b;border-radius:14px;padding:18px 20px;margin-bottom:26px">
      <div style="font:11px/1 Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#8b8a86">${esc(c.labels.ref)}</div>
      <div style="margin-top:8px;font:700 24px/1 Menlo,Consolas,monospace;letter-spacing:.08em;color:#ebeae7">${esc(d.ref)}</div>
    </div>
    <div style="font:11px/1 Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#0a0a0b;margin-bottom:4px">${esc(c.details)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${row(c.labels.name, esc(fullName))}
      ${row(c.labels.date, esc(dateLabel))}
      ${row(c.labels.time, esc(timeLabel))}
      ${row(c.labels.barber, esc(d.barber))}
      ${row(c.labels.services, serviceRows)}
      ${row(c.labels.duration, esc(c.min(d.duration)))}
      ${row(c.labels.total, `<b>${esc(money(d.price))}</b><div style="font-size:13px;color:#8b8a86">${esc(c.cash)}</div>`)}
      ${row(c.labels.location, `${address ? `${esc(address)}<div>` : '<div>'}<a href="${esc(mapUrl)}" style="font-size:13px;color:#0a0a0b">${esc(c.map)}</a></div>`)}
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:30px 0 14px"><tr><td style="background:#0a0a0b;border-radius:999px">
      <a href="${esc(d.manageUrl)}" style="display:inline-block;padding:15px 28px;font:600 15px/1 Helvetica,Arial,sans-serif;color:#ebeae7;text-decoration:none">${esc(c.manage)} &rarr;</a>
    </td></tr></table>
    <p style="margin:0 0 28px;font:13px/1.55 Helvetica,Arial,sans-serif;color:#8b8a86">${esc(c.manageNote)}</p>
    <p style="margin:0 0 4px;font:15px/1.6 Helvetica,Arial,sans-serif;color:#3a3a3c">${esc(c.closing)}</p>
    <p style="margin:0 0 32px;font:700 15px/1.6 Helvetica,Arial,sans-serif;color:#0a0a0b">${esc(c.seeYou)}</p>
  </td></tr>
  <tr><td style="background:#121214;border-radius:0 0 20px 20px;padding:22px 36px">
    <div style="font:12px/1.6 Helvetica,Arial,sans-serif;color:#8b8a86">YUSUF BARBER · ${address ? `${esc(address)} · ` : ''}<a href="${esc(mapUrl)}" style="color:#8b8a86">${esc(c.map)}</a></div>
    <div style="margin-top:6px;font:11px/1.6 Helvetica,Arial,sans-serif;color:#5d5c59">${esc(c.footer)}</div>
  </td></tr>
</table>
</td></tr></table>
</body></html>`

  const text = [
    c.hello(d.firstName),
    '',
    c.welcome,
    '',
    c.thanks,
    c.lookForward,
    '',
    `${c.details}:`,
    `${c.labels.ref}: ${d.ref}`,
    `${c.labels.name}: ${fullName}`,
    `${c.labels.date}: ${dateLabel}`,
    `${c.labels.time}: ${timeLabel}`,
    `${c.labels.barber}: ${d.barber}`,
    `${c.labels.services}: ${services.map((s) => `${s.name} (${s.duration}, ${s.price})`).join(', ')}`,
    `${c.labels.duration}: ${c.min(d.duration)}`,
    `${c.labels.total}: ${money(d.price)} — ${c.cash}`,
    `${c.labels.location}: ${address ? `${address} — ` : ''}${mapUrl}`,
    '',
    `${c.manage}: ${d.manageUrl}`,
    c.manageNote,
    '',
    c.closing,
    c.seeYou,
  ].join('\n')

  return { subject: c.subject, html, text }
}
