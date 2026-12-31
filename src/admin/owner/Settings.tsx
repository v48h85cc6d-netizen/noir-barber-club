import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { LanguageSegmented } from '../../components/LanguageSwitcher'
import { useStore } from '../data/store'
import { isLive } from '../../lib/supabase'
import { useAdminT } from '../i18n'
import { Btn, Card, Field, PageHeader, inputCls, useAct } from '../ui'

/** Booking rules, language, permissions summary, demo data and the activity log. */
export function Settings() {
  const { t, fmt } = useAdminT()
  const { data, updateSettings, resetDemo } = useStore()
  const act = useAct()
  const [s, setS] = useState({ ...data.settings })
  const num = (v: string) => Number(v.replace(/\D/g, '').slice(0, 3)) || 0

  return (
    <div>
      <PageHeader title={<b>{t.settings.title}</b>} intro={t.settings.intro} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={t.settings.policy}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              act(updateSettings(s))
            }}
          >
            <Field label={t.settings.windowDays}>
              <input inputMode="numeric" value={s.bookingWindowDays} onChange={(e) => setS({ ...s, bookingWindowDays: num(e.target.value) })} className={`${inputCls} w-32`} />
            </Field>
            <Field label={t.settings.cancelHours} hint={t.settings.cancelHoursHint}>
              <input inputMode="numeric" value={s.cancellationHours} onChange={(e) => setS({ ...s, cancellationHours: num(e.target.value) })} className={`${inputCls} w-32`} />
            </Field>
            <Field label={t.settings.buffer}>
              <input inputMode="numeric" value={s.bufferMinutes} onChange={(e) => setS({ ...s, bufferMinutes: num(e.target.value) })} className={`${inputCls} w-32`} />
            </Field>
            <Btn type="submit" tone="primary">
              {t.common.save}
            </Btn>
          </form>
        </Card>

        <div className="space-y-4">
          <Card title={t.settings.language}>
            <LanguageSegmented />
          </Card>
          <Card title={t.settings.privacy}>
            <ul className="space-y-2.5 text-sm text-paper/75">
              {t.settings.privacyItems.map((x) => (
                <li key={x} className="flex gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#8a6a33]" strokeWidth={1.5} /> {x}
                </li>
              ))}
            </ul>
          </Card>
          {!isLive && (
          <Card title={t.settings.demo}>
            <p className="mb-4 text-sm text-paper/60">{t.settings.demoIntro}</p>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => window.confirm(t.settings.resetConfirm) && act(resetDemo(false), t.settings.resetDone)}>{t.settings.reset}</Btn>
              <Btn tone="danger" onClick={() => window.confirm(t.settings.emptyConfirm) && act(resetDemo(true), t.settings.resetDone)}>
                {t.settings.empty}
              </Btn>
            </div>
          </Card>
          )}
        </div>

        <Card title={t.settings.audit} className="xl:col-span-2">
          {data.audit.length === 0 ? (
            <p className="text-sm text-paper/50">{t.settings.auditEmpty}</p>
          ) : (
            <ul className="cc-scroll max-h-[420px] divide-y divide-paper/[0.06] overflow-y-auto text-sm">
              {[...data.audit]
                .reverse()
                .slice(0, 150)
                .map((e) => (
                  <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
                    <span className="w-32 shrink-0 tabular-nums text-paper/50">
                      {fmt.date(new Date(e.at), { day: 'numeric', month: 'short' })} {new Date(e.at).toTimeString().slice(0, 5)}
                    </span>
                    <span className="font-medium">{e.actor}</span>
                    <span className="font-mono text-xs text-paper/55">{e.action}</span>
                    <span className="min-w-0 truncate text-paper/65">{e.target}</span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
