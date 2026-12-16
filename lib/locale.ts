/**
 * Which language a visitor gets, decided by the country their connection
 * comes from — and by nothing else. There is deliberately no language menu.
 *
 *   uz  The Turkic countries (Türkiye, Azerbaijan, Kazakhstan, Kyrgyzstan,
 *       Turkmenistan, Uzbekistan), China and Russia: the site's own language.
 *   ar  The Arab world (which covers the Aramaic-speaking communities of
 *       Iraq and Syria), the Persian-speaking countries (Iran, Afghanistan,
 *       Tajikistan), and every country in Africa.
 *   en  Everywhere else.
 *
 * A country that is both Turkic-speaking and in Africa or the Arab world
 * does not exist here, but the order matters if one is ever added: the
 * Uzbek list is checked first, then Arabic, then English is the answer.
 * No country, or one we do not recognise, gets Uzbek: that is what the
 * site was written in and what the prerendered page already is.
 */
import type { Locale } from './i18n'

/** ISO 3166-1 alpha-2. */
const UZBEK = new Set(['UZ', 'TR', 'AZ', 'KZ', 'KG', 'TM', 'CN', 'RU'])

const ARAB_WORLD = ['DZ', 'BH', 'KM', 'DJ', 'EG', 'IQ', 'JO', 'KW', 'LB', 'LY', 'MR', 'MA', 'OM', 'PS', 'QA', 'SA', 'SO', 'SD', 'SY', 'TN', 'AE', 'YE']
const PERSIAN = ['IR', 'AF', 'TJ']
/** All 54 African countries (the Arab-world members above that are African are in both lists, which is harmless). */
const AFRICA = [
  'DZ', 'AO', 'BJ', 'BW', 'BF', 'BI', 'CV', 'CM', 'CF', 'TD', 'KM', 'CG', 'CD', 'CI', 'DJ', 'EG', 'GQ', 'ER', 'SZ', 'ET', 'GA', 'GM', 'GH', 'GN', 'GW',
  'KE', 'LS', 'LR', 'LY', 'MG', 'MW', 'ML', 'MR', 'MU', 'MA', 'MZ', 'NA', 'NE', 'NG', 'RW', 'ST', 'SN', 'SC', 'SL', 'SO', 'ZA', 'SS', 'SD', 'TZ', 'TG', 'TN', 'UG', 'ZM', 'ZW',
]
const ARABIC = new Set([...ARAB_WORLD, ...PERSIAN, ...AFRICA])

export const AFRICAN_COUNTRIES = [...new Set(AFRICA)]

export function localeForCountry(country: string | null | undefined): Locale {
  const c = (country ?? '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(c)) return 'uz'
  if (UZBEK.has(c)) return 'uz'
  if (ARABIC.has(c)) return 'ar'
  // Cloudflare's "XX" (unknown) and "T1" (Tor) are not countries.
  if (c === 'XX' || c === 'T1') return 'uz'
  return 'en'
}

/** The country from the headers a host adds, in the order we trust them. */
export function countryFromHeaders(get: (name: string) => string | undefined): string | null {
  for (const h of ['x-vercel-ip-country', 'cf-ipcountry', 'x-country-code']) {
    const v = get(h)?.trim().toUpperCase()
    if (v && /^[A-Z]{2}$/.test(v)) return v
  }
  return null
}

/** localStorage key and lifetime for the cached answer. */
export const LANG_KEY = 'yalp-lang'
export const LANG_TTL_MS = 24 * 3600_000
