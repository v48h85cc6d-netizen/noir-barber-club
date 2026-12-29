import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { barbers } from '../data/content'
import { ReviewDialog } from './ReviewDialog'

type BarberKey = (typeof barbers)[number]['id']
interface Ctx {
  /** barber shown in the reviews section */
  selected: BarberKey
  select: (id: BarberKey) => void
  /** open the "write a review" form for a barber */
  write: (id: BarberKey) => void
}
const ReviewCtx = createContext<Ctx | null>(null)

export function ReviewProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<BarberKey>(barbers[0].id)
  const [writing, setWriting] = useState<{ id: BarberKey; nonce: number } | null>(null)
  const write = useCallback((id: BarberKey) => setWriting({ id, nonce: Date.now() }), [])
  const value = useMemo(() => ({ selected, select: setSelected, write }), [selected, write])
  return (
    <ReviewCtx.Provider value={value}>
      {children}
      <ReviewDialog
        key={writing?.nonce ?? 0}
        barberId={writing?.id ?? null}
        onClose={() => setWriting(null)}
        onSwitch={(id) => {
          setSelected(id as BarberKey)
          write(id as BarberKey)
        }}
      />
    </ReviewCtx.Provider>
  )
}

export function useReviews() {
  const c = useContext(ReviewCtx)
  if (!c) throw new Error('useReviews must be used inside ReviewProvider')
  return c
}
