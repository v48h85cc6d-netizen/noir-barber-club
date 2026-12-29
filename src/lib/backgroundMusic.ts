/**
 * Background music for the PUBLIC website only (never the dashboards or the
 * staff login: those are separate apps and never call this).
 *
 * - One single <audio> element for the whole visit. The public site is one
 *   page (sections, booking and dialogs are not page loads), so the music
 *   never restarts while the visitor moves around.
 * - Browsers only allow sound after the visitor interacts, so playback starts
 *   on the first click, tap or key press anywhere on the site.
 * - The file is served from /audio/ with a root-relative path, so it works the
 *   same on the temporary Netlify / Vercel address and on the final domain.
 * - No play / pause / volume controls (as requested).
 */
export const MUSIC_SRC = '/audio/yusuf-barber-background.mp3'

let audio: HTMLAudioElement | null = null
let started = false
let pending = false

function element() {
  if (!audio) {
    audio = new Audio(MUSIC_SRC)
    audio.loop = true
    audio.preload = 'auto'
    audio.volume = 0.5
    audio.setAttribute('playsinline', '')
    audio.dataset.ybMusic = ''
  }
  return audio
}

/** Events that browsers accept as a user gesture for starting sound. */
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const

export function startBackgroundMusicOnFirstInteraction() {
  if (typeof window === 'undefined' || started) return
  const tryPlay = () => {
    if (started || pending) return
    pending = true
    const a = element()
    a.play()
      .then(() => {
        started = true
        pending = false
        for (const g of GESTURES) window.removeEventListener(g, tryPlay, true)
      })
      // refused (not a valid gesture yet, or the file failed): keep listening for the next one
      .catch(() => {
        pending = false
      })
  }
  for (const g of GESTURES) window.addEventListener(g, tryPlay, { capture: true, passive: true })
}
