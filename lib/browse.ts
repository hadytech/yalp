/**
 * The rules behind "show all", "by category" and "by district".
 *
 * They live here, as plain functions, because each of them was wrong once
 * in a way that only showed on the second city: a Khorezm category page
 * titled "Toşkentdagi…", a district called "Urganç tumani tumanidagi", a
 * search page that could only list things after you had searched for
 * something. None of that needs a browser to check.
 */

/** "Toşkent" → "Toşkentdagi". The locative suffix, for any city name. */
export const inCity = (cityName: string) => `${cityName}dagi`

/**
 * "in this district", without doubling a word the name already carries.
 *
 * Names are mixed: "Çilonzor" is a bare name, but "Urganç tumani" and
 * "Xiva şahri" already say what they are, and appending "tumani" again
 * gave "Urganç tumani tumanidagi".
 */
export function inDistrict(districtName: string): string {
  return /(tumani|şahri)$/i.test(districtName.trim())
    ? `${districtName}dagi`
    : `${districtName} tumanidagi`
}

/**
 * Where a city's category page lives. The default city keeps the short
 * URL it always had; every other city carries its slug in the PATH, never
 * in a query string.
 *
 * The query-string version could not work on this site: pages are
 * prerendered to files, a static host serves the same file whatever
 * follows the `?`, so the HTML for `?shahar=xorazm` was Tashkent's —
 * wrong title, wrong list, wrong canonical — until the browser fixed it
 * up after load.
 */
export function categoryPath(city: string | undefined, defaultCity: string, category: string): string {
  return !city || city === defaultCity
    ? `/kategoriya/${category}`
    : `/${city}/kategoriya/${category}`
}

/** What the search index stores for each place. A subset of IndexedBusiness. */
export interface Browsable {
  city: string
  districtSlug: string
  categoryTop: string
  name: string
}

export interface BrowseFilter {
  /** City slug; empty or 'hamma' means every city. */
  city?: string
  district?: string
  category?: string
}

export const ALL_CITIES = 'hamma'

/**
 * Narrow a list by city, district and category, by SLUG.
 *
 * The first version compared display names — "Çilonzor" against whatever
 * the index happened to store — which is how a filter can look right and
 * match nothing the moment a name is spelled two ways. Slugs do not drift.
 */
export function filterBrowsable<T extends Browsable>(docs: T[], f: BrowseFilter): T[] {
  const city = f.city && f.city !== ALL_CITIES ? f.city : ''
  return docs.filter((d) =>
    (!city || d.city === city)
    && (!f.district || d.districtSlug === f.district)
    && (!f.category || d.categoryTop === f.category))
}

/** Alphabetical, the same in every browser: a pinned locale, not the visitor's. */
export function byName<T extends { name: string }>(docs: T[]): T[] {
  return [...docs].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/**
 * Which tab the search page opens on.
 *
 * An explicit `?shahar=` always wins. With none, browsing (no search term)
 * opens on the default city, because "everything, from both cities, in
 * one list" is the answer nobody wanted; a search term looks everywhere,
 * because "universitet" is not a question about one city.
 */
export function initialCity(param: string | undefined, hasTerm: boolean, defaultCity: string): string {
  if (param) return param
  return hasTerm ? ALL_CITIES : defaultCity
}
