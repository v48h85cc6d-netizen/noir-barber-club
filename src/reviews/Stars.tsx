import { useRef } from 'react'
import { Star } from 'lucide-react'

/** Read-only stars; fractional averages fill the last star partly. */
export function StarRow({ value, size = 'size-3.5', className = '', label }: { value: number; size?: string; className?: string; label?: string }) {
  return (
    <span className={`inline-flex gap-0.5 ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {Array.from({ length: 5 }).map((_, i) => {
        const fill = Math.max(0, Math.min(1, value - i))
        return (
          <span key={i} className={`relative inline-block ${size}`}>
            <Star className={`absolute inset-0 ${size} opacity-25`} strokeWidth={1.5} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className={`${size} fill-current`} strokeWidth={1.5} />
            </span>
          </span>
        )
      })}
    </span>
  )
}

/**
 * Star picker: a radio group (arrow keys move, Space/Enter or a tap selects).
 * Large touch targets; the chosen value is announced.
 */
export function StarInput({ value, onChange, label, valueText, size = 'lg', invalid, testId }: { value: number; onChange: (n: number) => void; label: string; valueText: (n: number) => string; size?: 'lg' | 'sm'; invalid?: boolean; testId?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const box = size === 'lg' ? 'size-12' : 'size-10'
  const icon = size === 'lg' ? 'size-8' : 'size-6'
  const move = (n: number) => {
    const v = Math.max(1, Math.min(5, n))
    onChange(v)
    refs.current[v - 1]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={invalid || undefined} className="-ml-1.5 flex" data-testid={testId}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= value
        return (
          <button
            key={n}
            ref={(el) => {
              refs.current[n - 1] = el
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={valueText(n)}
            tabIndex={value === n || (value === 0 && n === 1) ? 0 : -1}
            onClick={() => onChange(n)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') (e.preventDefault(), move((value || 0) + 1))
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') (e.preventDefault(), move((value || 2) - 1))
            }}
            className={`group grid ${box} place-items-center rounded-full transition-transform duration-200 hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current`}
          >
            <Star className={`${icon} transition-colors duration-200 ${on ? 'fill-[#c9a046] text-[#c9a046]' : invalid ? 'text-[#d96c5f]' : 'text-current opacity-30'}`} strokeWidth={1.4} />
          </button>
        )
      })}
    </div>
  )
}
