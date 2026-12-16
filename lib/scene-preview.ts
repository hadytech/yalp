import { SEASONS, type Scene, type ThemeId } from './scene'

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
