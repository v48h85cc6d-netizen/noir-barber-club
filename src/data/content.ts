/* Yusuf Barber content. Photography is temporary (Unsplash) until the shop's own photos arrive. */

/* Text for every item lives in src/i18n/<lang>.ts, keyed by id. */
import type { Dict } from '../i18n/en'

export type ServiceId = keyof Dict['services']['items']

export type ServiceCategory = 'haircuts' | 'beard' | 'care'

export interface Service {
  id: ServiceId
  category: ServiceCategory
  /**
   * Default duration in minutes. null = not specified by the shop: the service
   * is listed with its price but cannot be booked until Yusuf sets a duration
   * in the dashboard (Services).
   */
  duration: number | null
  /** MKD */
  price: number
  image: string
}

/** The shop's price list (MKD). Face Mask and Waxing have no duration yet. */
export const services: Service[] = [
  { id: 'fade-haircut', category: 'haircuts', duration: 30, price: 400, image: 'photo-1593702275687-f8b402bf1fb5' },
  { id: 'classic-haircut', category: 'haircuts', duration: 25, price: 350, image: 'photo-1622286342621-4bd786c2447c' },
  { id: 'beard-trim', category: 'beard', duration: 15, price: 200, image: 'photo-1517832606299-7ae9b720a186' },
  { id: 'hair-wash', category: 'care', duration: 5, price: 100, image: 'photo-1585747860715-2ba37e788b70' },
  { id: 'face-mask', category: 'care', duration: null, price: 300, image: 'photo-1532710093739-9470acff878f' },
  { id: 'waxing', category: 'care', duration: null, price: 250, image: 'photo-1503951914875-452162b0f3f1' },
]

export const serviceCategories: ServiceCategory[] = ['haircuts', 'beard', 'care']

export interface Barber {
  id: 'yusuf' | 'besir'
  name: string
  years: number
  /** unchanged photographs — new portraits will replace them later */
  image: string
  /** empty until the real handles are known (the link is hidden) */
  instagram: string
}

export const barbers: Barber[] = [
  { id: 'yusuf', name: 'Yusuf', years: 14, image: 'photo-1507003211169-0a1dd7228f2d', instagram: '' },
  { id: 'besir', name: 'Besir', years: 9, image: 'photo-1500648767791-00dcc994a43e', instagram: '' },
]

/** Lookbook: each frame links to the service that produces the look. */
export const gallery: { id: string; caption: 'crop' | 'fade' | 'scissor' | 'lineup' | 'beard' | 'razor'; service: ServiceId }[] = [
  { id: 'photo-1622286342621-4bd786c2447c', caption: 'crop', service: 'classic-haircut' },
  { id: 'photo-1593702275687-f8b402bf1fb5', caption: 'fade', service: 'fade-haircut' },
  { id: 'photo-1622287162716-f311baa1a2b8', caption: 'scissor', service: 'classic-haircut' },
  { id: 'photo-1599351431202-1e0f0137899a', caption: 'lineup', service: 'fade-haircut' },
  { id: 'photo-1503951914875-452162b0f3f1', caption: 'beard', service: 'beard-trim' },
  { id: 'photo-1532710093739-9470acff878f', caption: 'razor', service: 'beard-trim' },
]

/** Reviewer names; their words are translated in the dictionaries (same order). Sample content. */
export const reviews = [
  { name: 'Daniel K.', rating: 5 },
  { name: 'Arben S.', rating: 5 },
  { name: 'Samir A.', rating: 5 },
  { name: 'Mehmet Y.', rating: 5 },
  { name: 'Luka P.', rating: 5 },
  { name: 'Driton B.', rating: 5 },
]

export const stats = [
  { value: 10, suffix: '' },
  { value: 2, suffix: '' },
  { value: 38, suffix: 'k' },
  { value: 4.9, suffix: '', decimals: 1 },
]
