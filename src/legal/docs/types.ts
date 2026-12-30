/**
 * Legal pages as structured text. {phone}, {email} and {address} are filled in
 * from src/data/site.ts when the page renders, so the documents always show the
 * same contact details as the rest of the website.
 */
export interface Section {
  h: string
  p?: string[]
  list?: string[]
}
export interface LegalDoc {
  title: string
  intro: string
  sections: Section[]
}
/** One row per item kept in the browser (the cookie table). */
export interface StorageRow {
  purpose: string
  duration: string
}
export interface LegalTexts {
  privacy: LegalDoc
  cookies: LegalDoc
  terms: LegalDoc
  table: {
    caption: string
    cols: { name: string; category: string; purpose: string; duration: string; type: string }
    rows: Record<string, StorageRow>
    categoryNames: Record<'necessary' | 'necessaryStaff' | 'functional', string>
    noneOptional: string
  }
}

/** Every item the website keeps in the browser. Keep in sync with the code (search for the key). */
export const STORAGE_ITEMS: { key: string; category: 'necessary' | 'necessaryStaff' | 'functional'; type: string }[] = [
  { key: 'yb.consent', category: 'necessary', type: 'localStorage' },
  { key: 'yb.demo.db', category: 'necessary', type: 'localStorage' },
  { key: 'yb.lookups', category: 'necessary', type: 'localStorage' },
  { key: 'yb.device', category: 'necessary', type: 'localStorage' },
  { key: 'yb.locale', category: 'functional', type: 'localStorage / sessionStorage' },
  { key: 'yb.demo.session', category: 'necessaryStaff', type: 'sessionStorage / localStorage' },
  { key: 'yb.demo.signout', category: 'necessaryStaff', type: 'localStorage' },
  { key: 'yb.admin.locale.*', category: 'necessaryStaff', type: 'localStorage' },
]

/** Date of this version of the documents (ISO). */
export const LEGAL_UPDATED = '2026-12-30'
