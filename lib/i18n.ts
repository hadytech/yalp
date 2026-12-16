/**
 * Translation, with no library.
 *
 * Three languages, chosen for the visitor by where they are (lib/locale.ts)
 * and never by a menu:
 *   uz  Uzbek — the site's own language, and the source of truth
 *   en  English
 *   ar  Arabic, written right to left
 *
 * Uzbek is the reference: `en` and `ar` must define exactly the same keys
 * and the same `{placeholders}` (checked by lib/i18n.test.ts), and a key
 * missing at runtime falls back to Uzbek and then to the key itself, so a
 * gap shows up as a visible Uzbek word rather than a blank or a crash.
 */
import { uz } from './i18n/uz'

export type Locale = 'uz' | 'en' | 'ar'
export const LOCALES: Locale[] = ['uz', 'en', 'ar']
export const DEFAULT_LOCALE: Locale = 'uz'

/** Text direction. Arabic is the only right-to-left language here. */
export const DIRECTION: Record<Locale, 'ltr' | 'rtl'> = { uz: 'ltr', en: 'ltr', ar: 'rtl' }

/** The BCP-47 tag for <html lang> and Intl formatting. */
export const LANG_TAG: Record<Locale, string> = { uz: 'uz', en: 'en', ar: 'ar' }

export type MessageKey = keyof typeof uz
/**
 * Uzbek is bundled — it is what the server renders and what every other
 * language falls back to. English and Arabic are separate chunks, fetched
 * the first time a visitor needs them: most visitors read exactly one
 * language, and shipping the other two to everybody would triple the text
 * on every page.
 */
export const messages: Record<Locale, Record<string, string>> = { uz, en: {}, ar: {} }

const LOADERS: Record<Exclude<Locale, 'uz'>, () => Promise<Record<string, string>>> = {
  en: () => import('./i18n/en').then((m) => m.en),
  ar: () => import('./i18n/ar').then((m) => m.ar),
}

/** Make a language's text available. Resolves once it is; safe to call twice. */
/**
 * The Uzbek text that is not in every page (uz-more.ts). Pages that use it
 * await this in setup, so it is in the prerendered HTML too.
 */
export async function loadExtras(): Promise<void> {
  if ('yol.title' in messages.uz) return
  Object.assign(messages.uz, (await import('./i18n/uz-more')).uzMore)
}

export async function loadLocale(locale: Locale): Promise<void> {
  if (locale === 'uz' || Object.keys(messages[locale]).length > 0) return
  messages[locale] = await LOADERS[locale]()
}

export type Params = Record<string, string | number>

/** Replace `{name}` with params.name; leave unknown placeholders visible. */
export function fill(template: string, params?: Params): string {
  return params
    ? template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
    : template
}

export function translate(locale: Locale, key: string, params?: Params): string {
  const text = messages[locale]?.[key] ?? messages[DEFAULT_LOCALE][key] ?? key
  return fill(text, params)
}

export const isLocale = (v: unknown): v is Locale => typeof v === 'string' && (LOCALES as string[]).includes(v)
