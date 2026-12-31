import { barbers as siteBarbers, services as siteServices } from '../data/content'
import { activeBarbers, isBookable } from '../demo/bookings'
import { useDb } from '../demo/db'
import { useI18n } from '../i18n'
import { isLive } from '../lib/supabase'
import { useLiveCatalog } from '../supabase/public'

/**
 * What the website shows and books right now: the active barbers and
 * services from the (demo) database — with the prices, durations and on/off
 * switches Yusuf set in the dashboard — dressed with the website's photos.
 */
export function useCatalog() {
  const db = useDb()
  const live = useLiveCatalog()
  const { t } = useI18n()
  const people = t.barbers.people as Record<string, { specialty: string } | undefined>
  if (isLive) {
    // the database's active barbers, prices, durations and on/off switches; the website's texts until it has answered
    const barbers = (live?.barbers ?? siteBarbers.map((b) => ({ id: b.id, name: b.name, years: b.years, specialty: '' }))).map((b) => {
      const site = siteBarbers.find((x) => x.id === b.id)
      return { id: b.id, name: b.name, image: site?.image ?? '', years: b.years, specialty: b.specialty || people[b.id]?.specialty || '' }
    })
    const services = siteServices
      .map((s) => ({ s, r: live ? live.services.find((x) => x.id === s.id) : { duration: s.duration, price: s.price, active: true } }))
      .filter((x) => x.r?.active)
      .map(({ s, r }) => ({ ...s, price: r!.price, duration: r!.duration, bookable: live ? typeof r!.duration === 'number' && r!.duration > 0 : false }))
    return { db, barbers, services, ready: !!live }
  }
  const barbers = activeBarbers(db).map((b) => {
    const site = siteBarbers.find((x) => x.id === b.id)
    return { id: b.id, name: b.name, image: b.image || site?.image || '', years: b.years, specialty: b.specialty || people[b.id]?.specialty || '' }
  })
  const services = siteServices
    .map((s) => ({ s, r: db.services.find((x) => x.id === s.id) }))
    .filter((x) => x.r?.active)
    .map(({ s, r }) => ({ ...s, price: r!.price, duration: r!.duration, bookable: isBookable(r!) }))
  return { db, barbers, services, ready: true }
}

export type CatalogBarber = ReturnType<typeof useCatalog>['barbers'][number]
export type CatalogService = ReturnType<typeof useCatalog>['services'][number]
