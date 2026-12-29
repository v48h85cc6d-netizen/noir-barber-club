import { site } from '../data/site'
import { useI18n } from '../i18n'

/**
 * The shop's location as text: the confirmed address when one is set in
 * site.ts, otherwise "Open in Apple Maps". Either way it links to the
 * official Apple Maps location.
 */
export function LocationLink({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  return (
    <a href={site.location.mapsUrl} target="_blank" rel="noreferrer" className={`underline-offset-4 hover:underline ${className}`} data-testid="location-link">
      {site.location.address ?? t.visit.tapMap}
    </a>
  )
}
