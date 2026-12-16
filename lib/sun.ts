/**
 * When the sun is up, from nothing but a date and a place.
 *
 * The site's day/night follows the sun where the visitor is looking, not a
 * clock and not the device's colour preference — and it has to work in the
 * first frame, offline, and for both tabs at once, so it cannot wait for
 * a weather request. This is the standard sunrise equation (the one on
 * Wikipedia, after Meeus): good to a couple of minutes at these latitudes,
 * which is far inside "is it light out", and tested against real values
 * for both cities on the equinoxes and solstices.
 *
 * Pure and dependency-free, because `lib/boot-theme.ts` needs the same
 * arithmetic inlined into the page head and a test holds the two to one
 * answer.
 */

const RAD = Math.PI / 180
const J2000 = 2451545.0
const toJulian = (d: Date) => d.getTime() / 86_400_000 + 2440587.5
const fromJulian = (j: number) => new Date((j - 2440587.5) * 86_400_000)

export interface SunDay { sunrise: Date | null; sunset: Date | null }

/**
 * Sunrise and sunset for the solar day whose transit falls nearest
 * `jdNoon`. `null` for both means the sun never rises or never sets.
 */
function solarDay(jdNoon: number, lat: number, lng: number): SunDay & { polar?: 'day' | 'night' } {
  const n = Math.ceil(jdNoon - J2000 + 0.0008)
  const jStar = n - lng / 360
  const M = (357.5291 + 0.98560028 * jStar) % 360
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD)
  const lambda = (M + C + 180 + 102.9372) % 360
  const transit = J2000 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD)
  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.44 * RAD)
  const cosDec = Math.cos(Math.asin(sinDec))
  // -0.833° is the sun's upper limb touching the horizon, refraction included.
  const cosH = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) / (Math.cos(lat * RAD) * cosDec)
  if (cosH > 1) return { sunrise: null, sunset: null, polar: 'night' }
  if (cosH < -1) return { sunrise: null, sunset: null, polar: 'day' }
  const H = Math.acos(cosH) / RAD
  return { sunrise: fromJulian(transit - H / 360), sunset: fromJulian(transit + H / 360) }
}

/** Sunrise and sunset around `at`: yesterday, today and tomorrow, in order. */
function around(at: Date, lat: number, lng: number) {
  const jd = toJulian(at)
  return [-1, 0, 1, 2].map((k) => solarDay(jd + k, lat, lng))
}

/** True while the sun is above the horizon at this place. */
export function isDay(at: Date, lat: number, lng: number): boolean {
  const days = around(at, lat, lng)
  if (days[1]!.polar) return days[1]!.polar === 'day'
  const t = at.getTime()
  return days.some((d) => d.sunrise && d.sunset && t >= d.sunrise.getTime() && t < d.sunset.getTime())
}

/** The next moment day turns to night or night to day. */
export function nextTransition(at: Date, lat: number, lng: number): Date {
  const t = at.getTime()
  const events = around(at, lat, lng)
    .flatMap((d) => [d.sunrise, d.sunset])
    .filter((e): e is Date => e !== null && e.getTime() > t)
    .sort((a, b) => a.getTime() - b.getTime())
  // Polar edge case: nothing to wait for. Check again in a day.
  return events[0] ?? new Date(t + 86_400_000)
}

/** Sunrise and sunset for the local day containing `at`, for display and tests. */
export function sunTimes(at: Date, lat: number, lng: number): SunDay {
  const d = around(at, lat, lng)[1]!
  return { sunrise: d.sunrise, sunset: d.sunset }
}
