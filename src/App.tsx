import { useEffect, useState } from 'react'
import { ReadyContext } from './context/ready'
import { BookingProvider, useBooking } from './context/booking'
import { ContactProvider } from './context/contact'
import { ReviewProvider } from './reviews/context'
import { ScrollTrigger } from './lib/gsap'
import { Preloader } from './components/Preloader'
import { Nav } from './components/Nav'
import { BookingDrawer } from './booking/BookingWidget'
import { ManageDrawer } from './booking/Manage'
import { Hero } from './sections/Hero'
import { Club } from './sections/Club'
import { Booking } from './sections/Booking'
import { Barbers } from './sections/Barbers'
import { Services } from './sections/Services'
import { Gallery } from './sections/Gallery'
import { Reviews } from './sections/Reviews'
import { Visit } from './sections/Visit'
import { Footer } from './sections/Footer'

export default function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!ready) return
    // once everything has mounted its triggers, measure again
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 400)
    return () => window.clearTimeout(id)
  }, [ready])

  return (
    <ReadyContext.Provider value={ready}>
      <ContactProvider>
        <BookingProvider>
          <ReviewProvider>
            <Preloader onDone={() => setReady(true)} />
            <div className="grain" aria-hidden />
            <Nav />
            <main>
              <Hero />
              <Club />
              <Booking />
              <Barbers />
              <Services />
              <Gallery />
              <Reviews />
              <Visit />
            </main>
            <Footer />
            <BookingDrawer />
            <ManageDrawer />
            <BookingDeepLink ready={ready} />
          </ReviewProvider>
        </BookingProvider>
      </ContactProvider>
    </ReadyContext.Provider>
  )
}

/**
 * ?book=1 opens the booking panel; ?manage=YB-XXXXXXXX opens "My booking"
 * with the reference filled in (the phone number is still asked for).
 */
function BookingDeepLink({ ready }: { ready: boolean }) {
  const { open, openManage } = useBooking()
  useEffect(() => {
    if (!ready) return
    const params = new URLSearchParams(window.location.search)
    const book = params.get('book')
    const manage = params.get('manage')
    const code = params.get('code')
    if (!book && manage === null) return
    params.delete('book')
    params.delete('manage')
    params.delete('code')
    const qs = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`)
    if (manage !== null) openManage(manage || undefined, code?.trim().toUpperCase() || undefined)
    else open()
  }, [ready, open, openManage])
  return null
}
