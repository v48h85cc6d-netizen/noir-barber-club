import { useI18n } from '../../i18n'
import en, { type AdminDict } from './en'
import de from './de'
import sq from './sq'
import mk from './mk'
import tr from './tr'

const dicts = { en, de, sq, mk, tr } as const

/** Dashboard copy for the active language, plus the shared formatters and the website copy (service names etc.). */
export function useAdminT() {
  const i = useI18n()
  const t: AdminDict = dicts[i.locale]
  /** Whole denars: "1.250 MKD" in the active language's number format. */
  const money = (n: number) => i.fmt.price(n)
  const serviceName = (id: string) => (i.t.services.items as Record<string, { name: string } | undefined>)[id]?.name ?? id
  /** Role and specialty of a barber: the owner's entries, else the website copy. */
  const person = (b: { id: string; specialty: string; bio: string }) => {
    const p = (i.t.barbers.people as Record<string, { role: string; specialty: string; bio: string } | undefined>)[b.id]
    return { role: p?.role ?? t.common.barber, specialty: b.specialty || p?.specialty || '', bio: b.bio || p?.bio || '' }
  }
  return { ...i, t, pub: i.t, money, person, serviceName }
}

export type { AdminDict }
