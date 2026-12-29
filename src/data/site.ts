/**
 * All business details live here. The location is the official Apple Maps
 * link. The phone number is still a PLACEHOLDER carried over from the template — replace them with Yusuf
 * Barber's real details before going live. The social profiles are real.
 * Ratings are not set here: they come from approved, verified reviews.
 */
export const site = {
  name: 'Yusuf Barber',
  short: 'YUSUF',
  established: 2016,
  currency: 'MKD',
  /**
   * While true, the footer shows a demo-content note. Set to false once every value in
   * this file and in content.ts is real.
   */
  demoContent: true,
  phone: '+31 20 123 4567',
  phoneHref: 'tel:+31201234567',
  email: 'halidijakup@icloud.com',
  /**
   * THE official business location — the only place it is defined. The website
   * (Find us, footer, menu), the booking confirmation e-mail and every directions
   * link use these values.
   * `mapsUrl` is the exact Apple Maps link supplied by Yusuf Barber.
   * `address` is null on purpose: the street address could not be verified from
   * that link, so no address is shown — only a working "Open in Apple Maps" link.
   * Set it to the exact postal address once it is confirmed (it will then be
   * shown everywhere automatically).
   */
  location: {
    mapsUrl: 'https://maps.apple/p/br4HFrJd80pVoX',
    address: null as string | null,
  },
  /** Official profiles (exact URLs from Yusuf Barber). */
  socials: [
    { id: 'instagram', label: 'Instagram', handle: '@_yusuff.hair_stylist', href: 'https://www.instagram.com/_yusuff.hair_stylist?bqrl=MXAwbTNrenhtbXZwbA==' },
    { id: 'tiktok', label: 'TikTok', handle: '@yusufhairstyle.b', href: 'https://www.tiktok.com/@yusufhairstyle.b?_r=1&_t=ZS-9CdLBvvUBw9' },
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
