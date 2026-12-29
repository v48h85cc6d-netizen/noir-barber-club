/**
 * All business details live here. The address, phone, email, rating and
 * socials are PLACEHOLDERS carried over from the template — replace them with
 * Yusuf Barber's real details before going live.
 */
export const site = {
  name: 'Yusuf Barber',
  short: 'YUSUF',
  established: 2016,
  currency: 'MKD',
  /**
   * While true, the site shows small "sample" labels on ratings and reviews
   * and a demo-content note in the footer. Set to false once every value in
   * this file and in content.ts is real.
   */
  demoContent: true,
  rating: { score: 4.9, count: 1240, source: 'Google' },
  phone: '+31 20 123 4567',
  phoneHref: 'tel:+31201234567',
  email: 'halidijakup@icloud.com',
  address: {
    street: 'Kerkstraat 118',
    city: '1017 GP Amsterdam',
    country: 'Netherlands',
    mapQuery: 'Kerkstraat 118, Amsterdam',
    /** Nearest public transport stop, used on the map card (placeholder) */
    transitStop: 'Prinsengracht',
  },
  socials: [
    { label: 'Instagram', href: 'https://instagram.com/' },
    { label: 'TikTok', href: 'https://tiktok.com/' },
    { label: 'Google', href: 'https://maps.google.com/?q=Kerkstraat+118+Amsterdam' },
  ],
} as const

/** Shop hours. 0 = Sunday … 6 = Saturday. `null` = closed. Times are 24h "HH:MM". */
export const hours: Record<number, { open: string; close: string } | null> = {
  0: null,
  1: { open: '09:00', close: '20:00' },
  2: { open: '09:00', close: '20:00' },
  3: { open: '09:00', close: '20:00' },
  4: { open: '09:00', close: '20:00' },
  5: { open: '09:00', close: '20:00' },
  6: { open: '09:00', close: '20:00' },
}

/** Section anchors in nav order; labels come from the dictionaries (nav.links). */
export const navLinks = [
  { key: 'club', href: '#club' },
  { key: 'barbers', href: '#barbers' },
  { key: 'services', href: '#services' },
  { key: 'gallery', href: '#gallery' },
  { key: 'reviews', href: '#reviews' },
  { key: 'visit', href: '#visit' },
] as const

/** Prices are whole Macedonian denars. Pass the active language's number formatter for thousands separators. */
export const formatPrice = (n: number, num: (n: number) => string = String) => `${num(n)} ${site.currency}`
