import { countryFromHeaders, localeForCountry } from '../../lib/locale'

/**
 * Which language this visitor should get, from the country their
 * connection comes from (lib/locale.ts).
 *
 * The country arrives as a header the host adds (Vercel: x-vercel-ip-country).
 * It is read, mapped to a language and thrown away: it is not stored, not
 * logged and not put in a cookie, and the address itself is never touched.
 * Only the language code goes back to the browser.
 *
 * Never cached by a CDN — the answer depends on who is asking, and a shared
 * cache would hand one visitor's language to the next.
 */
export default defineEventHandler((event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  setHeader(event, 'vary', 'x-vercel-ip-country, cf-ipcountry')
  const country = countryFromHeaders((n) => getRequestHeader(event, n))
  return { locale: localeForCountry(country) }
})
