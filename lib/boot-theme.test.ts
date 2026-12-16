import { describe, it, expect } from 'vitest'
import { BOOT_SCRIPT, OVERRIDE_KEY } from './boot-theme'
import { isDay } from './sun'
import { seasonOf } from './scene'

const CITIES = {
  toshkent: { path: '/', lat: 41.2995, lng: 69.2401 },
  xorazm: { path: '/xorazm/kategoriya/talim', lat: 41.55, lng: 60.6333 },
}

/** Run the real script in a fake page, with a fixed clock and storage. */
function run(at: Date, path: string, stored: string | null = null) {
  const attrs: Record<string, string> = {}
  const document = { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } } }
  const location = { pathname: path }
  const localStorage = { getItem: (k: string) => (k === OVERRIDE_KEY ? stored : null) }
  // A Date whose "now" is `at`, but which still behaves as a Date.
  class FakeDate extends Date {
    constructor(...a: unknown[]) { super(...(a.length ? (a as [number]) : [at.getTime()])) }
  }
  new Function('document', 'location', 'localStorage', 'Date', BOOT_SCRIPT)(document, location, localStorage, FakeDate)
  return attrs
}

describe('boot script agrees with the real sun and calendar', () => {
  // Every 20 minutes across one day in each season, plus the awkward edges.
  const days = ['2026-01-15', '2026-03-20', '2026-04-30', '2026-06-21', '2026-08-31', '2026-09-22', '2026-11-30', '2026-12-21']
  for (const [name, c] of Object.entries(CITIES)) {
    it(`${name}: season and day/night match on ${days.length} days × 72 times`, () => {
      let checked = 0
      for (const day of days) {
        for (let min = 0; min < 1440; min += 20) {
          const at = new Date(`${day}T00:00:00+05:00`.replace('T00:00', `T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`))
          const got = run(at, c.path)
          const wantSeason = seasonOf(at)
          const wantTheme = isDay(at, c.lat, c.lng) ? 'light' : 'dark'
          expect(got['data-season'], `${name} ${at.toISOString()}`).toBe(wantSeason)
          expect(got['data-theme'], `${name} ${at.toISOString()}`).toBe(wantTheme)
          checked++
        }
      }
      expect(checked).toBe(days.length * 72)
    })
  }

  it('/xorazm… uses Urgench\'s sun, everything else Tashkent\'s', () => {
    // 08:00 on 16 Dec: Tashkent's sun is up (07:42), Urgench's is not (08:17).
    const at = new Date('2026-12-16T08:00:00+05:00')
    expect(run(at, '/')['data-theme']).toBe('light')
    expect(run(at, '/xorazm')['data-theme']).toBe('dark')
    expect(run(at, '/xorazm/kategoriya/savdo')['data-theme']).toBe('dark')
    expect(run(at, '/b/chorsu-bozori')['data-theme']).toBe('light')
    expect(run(at, '/xorazmiy')['data-theme']).toBe('light') // not the xorazm prefix
  })
})

describe('manual day/night choice', () => {
  const noon = new Date('2026-07-01T12:00:00+05:00')
  const later = noon.getTime() + 3600_000

  it('is applied while it is in force', () => {
    expect(run(noon, '/', JSON.stringify({ t: 'dark', until: later }))['data-theme']).toBe('dark')
    expect(run(new Date('2026-07-01T01:00:00+05:00'), '/', JSON.stringify({ t: 'light', until: new Date('2026-07-01T05:00:00+05:00').getTime() }))['data-theme']).toBe('light')
  })

  it('lapses at its end and the sun takes over again', () => {
    expect(run(noon, '/', JSON.stringify({ t: 'dark', until: noon.getTime() - 1 }))['data-theme']).toBe('light')
  })

  it('an old plain "dark" from the previous toggle no longer sticks forever', () => {
    expect(run(noon, '/', 'dark')['data-theme']).toBe('light')
    expect(run(noon, '/', '"dark"')['data-theme']).toBe('light')
  })

  it('garbage in storage is ignored', () => {
    for (const bad of ['{', 'null', '{"t":"purple","until":9999999999999}', '[]', '42']) {
      expect(run(noon, '/', bad)['data-theme'], bad).toBe('light')
    }
  })
})

describe('it never throws', () => {
  it('a storage that explodes leaves the sun in charge', () => {
    const attrs: Record<string, string> = {}
    new Function('document', 'location', 'localStorage', BOOT_SCRIPT)(
      { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } } },
      { pathname: '/' },
      { getItem: () => { throw new Error('private window') } },
    )
    expect(attrs['data-season']).toBeTruthy()
    expect(['light', 'dark']).toContain(attrs['data-theme'])
  })
  it('is small enough to inline in every page', () => {
    expect(BOOT_SCRIPT.length).toBeLessThan(1800)
  })
})

describe('language and direction before first paint', () => {
  const noon = new Date('2026-07-01T12:00:00+05:00')
  const storedLang = (l: string, at = noon.getTime()) => JSON.stringify({ l, at })
  /** Like run(), but with the language key set too. */
  function runLang(stored: string | null) {
    const attrs: Record<string, string> = {}
    const document = { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } } }
    class FakeDate extends Date { constructor(...a: unknown[]) { super(...(a.length ? (a as [number]) : [noon.getTime()])) } }
    new Function('document', 'location', 'localStorage', 'Date', BOOT_SCRIPT)(
      document, { pathname: '/' }, { getItem: (k: string) => (k === 'yalp-lang' ? stored : null) }, FakeDate)
    return attrs
  }
  it('an Arabic visitor gets right-to-left from the very first frame', () => {
    const a = runLang(storedLang('ar'))
    expect(a.lang).toBe('ar')
    expect(a.dir).toBe('rtl')
  })
  it('an English visitor gets lang=en and stays left-to-right', () => {
    const a = runLang(storedLang('en'))
    expect(a.lang).toBe('en')
    expect(a.dir).toBeUndefined()
  })
  it('nothing stored, or Uzbek, leaves the page as the server wrote it', () => {
    for (const s of [null, storedLang('uz'), 'garbage', '{']) {
      const a = runLang(s)
      expect(a.lang, String(s)).toBeUndefined()
      expect(a.dir, String(s)).toBeUndefined()
    }
  })
  it('a stale answer (older than a day) is not trusted before paint', () => {
    expect(runLang(storedLang('ar', noon.getTime() - 2 * 86_400_000)).dir).toBeUndefined()
  })
})
