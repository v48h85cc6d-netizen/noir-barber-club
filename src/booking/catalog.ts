import { barbers as siteBarbers, services as siteServices } from '../data/content'
import { activeBarbers, isBookable } from '../demo/bookings'
import { useDb } from '../demo/db'
import { useI18n } from '../i18n'

/**
 * What the website shows and books right now: the active barbers and
 * services from the (demo) database — with the prices, durations and on/off
 * switches Yusuf set in the dashboard — dressed with the website's photos.
 */
export function useCatalog() {
  const db = useDb()
  const { t } = useI18n()
  const people = t.barbers.people as Record<string, { specialty: string } | undefined>
  const barbers = activeBarbers(db).map((b) => {
    const site = siteBarbers.find((x) => x.id === b.id)
    return { id: b.id, name: b.name, image: b.image || site?.image || '', years: b.years, specialty: b.specialty || people[b.id]?.specialty || '' }
  })
  const services = siteServices
    .map((s) => ({ s, r: db.services.find((x) => x.id === s.id) }))
    .filter((x) => x.r?.active)
    .map(({ s, r }) => ({ ...s, price: r!.price, duration: r!.duration, bookable: isBookable(r!) }))
  return { db, barbers, services }
}

export type CatalogBarber = ReturnType<typeof useCatalog>['barbers'][number]
export type CatalogService = ReturnType<typeof useCatalog>['services'][number]
