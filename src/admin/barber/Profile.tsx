import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { LanguageSegmented } from '../../components/LanguageSwitcher'
import { useStore } from '../data/store'
import type { BarberRecord } from '../data/types'
import { useAdminT } from '../i18n'
import { BarberAvatar, Btn, Card, Field, inputCls, useAct } from '../ui'

/** Own profile text, phone and language. */
export function Profile({ me, onSignOut }: { me: BarberRecord; onSignOut: () => void }) {
  const { t, person } = useAdminT()
  const { updateProfile } = useStore()
  const act = useAct()
  const [f, setF] = useState({ bio: person(me).bio, specialty: person(me).specialty, phone: me.phone })
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <BarberAvatar image={me.image} name={me.name} size={80} />
        <div>
          <h1 className="text-2xl font-semibold [font-stretch:115%]">{me.name}</h1>
          <div className="label mt-1 text-paper/45">{person(me).role}</div>
        </div>
      </div>
      <Card title={t.nav.profile}>
        <p className="mb-5 text-sm text-paper/55">{t.bApp.profileIntro}</p>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            act(updateProfile(me.id, f), t.bApp.saved)
          }}
        >
          <Field label={t.barbers.specialty}>
            <input value={f.specialty} maxLength={60} onChange={(e) => setF({ ...f, specialty: e.target.value })} className={inputCls} />
          </Field>
          <Field label={t.barbers.bio}>
            <textarea rows={3} value={f.bio} maxLength={240} onChange={(e) => setF({ ...f, bio: e.target.value })} className={`${inputCls} resize-none`} />
          </Field>
          <Field label={t.barbers.phone}>
            <input type="tel" value={f.phone} maxLength={22} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} />
          </Field>
          <Btn type="submit" tone="gold" size="lg" className="w-full">
            {t.common.save}
          </Btn>
        </form>
      </Card>
      <Card title={t.common.language}>
        <LanguageSegmented size="lg" />
      </Card>
      <Btn onClick={onSignOut} size="lg" className="w-full">
        <LogOut className="size-4" /> {t.common.signOut}
      </Btn>
    </div>
  )
}
