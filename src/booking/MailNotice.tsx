import { useState } from 'react'
import { AlertCircle, Loader2, Mail, MailCheck, RotateCw } from 'lucide-react'
import { useI18n } from '../i18n'
import { useDb } from '../demo/db'
import { sendConfirmation, type MailOutcome } from './mail'

/**
 * Confirmation-email status for one booking, with a resend button.
 * Shows only what the server function reported — never "sent" unless the
 * email provider accepted the email.
 */
export function MailNotice({ apptId, code, className = '' }: { apptId: string; code?: string; className?: string }) {
  const { t } = useI18n()
  const m = t.mail
  const db = useDb()
  const appt = db.appointments.find((a) => a.id === apptId)
  const to = db.clients.find((c) => c.id === appt?.clientId)?.email
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState<MailOutcome | null>(null)
  if (!appt || !to) return null
  const mail = appt.mail

  const resend = async () => {
    setBusy(true)
    setLast(await sendConfirmation(apptId, code, { resend: (mail?.sent ?? 0) > 0 }))
    setBusy(false)
  }

  const sending = busy || mail?.status === 'sending'
  const state = sending ? 'sending' : (mail?.status ?? 'sending')
  const tone = state === 'sent' ? 'border-[#7fcfa6]/40 bg-[#7fcfa6]/[0.07]' : state === 'sending' ? 'border-line bg-ash/30' : 'border-[#f0b2a9]/40 bg-[#f0b2a9]/[0.06]'

  let text: string
  if (sending) text = m.sending
  else if (last?.kind === 'cooldown') text = m.cooldown(last.retryAfter)
  else if (last?.kind === 'rate_limited') text = m.rateLimited
  else if (last?.kind === 'sent' && (mail?.sent ?? 0) > 1) text = m.resent(to)
  else if (state === 'sent') text = last?.kind === 'already_sent' ? m.already(to) : m.sent(to)
  else if (state === 'not_configured') text = m.notConfigured
  else text = m.failed

  const Icon = sending ? Loader2 : state === 'sent' ? MailCheck : state === 'not_configured' ? Mail : AlertCircle
  return (
    <div className={`rounded-xl border p-4 text-sm ${tone} ${className}`} role="status" aria-live="polite" data-testid="mail-status" data-state={state}>
      <div className="flex items-start gap-3">
        <Icon className={`mt-0.5 size-4 shrink-0 ${sending ? 'animate-spin' : ''}`} strokeWidth={1.6} />
        <div className="min-w-0 flex-1">
          <p className="leading-relaxed text-paper/85 [overflow-wrap:anywhere]">{text}</p>
          {state === 'sent' && !sending && <p className="mt-1 text-xs text-paper/50">{m.checkSpam}</p>}
          {!sending && state !== 'not_configured' && (
            <button
              type="button"
              onClick={resend}
              className="mt-3 inline-flex h-9 items-center gap-2 rounded-full border border-paper/30 px-4 text-xs font-medium hover:border-paper"
              data-testid="mail-resend"
            >
              <RotateCw className="size-3.5" strokeWidth={1.6} /> {m.resend}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
