import { describe, it, expect } from 'vitest'
import { parseOpenMeteo, openMeteoUrls } from './weather'

/**
 * A real answer from Open-Meteo for Tashkent and Urgench on the morning of
 * 2026-12-16, trimmed to the fields we read. If the upstream shape ever
 * changes, this is where it shows.
 */
const FORECAST = [
  { current: { time: '2026-12-16T06:15', temperature_2m: -3.9, apparent_temperature: -7.4, weather_code: 0, wind_speed_10m: 5.5, wind_gusts_10m: 11.9, cloud_cover: 3 } },
  { current: { time: '2026-12-16T06:15', temperature_2m: -9.0, apparent_temperature: -14.3, weather_code: 0, wind_speed_10m: 13.4, wind_gusts_10m: 23.4, cloud_cover: 0 } },
]
const AIR = [
  { current: { dust: 0.0, pm10: 20.3 } },
  { current: { dust: 0.0, pm10: 18.0 } },
]

describe('parseOpenMeteo', () => {
  it('reads both cities in request order', () => {
    const [tashkent, urgench] = parseOpenMeteo(FORECAST, AIR, 2)
    expect(tashkent).toMatchObject({ temp: -3.9, feels: -7.4, code: 0, wind: 5.5, gust: 11.9, cloud: 3, dust: 0 })
    expect(urgench).toMatchObject({ temp: -9, code: 0, wind: 13.4, cloud: 0 })
  })

  it('keeps the observation time', () => {
    expect(parseOpenMeteo(FORECAST, AIR, 2)[0]!.time).toBe('2026-12-16T06:15')
  })

  it('a single-location answer (an object, not an array) still works', () => {
    expect(parseOpenMeteo(FORECAST[0], AIR[0], 1)[0]).toMatchObject({ temp: -3.9 })
  })

  it('the air-quality half failing costs only the dust figure', () => {
    const [w] = parseOpenMeteo(FORECAST, undefined, 2)
    expect(w).toMatchObject({ temp: -3.9, dust: null })
  })

  it('one bad location does not take the other down', () => {
    const broken = [{ current: { temperature_2m: 'warm' } }, FORECAST[1]]
    const [a, b] = parseOpenMeteo(broken, AIR, 2)
    expect(a).toBeNull()
    expect(b).toMatchObject({ temp: -9 })
  })

  it('garbage in gives nulls out, never a throw', () => {
    expect(parseOpenMeteo(null, null, 2)).toEqual([null, null])
    expect(parseOpenMeteo('nope', 42, 2)).toEqual([null, null])
    expect(parseOpenMeteo([{}], [{}], 1)).toEqual([null])
  })

  it('missing optional fields become null or zero rather than NaN', () => {
    const [w] = parseOpenMeteo([{ current: { temperature_2m: 5, weather_code: 3 } }], [], 1)
    expect(w).toMatchObject({ temp: 5, code: 3, wind: 0, gust: null, cloud: null, dust: null })
  })
})

describe('openMeteoUrls', () => {
  const u = openMeteoUrls([{ lat: 41.2995, lng: 69.2401 }, { lat: 41.55, lng: 60.6333 }])
  it('asks for both cities at once, in order', () => {
    expect(u.forecast).toContain('latitude=41.2995,41.55')
    expect(u.forecast).toContain('longitude=69.2401,60.6333')
    expect(u.air).toContain('latitude=41.2995,41.55')
  })
  it('uses the local timezone and km/h', () => {
    expect(u.forecast).toContain('timezone=Asia%2FTashkent')
    expect(u.forecast).toContain('wind_speed_unit=kmh')
  })
  it('asks only for what the page uses', () => {
    expect(u.forecast).toContain('temperature_2m')
    expect(u.air).toContain('dust')
    expect(u.forecast).not.toContain('hourly')
  })
})
