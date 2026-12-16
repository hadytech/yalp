import { describe, it, expect } from 'vitest'
import {
  seasonOf, interpretCode, windOf, sceneFor, formatTemp, describeScene, iconFor,
  parsePreview, THEME_IDS, DUST_THRESHOLD, type Weather,
} from './scene'

const at = (iso: string) => new Date(`${iso}:00+05:00`)
const TASH = { lat: 41.2995, lng: 69.2401 }
const base: Weather = { temp: 10, feels: 8, code: 0, wind: 5, gust: 8, cloud: 5, dust: 0, time: null }

describe('seasons', () => {
  it('uses meteorological seasons, so December is winter', () => {
    expect(seasonOf(at('2026-12-16T12:00'))).toBe('winter')
    expect(seasonOf(at('2026-01-20T12:00'))).toBe('winter')
    expect(seasonOf(at('2026-02-28T12:00'))).toBe('winter')
    expect(seasonOf(at('2026-03-01T12:00'))).toBe('spring')
    expect(seasonOf(at('2026-05-31T12:00'))).toBe('spring')
    expect(seasonOf(at('2026-06-01T12:00'))).toBe('summer')
    expect(seasonOf(at('2026-08-31T12:00'))).toBe('summer')
    expect(seasonOf(at('2026-09-01T12:00'))).toBe('autumn')
    expect(seasonOf(at('2026-11-30T12:00'))).toBe('autumn')
  })
  it('reads the month in Uzbek local time, not UTC', () => {
    // 21:00 UTC on 30 Nov is already 02:00 on 1 December in Tashkent.
    expect(seasonOf(new Date('2026-11-30T21:00:00Z'))).toBe('winter')
    expect(seasonOf(new Date('2026-11-30T18:00:00Z'))).toBe('autumn')
  })
  it('there are exactly eight themes', () => {
    expect(THEME_IDS).toHaveLength(8)
    expect(new Set(THEME_IDS).size).toBe(8)
  })
})

describe('WMO weather codes', () => {
  it('maps the families', () => {
    expect(interpretCode(0).condition).toBe('clear')
    expect(interpretCode(3).condition).toBe('cloudy')
    expect(interpretCode(45).fog).toBe(true)
    expect(interpretCode(63).rain).toBeGreaterThan(0)
    expect(interpretCode(73).snow).toBeGreaterThan(0)
    expect(interpretCode(95).thunder).toBe(true)
    expect(interpretCode(99).thunder).toBe(true)
  })
  it('heavier means more particles', () => {
    expect(interpretCode(65).rain).toBeGreaterThan(interpretCode(61).rain)
    expect(interpretCode(75).snow).toBeGreaterThan(interpretCode(71).snow)
    expect(interpretCode(55).rain).toBeGreaterThan(interpretCode(51).rain)
  })
  it('every code in the table gives a sensible answer, and nothing falls and is clear at once', () => {
    for (const code of [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) {
      const k = interpretCode(code)
      expect(k.rain).toBeGreaterThanOrEqual(0)
      expect(k.rain).toBeLessThanOrEqual(1)
      expect(k.snow).toBeLessThanOrEqual(1)
      if (k.rain > 0 || k.snow > 0) expect(k.condition).not.toBe('clear')
    }
  })
  it('an unknown code degrades to cloudy rather than throwing', () => {
    expect(interpretCode(1234).condition).toBe('cloudy')
  })
})

describe('wind', () => {
  it('thresholds', () => {
    expect(windOf(5, 8)).toBe('calm')
    expect(windOf(20, null)).toBe('breezy')
    expect(windOf(35, null)).toBe('windy')
  })
  it('gusts count: a calm average with violent gusts is not calm', () => {
    expect(windOf(10, 60)).toBe('windy')
  })
})

describe('sceneFor', () => {
  it('no weather → season and daylight only, and says it does not know', () => {
    const s = sceneFor({ at: at('2026-12-16T12:00'), ...TASH, weather: null })
    expect(s.id).toBe('winter-day')
    expect(s.known).toBe(false)
    expect(s.rain + s.snow).toBe(0)
  })
  it('daylight comes from the sun, not the weather feed', () => {
    expect(sceneFor({ at: at('2026-12-16T06:15'), ...TASH, weather: base }).id).toBe('winter-night')
    expect(sceneFor({ at: at('2026-12-16T12:00'), ...TASH, weather: base }).id).toBe('winter-day')
    expect(sceneFor({ at: at('2026-07-01T20:00'), ...TASH, weather: base }).id).toBe('summer-day')
  })
  it('a manual night choice wins over the sun', () => {
    expect(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: base, night: true }).id).toBe('summer-night')
    expect(sceneFor({ at: at('2026-07-01T00:30'), ...TASH, weather: base, night: false }).id).toBe('summer-day')
  })
  it('snow', () => {
    const s = sceneFor({ at: at('2026-12-16T12:00'), ...TASH, weather: { ...base, code: 73 } })
    expect(s.condition).toBe('snow')
    expect(s.snow).toBeGreaterThan(0)
    expect(s.rain).toBe(0)
  })
  it('dust only counts when nothing is falling and the air really is dusty', () => {
    expect(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: { ...base, dust: DUST_THRESHOLD } }).dust).toBe(true)
    expect(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: { ...base, dust: DUST_THRESHOLD - 1 } }).dust).toBe(false)
    expect(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: { ...base, dust: 500, code: 63 } }).dust).toBe(false)
  })
  it('cloud cover drives the clouds, with the code as the fallback', () => {
    expect(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: { ...base, cloud: 60 } }).clouds).toBeCloseTo(0.6)
    expect(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: { ...base, cloud: null, code: 3 } }).clouds).toBeGreaterThan(0.5)
  })
})

describe('words and icons', () => {
  const sc = (w: Partial<Weather>, when = '2026-07-01T12:00') =>
    sceneFor({ at: at(when), ...TASH, weather: { ...base, ...w } })

  it('temperatures use a real minus sign and round', () => {
    expect(formatTemp(3.4)).toBe('3°C')
    expect(formatTemp(-3.9)).toBe('−4°C')
    expect(formatTemp(-0.2)).toBe('0°C')
    expect(formatTemp(0)).toBe('0°C')
  })
  it('describes the sky in the site\'s orthography', () => {
    expect(describeScene(sc({ code: 0 }))).toBe('Oçiq')
    expect(describeScene(sc({ code: 2, cloud: 50 }))).toBe('Qisman bulutli')
    expect(describeScene(sc({ code: 3, cloud: 100 }))).toBe('Bulutli')
    expect(describeScene(sc({ code: 61 }))).toBe('Yengil yömğir')
    expect(describeScene(sc({ code: 65 }))).toBe('Jala')
    expect(describeScene(sc({ code: 73 }))).toBe('Qor')
    expect(describeScene(sc({ code: 75 }))).toBe('Qalin qor')
    expect(describeScene(sc({ code: 45 }))).toBe('Tuman')
    expect(describeScene(sc({ code: 95 }))).toBe('Momaqaldiroq')
    expect(describeScene(sc({ wind: 40 }))).toBe('Şamolli')
    expect(describeScene(sc({ dust: 300 }))).toBe('Çang-tözon')
  })
  it('says nothing when it does not know', () => {
    expect(describeScene(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: null }))).toBe('')
  })
  it('night shows a moon where day shows a sun', () => {
    expect(iconFor(sc({ code: 0 }, '2026-07-01T12:00'))).toBe('☀️')
    expect(iconFor(sc({ code: 0 }, '2026-07-01T01:00'))).toBe('🌙')
    expect(iconFor(sc({ code: 73 }))).toBe('❄️')
  })
})

describe('?scene= preview', () => {
  it('parses a season, a time and a weather', () => {
    expect(parsePreview('winter-night-snow')).toMatchObject({ season: 'winter', night: true, condition: 'snow' })
    expect(parsePreview('summer-day-clear')).toMatchObject({ season: 'summer', night: false, condition: 'clear' })
    expect(parsePreview('autumn windy')).toMatchObject({ season: 'autumn', wind: 'windy' })
  })
  it('ignores nonsense', () => {
    expect(parsePreview('banana')).toBeNull()
    expect(parsePreview('')).toBeNull()
  })
})
