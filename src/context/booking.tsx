import { createContext, useCallback, useContext, useMemo, useReducer, useState, type ReactNode } from 'react'
import { validateDetails, type Person } from '../demo/bookings'

/** Details → services → barber → date & time → summary. */
export const STEPS = ['details', 'services', 'barber', 'datetime', 'review'] as const
export type StepIndex = 0 | 1 | 2 | 3 | 4

/** Set after a successful booking (internal ids; the customer never needs them). */
export interface Booked {
  id: string
  ref: string
}

export interface BookingState {
  step: StepIndex
  firstName: string
  lastName: string
  phone: string
  serviceIds: string[]
  barberId: string | null
  date: string | null // yyyy-mm-dd
  time: string | null
  notes: string
  booked: Booked | null
}

type Action =
  | { type: 'step'; step: StepIndex }
  | { type: 'details'; patch: Partial<Pick<BookingState, 'firstName' | 'lastName' | 'phone'>> }
  | { type: 'toggleService'; id: string }
  | { type: 'addService'; id: string }
  | { type: 'barber'; id: string }
  | { type: 'date'; date: string | null }
  | { type: 'time'; time: string | null }
  | { type: 'notes'; notes: string }
  | { type: 'booked'; booked: Booked }
  | { type: 'reset'; keepDetails?: boolean }

const initial: BookingState = {
  step: 0,
  firstName: '',
  lastName: '',
  phone: '',
  serviceIds: [],
  barberId: null,
  date: null,
  time: null,
  notes: '',
  booked: null,
}

function reducer(s: BookingState, a: Action): BookingState {
  switch (a.type) {
    case 'step':
      return { ...s, step: a.step }
    case 'details':
      return { ...s, ...a.patch }
    case 'toggleService': {
      const has = s.serviceIds.includes(a.id)
      // the total duration changes, so a chosen time might no longer fit
      return { ...s, serviceIds: has ? s.serviceIds.filter((x) => x !== a.id) : [...s.serviceIds, a.id], time: null, booked: null }
    }
    case 'addService':
      return s.serviceIds.includes(a.id) ? s : { ...s, serviceIds: [...s.serviceIds, a.id], time: null, booked: null }
    case 'barber':
      return { ...s, barberId: a.id, time: s.barberId === a.id ? s.time : null, booked: null }
    case 'date':
      return { ...s, date: a.date, time: s.date === a.date ? s.time : null }
    case 'time':
      return { ...s, time: a.time }
    case 'notes':
      return { ...s, notes: a.notes }
    case 'booked':
      return { ...s, booked: a.booked }
    case 'reset':
      return a.keepDetails ? { ...initial, firstName: s.firstName, lastName: s.lastName, phone: s.phone } : initial
  }
}

export const detailsComplete = (s: Pick<BookingState, 'firstName' | 'lastName' | 'phone'>) => Object.keys(validateDetails(s)).length === 0

/** First step that still needs input. */
export function firstIncomplete(s: BookingState): StepIndex {
  if (!detailsComplete(s)) return 0
  if (!s.serviceIds.length) return 1
  if (!s.barberId) return 2
  if (!s.date || !s.time) return 3
  return 4
}

interface ManageTarget {
  /** prefill (and search straight away), e.g. right after booking */
  person?: Person
  nonce: number
}

interface Ctx {
  state: BookingState
  dispatch: React.Dispatch<Action>
  /** Add a service to the selection and open the booking panel. */
  bookService: (id: string) => void
  /** Pre-select a barber and open the booking panel. */
  bookBarber: (id: string) => void
  /** Open the booking panel where the visitor left off. */
  open: () => void
  close: () => void
  isOpen: boolean
  /** "My appointments": find, view and cancel bookings with name + phone, without an account. */
  manage: ManageTarget | null
  openManage: (person?: Person) => void
  closeManage: () => void
}

const BookingContext = createContext<Ctx | null>(null)

export function BookingProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial)
  const [isOpen, setOpen] = useState(false)
  const [manage, setManage] = useState<ManageTarget | null>(null)

  const start = useCallback(
    (apply: (s: BookingState) => BookingState, actions: Action[]) => {
      const base = state.booked ? { ...initial, firstName: state.firstName, lastName: state.lastName, phone: state.phone } : state
      if (state.booked) dispatch({ type: 'reset', keepDetails: true })
      for (const a of actions) dispatch(a)
      dispatch({ type: 'step', step: firstIncomplete(apply(base)) })
      setManage(null)
      setOpen(true)
    },
    [state],
  )

  const bookService = useCallback(
    (id: string) => start((s) => ({ ...s, serviceIds: s.serviceIds.includes(id) ? s.serviceIds : [...s.serviceIds, id], time: null }), [{ type: 'addService', id }]),
    [start],
  )
  const bookBarber = useCallback((id: string) => start((s) => ({ ...s, barberId: id, time: s.barberId === id ? s.time : null }), [{ type: 'barber', id }]), [start])

  const open = useCallback(() => {
    setManage(null)
    setOpen(true)
  }, [])
  const close = useCallback(() => setOpen(false), [])
  const openManage = useCallback((person?: Person) => {
    setOpen(false)
    setManage({ person, nonce: Date.now() })
  }, [])
  const closeManage = useCallback(() => setManage(null), [])

  const value = useMemo(
    () => ({ state, dispatch, bookService, bookBarber, open, close, isOpen, manage, openManage, closeManage }),
    [state, bookService, bookBarber, open, close, isOpen, manage, openManage, closeManage],
  )
  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>
}

export function useBooking() {
  const ctx = useContext(BookingContext)
  if (!ctx) throw new Error('useBooking must be used inside BookingProvider')
  return ctx
}
