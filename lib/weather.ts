/**
 * Reading Open-Meteo's answers.
 *
 * Open-Meteo is open-source weather data that needs no API key
 * (https://open-meteo.com, CC BY 4.0). The server asks for both cities in
 * ONE request each to the forecast and air-quality endpoints, and this turns
 * their arrays into one `Weather` per city. Pure, so the shape of the
 * upstream answer is pinned by a test using a real captured response.
 */
import type { Weather } from './scene'

/** One location's slice of the forecast endpoint's answer. */
interface ForecastLocation {
  current?: {
    time?: string
    temperature_2m?: number
    apparent_temperature?: number
    weather_code?: number
    wind_speed_10m?: number
    wind_gusts_10m?: number
    cloud_cover?: number
  }
}

/** One location's slice of the air-quality endpoint's answer. */
interface AirLocation {
  current?: { dust?: number; pm10?: number }
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * Both answers are arrays, one entry per requested location, in request
 * order. A missing or malformed entry becomes `null` for that city only:
 * one failing location must not take the other tab's weather with it, and
 * a half-answer is better than a broken page.
 */
export function parseOpenMeteo(
  forecast: unknown,
  air: unknown,
  count: number,
): (Weather | null)[] {
  const f = Array.isArray(forecast) ? (forecast as ForecastLocation[]) : forecast ? [forecast as ForecastLocation] : []
  const a = Array.isArray(air) ? (air as AirLocation[]) : air ? [air as AirLocation] : []

  return Array.from({ length: count }, (_, i) => {
    const c = f[i]?.current
    const temp = num(c?.temperature_2m)
    const code = num(c?.weather_code)
    // Without a temperature and a weather code there is nothing to show.
    if (temp === null || code === null) return null
    return {
      temp,
      feels: num(c?.apparent_temperature),
      code,
      wind: num(c?.wind_speed_10m) ?? 0,
      gust: num(c?.wind_gusts_10m),
      cloud: num(c?.cloud_cover),
      dust: num(a[i]?.current?.dust),
      time: typeof c?.time === 'string' ? c.time : null,
    }
  })
}

/** The two request URLs, built from city centres in one place. */
export function openMeteoUrls(centers: { lat: number; lng: number }[]) {
  const lat = centers.map((c) => c.lat).join(',')
  const lng = centers.map((c) => c.lng).join(',')
  return {
    forecast:
      'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat}&longitude=${lng}`
      + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,cloud_cover'
      + '&timezone=Asia%2FTashkent&wind_speed_unit=kmh',
    air:
      'https://air-quality-api.open-meteo.com/v1/air-quality'
      + `?latitude=${lat}&longitude=${lng}`
      + '&current=dust,pm10&timezone=Asia%2FTashkent',
  }
}
