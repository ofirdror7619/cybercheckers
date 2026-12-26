import { en, type Messages } from './en.ts'
import { he } from './he-IL.ts'
import { coordinate } from '../game/rules.ts'

const locales = {
  'he-IL': { direction: 'rtl', messages: he },
  en: { direction: 'ltr', messages: en },
} as const

export type Language = keyof typeof locales
const preferenceKey = 'cybercheckers.language'
export let language: Language = 'he-IL'
export let t: Messages = he

export function setLanguage(value: string, save = true) {
  if (!Object.hasOwn(locales, value)) return
  language = value as Language
  t = locales[language].messages
  document.documentElement.lang = language
  document.documentElement.dir = locales[language].direction
  if (save) {
    try {
      localStorage.setItem(preferenceKey, language)
    } catch {
      /* Language switching still works when storage is disabled. */
    }
  }
}

export function initializeLanguage() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(preferenceKey)
  } catch {
    /* Use the default. */
  }
  setLanguage(saved && Object.hasOwn(locales, saved) ? saved : 'he-IL', false)
}

// Directional isolates also work in accessibility announcements and native tooltips.
export function squareName(index: number) {
  return '\u2066' + coordinate(index) + '\u2069'
}
