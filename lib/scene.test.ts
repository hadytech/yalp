import { describe, it, expect } from 'vitest'
import {
  seasonOf, interpretCode, windOf, sceneFor, formatTemp, describeScene, iconFor,
  THEME_IDS, DUST_THRESHOLD, type Weather,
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
  it('names the sky', () => {
    expect(describeScene(sc({ code: 0 }))).toBe('clear')
    expect(describeScene(sc({ code: 2, cloud: 50 }))).toBe('partly')
    expect(describeScene(sc({ code: 3, cloud: 100 }))).toBe('cloudy')
    expect(describeScene(sc({ code: 61 }))).toBe('drizzle')
    expect(describeScene(sc({ code: 63 }))).toBe('rain')
    expect(describeScene(sc({ code: 65 }))).toBe('downpour')
    expect(describeScene(sc({ code: 73 }))).toBe('snow')
    expect(describeScene(sc({ code: 75 }))).toBe('heavysnow')
    expect(describeScene(sc({ code: 45 }))).toBe('fog')
    expect(describeScene(sc({ code: 95 }))).toBe('thunder')
    expect(describeScene(sc({ wind: 40 }))).toBe('windy')
    expect(describeScene(sc({ dust: 300 }))).toBe('dust')
  })
  it('every word it can return has text in all three languages', () => {
    const words = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'downpour', 'snow', 'heavysnow', 'thunder', 'windy', 'dust']
    for (const w of words) for (const [l, d] of Object.entries({ uz, en, ar })) expect((d as Record<string, string>)[`weather.${w}`], `${l}:${w}`).toBeTruthy()
  })
  it('the Uzbek words are in the site\'s orthography', () => {
    expect(uz['weather.clear']).toBe('Oçiq')
    expect(uz['weather.rain']).toBe('Yömğir')
    expect(uz['weather.dust']).toBe('Çang-tözon')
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

import { uz } from './i18n/uz'
import { en } from './i18n/en'
import { ar } from './i18n/ar'
import { skyTint, sceneCityFromRoute, activeOverride, makeOverride } from './scene'
import { parsePreview } from './scene-preview'

describe('skyTint', () => {
  const sc = (w: Partial<Weather>) => sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: { ...base, ...w } })
  it('picks the most dramatic thing in the sky', () => {
    expect(skyTint(sc({ code: 95 }))).toBe('storm')
    expect(skyTint(sc({ code: 73 }))).toBe('snow')
    expect(skyTint(sc({ code: 63 }))).toBe('rain')
    expect(skyTint(sc({ dust: 400 }))).toBe('dust')
    expect(skyTint(sc({ code: 45 }))).toBe('fog')
    expect(skyTint(sc({ code: 3, cloud: 100 }))).toBe('cloudy')
  })
  it('a clear sky has no tint, and neither does not knowing', () => {
    expect(skyTint(sc({ code: 0, cloud: 5 }))).toBeNull()
    expect(skyTint(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: null }))).toBeNull()
  })
})

describe('which city a URL is about', () => {
  const cities = ['toshkent', 'xorazm']
  const city = (p: string, q: Record<string, unknown> = {}) => sceneCityFromRoute(p, q, cities, 'toshkent')
  it('a city in the path wins', () => {
    expect(city('/xorazm')).toBe('xorazm')
    expect(city('/xorazm/kategoriya/talim')).toBe('xorazm')
    expect(city('/xorazm/xiva-shahri/diqqatga-sazovor')).toBe('xorazm')
  })
  it('the default city, and the pages that do not name one', () => {
    expect(city('/')).toBe('toshkent')
    expect(city('/kategoriya/talim')).toBe('toshkent')
    expect(city('/b/chorsu-bozori')).toBe('toshkent')
    expect(city('/tuman/xiva-shahri')).toBe('toshkent') // the page itself corrects this
  })
  it('search names its city in the query', () => {
    expect(city('/qidiruv', { shahar: 'xorazm' })).toBe('xorazm')
    expect(city('/qidiruv', { shahar: ['xorazm'] })).toBe('xorazm')
    expect(city('/qidiruv', { shahar: 'hamma' })).toBe('toshkent')
    expect(city('/qidiruv', { shahar: 'atlantis' })).toBe('toshkent')
  })
  it('a path that merely starts with a city name is not that city', () => {
    expect(city('/xorazmiy')).toBe('toshkent')
  })
})

describe('manual day/night choice', () => {
  const now = at('2026-07-01T12:00').getTime()
  it('is honoured until it lapses', () => {
    const o = makeOverride(true, new Date(now + 1000))
    expect(activeOverride(JSON.stringify(o), now)).toEqual(o)
    expect(activeOverride(JSON.stringify(o), now + 2000)).toBeNull()
  })
  it('round-trips both directions', () => {
    expect(makeOverride(true, new Date(5)).t).toBe('dark')
    expect(makeOverride(false, new Date(5)).t).toBe('light')
  })
  it('ignores anything that is not a choice', () => {
    for (const bad of [null, '', 'dark', '{', '[]', '{"t":"blue","until":9e15}', '{"t":"dark"}']) {
      expect(activeOverride(bad, now), String(bad)).toBeNull()
    }
  })
})

import { applyPreview } from './scene'

describe('applyPreview', () => {
  const real = sceneFor({ at: at('2026-12-16T12:00'), ...TASH, weather: { ...base, code: 61 } }) // drizzle
  it('no preview leaves the scene alone', () => {
    expect(applyPreview(real, null)).toBe(real)
  })
  it('a season and a time recompute the theme id', () => {
    const s = applyPreview(real, parsePreview('summer-night'))
    expect(s.id).toBe('summer-night')
    expect(s.season).toBe('summer')
    expect(s.night).toBe(true)
  })
  it('naming a weather replaces the real one', () => {
    const s = applyPreview(real, parsePreview('winter-night-snow'))
    expect(s.snow).toBeGreaterThan(0)
    expect(s.rain).toBe(0) // tonight's drizzle is gone
    expect(s.id).toBe('winter-night')
  })
  it('a preview that names only a time keeps the real weather', () => {
    const s = applyPreview(real, parsePreview('night'))
    expect(s.rain).toBeGreaterThan(0)
    expect(s.night).toBe(true)
  })
  it('previews are always "known", so the effects show', () => {
    expect(applyPreview(sceneFor({ at: at('2026-07-01T12:00'), ...TASH, weather: null }), parsePreview('storm')).known).toBe(true)
  })
})
