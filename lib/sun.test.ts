import { describe, it, expect } from 'vitest'
import { isDay, nextTransition, sunTimes } from './sun'

const TASHKENT = { lat: 41.2995, lng: 69.2401 }
const URGENCH = { lat: 41.55, lng: 60.6333 }

/** Local time (UTC+5, which Uzbekistan keeps all year) → a Date. */
const at = (iso: string) => new Date(`${iso}:00+05:00`)
const minutesOf = (d: Date) => Math.floor((d.getTime() + 5 * 3600_000) / 60_000) % 1440
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))

/**
 * Reference values from Open-Meteo's archive for each city on the
 * equinoxes and solstices — the days where an error in the equation, in
 * the longitude sign or in the timezone handling shows up most.
 */
const REFERENCE: [string, 'tashkent' | 'urgench', string, string][] = [
  ['2025-03-20', 'tashkent', '06:26', '18:35'], ['2025-03-20', 'urgench', '07:00', '19:09'],
  ['2025-06-21', 'tashkent', '04:50', '19:59'], ['2025-06-21', 'urgench', '05:23', '20:34'],
  ['2025-09-22', 'tashkent', '06:10', '18:20'], ['2025-09-22', 'urgench', '06:44', '18:54'],
  ['2025-12-21', 'tashkent', '07:45', '16:57'], ['2025-12-21', 'urgench', '08:20', '17:30'],
  ['2026-12-16', 'tashkent', '07:42', '16:54'], ['2026-12-16', 'urgench', '08:17', '17:28'],
]

describe('sunrise and sunset', () => {
  for (const [date, city, rise, set] of REFERENCE) {
    it(`${city} on ${date}`, () => {
      const p = city === 'tashkent' ? TASHKENT : URGENCH
      const t = sunTimes(at(`${date}T12:00`), p.lat, p.lng)
      // The reference is Open-Meteo's grid cell, a few km from the city
      // centre; ten minutes is generous for that and tight for a real bug.
      expect(Math.abs(minutesOf(t.sunrise!) - hm(rise))).toBeLessThanOrEqual(10)
      expect(Math.abs(minutesOf(t.sunset!) - hm(set))).toBeLessThanOrEqual(10)
    })
  }

  it('Urgench is west of Tashkent, so its sun comes up later', () => {
    const t = sunTimes(at('2026-06-01T12:00'), TASHKENT.lat, TASHKENT.lng)
    const u = sunTimes(at('2026-06-01T12:00'), URGENCH.lat, URGENCH.lng)
    expect(u.sunrise!.getTime()).toBeGreaterThan(t.sunrise!.getTime())
  })
})

describe('isDay', () => {
  it('is dark at 06:15 on a December morning, before the 07:42 sunrise', () => {
    expect(isDay(at('2026-12-16T06:15'), TASHKENT.lat, TASHKENT.lng)).toBe(false)
  })
  it('is light at noon and dark at midnight, all year', () => {
    for (const m of ['01', '03', '06', '09', '12']) {
      expect(isDay(at(`2026-${m}-15T12:00`), TASHKENT.lat, TASHKENT.lng)).toBe(true)
      expect(isDay(at(`2026-${m}-15T00:30`), TASHKENT.lat, TASHKENT.lng)).toBe(false)
    }
  })
  it('is still light at 19:00 in June and long dark at 19:00 in December', () => {
    expect(isDay(at('2026-06-21T19:00'), TASHKENT.lat, TASHKENT.lng)).toBe(true)
    expect(isDay(at('2026-12-21T19:00'), TASHKENT.lat, TASHKENT.lng)).toBe(false)
  })
  it('flips between the two cities in the minutes that Urgench lags', () => {
    // Tashkent has had its sunrise at 07:42; Urgench waits until 08:17.
    const when = at('2026-12-16T08:00')
    expect(isDay(when, TASHKENT.lat, TASHKENT.lng)).toBe(true)
    expect(isDay(when, URGENCH.lat, URGENCH.lng)).toBe(false)
  })
})

describe('nextTransition', () => {
  it('after midnight the next change is the sunrise', () => {
    const next = nextTransition(at('2026-12-16T01:00'), TASHKENT.lat, TASHKENT.lng)
    expect(minutesOf(next)).toBeGreaterThanOrEqual(hm('07:42') - 10)
    expect(minutesOf(next)).toBeLessThanOrEqual(hm('07:42') + 10)
  })
  it('at noon the next change is the sunset', () => {
    const next = nextTransition(at('2026-12-16T12:00'), TASHKENT.lat, TASHKENT.lng)
    expect(Math.abs(minutesOf(next) - hm('16:54'))).toBeLessThanOrEqual(10)
  })
  it('in the evening the next change is tomorrow\'s sunrise, not today\'s', () => {
    const now = at('2026-12-16T20:00')
    const next = nextTransition(now, TASHKENT.lat, TASHKENT.lng)
    expect(next.getTime()).toBeGreaterThan(now.getTime())
    expect(next.getTime() - now.getTime()).toBeLessThan(13 * 3600_000)
  })
  it('always lies in the future', () => {
    for (let h = 0; h < 24; h += 1) {
      const now = at(`2026-09-22T${String(h).padStart(2, '0')}:07`)
      expect(nextTransition(now, URGENCH.lat, URGENCH.lng).getTime()).toBeGreaterThan(now.getTime())
    }
  })
})
