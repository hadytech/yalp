/**
 * From "what is the weather and what time is it" to "what should the page
 * look like". All pure, so every rule below has a test and none of it
 * needs a browser.
 *
 * The theme is two independent things:
 *
 *   - the SEASON, from the calendar        → the palette family
 *   - DAY or NIGHT, from the sun's position → light or dark
 *
 * Four seasons × day/night is the eight themes. Weather is a third layer
 * on top of the theme: it never changes the palette (text must stay
 * readable whatever the sky is doing), only the sky behind it and the
 * particles in front of it.
 */
import { isDay } from './sun'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Daylight = 'day' | 'night'
export type ThemeId = `${Season}-${Daylight}`
export type Condition = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm' | 'dust'
export type Wind = 'calm' | 'breezy' | 'windy'

export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const THEME_IDS: ThemeId[] = SEASONS.flatMap((s) => [`${s}-day`, `${s}-night`] as ThemeId[])

/** Uzbekistan keeps UTC+5 all year, so the local calendar is a fixed shift. */
const LOCAL_OFFSET_MS = 5 * 3600_000

/**
 * Meteorological seasons, northern hemisphere: the three-month blocks
 * that match what the weather actually does, rather than the astronomical
 * ones that start three weeks later. December is winter here in every way
 * that matters.
 */
export function seasonOf(at: Date): Season {
  const month = new Date(at.getTime() + LOCAL_OFFSET_MS).getUTCMonth() // 0 = January
  if (month === 11 || month <= 1) return 'winter'
  if (month <= 4) return 'spring'
  if (month <= 7) return 'summer'
  return 'autumn'
}

export interface Weather {
  /** °C */
  temp: number
  feels: number | null
  /** WMO weather code. */
  code: number
  /** km/h */
  wind: number
  gust: number | null
  /** 0–100 */
  cloud: number | null
  /** μg/m³ of mineral dust, when the air-quality source answered. */
  dust: number | null
  /** ISO time of the observation, for "updated at". */
  time: string | null
}

export interface Scene {
  id: ThemeId
  season: Season
  night: boolean
  /** The headline condition; what the sky looks like. */
  condition: Condition
  /** Falling things, 0–1. Zero means none. */
  rain: number
  snow: number
  /** Cloud cover, 0–1. */
  clouds: number
  thunder: boolean
  fog: boolean
  dust: boolean
  wind: Wind
  /** False when there is no weather data: season and daylight only. */
  known: boolean
}

/**
 * Looked up by code, not computed from it: the WMO table has gaps (rain is
 * 61, 63, 65 — there is no 62 or 64), and arithmetic on a gappy table is
 * how heavy rain once came back as clear sky.
 */
const DRIZZLE: Record<number, number> = { 51: 0.25, 53: 0.4, 55: 0.55 }
const RAIN: Record<number, number> = { 61: 0.45, 63: 0.7, 65: 1 }
const SNOW: Record<number, number> = { 71: 0.4, 73: 0.7, 75: 1 }
const SHOWERS: Record<number, number> = { 80: 0.5, 81: 0.8, 82: 1 }

/**
 * What a WMO weather code means for the sky.
 * https://open-meteo.com/en/docs — "WMO Weather interpretation codes".
 */
export function interpretCode(code: number): {
  condition: Condition; rain: number; snow: number; thunder: boolean; fog: boolean
} {
  const none = { rain: 0, snow: 0, thunder: false, fog: false }
  if (code === 0 || code === 1) return { condition: 'clear', ...none }
  if (code === 2 || code === 3) return { condition: 'cloudy', ...none }
  if (code === 45 || code === 48) return { condition: 'fog', ...none, fog: true }
  if (code in DRIZZLE) return { condition: 'rain', ...none, rain: DRIZZLE[code]! }
  if (code === 56 || code === 57) return { condition: 'rain', ...none, rain: 0.45 }   // freezing drizzle
  if (code in RAIN) return { condition: 'rain', ...none, rain: RAIN[code]! }
  if (code === 66 || code === 67) return { condition: 'rain', ...none, rain: 0.75 }   // freezing rain
  if (code in SNOW) return { condition: 'snow', ...none, snow: SNOW[code]! }
  if (code === 77) return { condition: 'snow', ...none, snow: 0.35 }                  // snow grains
  if (code in SHOWERS) return { condition: 'rain', ...none, rain: SHOWERS[code]! }
  if (code === 85 || code === 86) return { condition: 'snow', ...none, snow: code === 85 ? 0.6 : 1 }
  if (code === 95 || code === 96 || code === 99) return { condition: 'storm', ...none, rain: 1, thunder: true }
  return { condition: 'cloudy', ...none }
}

/** Wind as the page shows it. Gusts count: a calm average with 60 km/h gusts is not calm. */
export function windOf(speed: number, gust: number | null): Wind {
  const effective = Math.max(speed, (gust ?? 0) * 0.7)
  if (effective >= 30) return 'windy'
  if (effective >= 16) return 'breezy'
  return 'calm'
}

/**
 * Mineral dust at which Central Asia calls it a dusty day. Clean air sits
 * near zero; a real event is in the hundreds. Below this the sky looks
 * ordinary, and a haze effect on a clear day would be a lie.
 */
export const DUST_THRESHOLD = 80

/** The scene for one place, now. */
export function sceneFor(opts: {
  at: Date
  lat: number
  lng: number
  weather: Weather | null
  /** The visitor's manual day/night choice, if one is in force. */
  night?: boolean | null
}): Scene {
  const season = seasonOf(opts.at)
  const night = opts.night ?? !isDay(opts.at, opts.lat, opts.lng)
  const id = `${season}-${night ? 'night' : 'day'}` as ThemeId
  const w = opts.weather
  if (!w) {
    return { id, season, night, condition: 'clear', rain: 0, snow: 0, clouds: 0.1, thunder: false, fog: false, dust: false, wind: 'calm', known: false }
  }
  const k = interpretCode(w.code)
  const dust = (w.dust ?? 0) >= DUST_THRESHOLD && k.rain === 0 && k.snow === 0
  const clouds = w.cloud != null ? Math.min(1, Math.max(0, w.cloud / 100)) : k.condition === 'cloudy' ? 0.8 : 0.1
  return {
    id, season, night,
    condition: dust ? 'dust' : k.condition,
    rain: k.rain, snow: k.snow, clouds,
    thunder: k.thunder, fog: k.fog, dust,
    wind: windOf(w.wind, w.gust),
    known: true,
  }
}

/** "3°C", "−12°C". A real minus sign, not a hyphen: it lines up with the digits. */
export function formatTemp(t: number): string {
  const r = Math.round(t) + 0 // + 0 turns -0 into 0: "−0°C" is never what anyone means
  return `${r < 0 ? '−' : ''}${Math.abs(r)}°C`
}

/**
 * The words for the sky, in the site's Uzbek. One headline, chosen by what
 * a person looking out of the window would mention first.
 */
export function describeScene(s: Scene): string {
  if (!s.known) return ''
  if (s.thunder) return 'Momaqaldiroq'
  if (s.snow > 0) return s.snow >= 0.9 ? 'Qalin qor' : 'Qor'
  if (s.rain > 0) return s.rain >= 0.9 ? 'Jala' : s.rain >= 0.5 ? 'Yömğir' : 'Yengil yömğir'
  if (s.dust) return 'Çang-tözon'
  if (s.fog) return 'Tuman'
  if (s.wind === 'windy') return 'Şamolli'
  if (s.clouds >= 0.75) return 'Bulutli'
  if (s.clouds >= 0.35) return 'Qisman bulutli'
  return 'Oçiq'
}

/** One emoji for the chip. The site already uses emoji for categories. */
export function iconFor(s: Scene): string {
  if (!s.known) return s.night ? '🌙' : '☀️'
  if (s.thunder) return '⛈️'
  if (s.snow > 0) return '❄️'
  if (s.rain > 0) return '🌧️'
  if (s.dust) return '🌪️'
  if (s.fog) return '🌫️'
  if (s.wind === 'windy') return '💨'
  if (s.clouds >= 0.75) return '☁️'
  if (s.clouds >= 0.35) return s.night ? '☁️' : '🌤️'
  return s.night ? '🌙' : '☀️'
}

/**
 * `?scene=winter-night-snow` — look at any theme and any weather without
 * waiting for it. A preview aid and a test fixture: never stored, never
 * sent anywhere, ignored if it does not parse.
 */
export function parsePreview(q: string): Partial<Scene> & { id?: ThemeId } | null {
  const parts = q.toLowerCase().split(/[-,_ ]+/).filter(Boolean)
  const season = SEASONS.find((s) => parts.includes(s))
  const night = parts.includes('night') ? true : parts.includes('day') ? false : undefined
  const out: Partial<Scene> = { known: true }
  if (season) out.season = season
  if (night !== undefined) out.night = night
  const has = (w: string) => parts.includes(w)
  if (has('snow')) { out.snow = 0.8; out.condition = 'snow' }
  if (has('rain')) { out.rain = 0.7; out.condition = 'rain' }
  if (has('storm') || has('thunder')) { out.rain = 1; out.thunder = true; out.condition = 'storm' }
  if (has('fog')) { out.fog = true; out.condition = 'fog' }
  if (has('dust')) { out.dust = true; out.condition = 'dust' }
  if (has('cloudy')) { out.clouds = 0.85; out.condition ??= 'cloudy' }
  if (has('clear') || has('sunny')) { out.clouds = 0.05; out.condition = 'clear' }
  if (has('windy')) out.wind = 'windy'
  if (has('breezy')) out.wind = 'breezy'
  return season || night !== undefined || out.condition || out.wind ? out : null
}
