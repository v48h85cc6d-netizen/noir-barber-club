import { useState } from 'react'
import { useStore } from '../data/store'
import type { Period } from '../data/select'
import { useAdminT } from '../i18n'
import { Segmented } from '../ui'
import { DayPicker } from '../appointments'
import { FinanceReport } from '../owner/Finances'

/**
 * Besir's own revenue. The data passed in is already scoped to his own
 * appointments by the store (scopeForBarber), so Yusuf's revenue and the
 * shop total are not on this screen at all — not merely hidden.
 */
export function Earnings() {
  const { t } = useAdminT()
  const { data } = useStore()
  const [period, setPeriod] = useState<Period>('day')
  const [date, setDate] = useState(() => new Date())
  return (
    <div className="space-y-5">
      <div>
        <h1 className="display text-[clamp(1.9rem,6vw,2.6rem)]">
          <b>{t.nav.earnings}</b>
        </h1>
        <p className="mt-2 text-sm text-paper/55">{t.bApp.earningsIntro}</p>
      </div>
      <Segmented
        size="md"
        value={period}
        label={t.nav.earnings}
        onChange={setPeriod}
        options={[
          { id: 'day', label: t.common.day },
          { id: 'week', label: t.common.week },
          { id: 'month', label: t.common.month },
        ]}
      />
      <DayPicker date={date} onChange={setDate} period={period} />
      <FinanceReport data={data} period={period} date={date} showBarbers={false} />
    </div>
  )
}
