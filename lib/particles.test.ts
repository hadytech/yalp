import { describe, it, expect } from 'vitest'
import { planCounts, populate, spawn, step, twinkle, MAX_PARTICLES, WIND_PX, type Particle } from './particles'
import { sceneFor, type Weather } from './scene'

const TASH = { lat: 41.2995, lng: 69.2401 }
const base: Weather = { temp: 10, feels: 8, code: 0, wind: 4, gust: 6, cloud: 5, dust: 0, time: null }
const at = (iso: string) => new Date(`${iso}:00+05:00`)
const sc = (w: Partial<Weather>, when = '2026-07-01T12:00') => sceneFor({ at: at(when), ...TASH, weather: { ...base, ...w } })

/** A repeatable "random": a tiny LCG, so failures are reproducible. */
function seeded(seed = 7): () => number {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
}

describe('what each weather asks for', () => {
  it('a clear day has nothing falling or blowing', () => {
    expect(planCounts(sc({}), 1280, 800)).toEqual({})
  })
  it('a clear winter day has a light snowfall as mood, much lighter than a real snowfall', () => {
    const mood = planCounts(sc({}, '2026-12-16T12:00'), 1280, 800)
    const real = planCounts(sc({ code: 75 }, '2026-12-16T12:00'), 1280, 800)
    expect(mood.snow).toBeGreaterThan(20)
    expect(mood.snow!).toBeLessThan(real.snow! / 2)
    expect(mood.rain).toBeUndefined()
  })
  it('no other season gets it', () => {
    for (const when of ['2026-04-10T12:00', '2026-07-10T12:00', '2026-10-10T12:00']) expect(planCounts(sc({}, when), 1280, 800).snow).toBeUndefined()
  })
  it('rain in winter is rain, not snow', () => {
    const p = planCounts(sc({ code: 63 }, '2026-12-16T12:00'), 1280, 800)
    expect(p.rain).toBeGreaterThan(50)
    expect(p.snow).toBeUndefined()
  })
  it('rain', () => {
    const p = planCounts(sc({ code: 63 }), 1280, 800)
    expect(p.rain).toBeGreaterThan(50)
    expect(p.snow).toBeUndefined()
  })
  it('snow', () => {
    const p = planCounts(sc({ code: 73 }, '2026-12-16T12:00'), 1280, 800)
    expect(p.snow).toBeGreaterThan(40)
    expect(p.rain).toBeUndefined()
  })
  it('heavier weather means more', () => {
    expect(planCounts(sc({ code: 65 }), 1280, 800).rain!).toBeGreaterThan(planCounts(sc({ code: 61 }), 1280, 800).rain!)
    expect(planCounts(sc({ code: 75 }), 1280, 800).snow!).toBeGreaterThan(planCounts(sc({ code: 71 }), 1280, 800).snow!)
  })
  it('dust', () => {
    expect(planCounts(sc({ dust: 400 }), 1280, 800).dust).toBeGreaterThan(30)
  })
  it('a windy day carries what the season has: leaves, petals, seeds', () => {
    expect(planCounts(sc({ wind: 45 }, '2026-10-10T12:00'), 1280, 800).leaf).toBeGreaterThan(0)
    expect(planCounts(sc({ wind: 45 }, '2026-04-10T12:00'), 1280, 800).petal).toBeGreaterThan(0)
    expect(planCounts(sc({ wind: 45 }, '2026-07-10T12:00'), 1280, 800).seed).toBeGreaterThan(0)
    // Winter has snow for that; wind alone is just lines.
    const w = planCounts(sc({ wind: 45 }, '2026-01-10T12:00'), 1280, 800)
    expect(w.leaf ?? 0).toBe(0)
    expect(w.streak).toBeGreaterThan(0)
  })
  it('wind lines only for real wind', () => {
    expect(planCounts(sc({ wind: 20 }), 1280, 800).streak).toBeUndefined()
    expect(planCounts(sc({ wind: 45 }), 1280, 800).streak).toBeGreaterThan(0)
  })
  it('debris does not blow through rain', () => {
    const p = planCounts(sc({ wind: 45, code: 63 }, '2026-10-10T12:00'), 1280, 800)
    expect(p.leaf ?? 0).toBe(0)
    expect(p.rain).toBeGreaterThan(0)
  })
  it('stars need a clear, dark, calm sky', () => {
    expect(planCounts(sc({}, '2026-07-01T00:30'), 1280, 800).star).toBeGreaterThan(30)
    expect(planCounts(sc({}, '2026-07-01T12:00'), 1280, 800).star).toBeUndefined()          // day
    expect(planCounts(sc({ cloud: 100, code: 3 }, '2026-07-01T00:30'), 1280, 800).star).toBeUndefined() // overcast
    expect(planCounts(sc({ code: 63 }, '2026-07-01T00:30'), 1280, 800).star).toBeUndefined()   // rain
  })
})

describe('size and limits', () => {
  it('a phone gets fewer than a desktop, but not none', () => {
    const phone = planCounts(sc({ code: 65 }), 390, 800).rain!
    const desk = planCounts(sc({ code: 65 }), 1920, 1080).rain!
    expect(phone).toBeGreaterThan(40)
    expect(phone).toBeLessThan(desk)
  })
  it('never more than the ceiling, however much is going on', () => {
    const worst = sc({ code: 99, wind: 80, dust: 900 }, '2026-10-10T00:30')
    const total = Object.values(planCounts(worst, 3840, 2160)).reduce((a, b) => a + (b ?? 0), 0)
    expect(total).toBeLessThanOrEqual(MAX_PARTICLES)
    expect(populate(worst, 3840, 2160, seeded()).length).toBeLessThanOrEqual(MAX_PARTICLES)
  })
  it('populate makes exactly the planned number', () => {
    const s = sc({ code: 63 })
    expect(populate(s, 800, 600, seeded()).length).toBe(planCounts(s, 800, 600).rain)
  })
})

describe('motion', () => {
  const run = (s: ReturnType<typeof sc>, seconds = 20, w = 800, h = 600) => {
    const rand = seeded(3)
    const ps = populate(s, w, h, rand)
    for (let i = 0; i < seconds * 30; i++) step(ps, 1 / 30, w, h, i / 30, rand)
    return ps
  }

  it('rain falls fast, snow falls slowly', () => {
    expect(spawn('rain', 800, 600, sc({ code: 63 }), seeded()).vy).toBeGreaterThan(500)
    expect(spawn('snow', 800, 600, sc({ code: 73 }), seeded()).vy).toBeLessThan(100)
  })
  it('wind pushes things sideways, harder when stronger', () => {
    const breezy = spawn('rain', 800, 600, sc({ code: 63, wind: 20 }), seeded()).vx
    const windy = spawn('rain', 800, 600, sc({ code: 63, wind: 50 }), seeded()).vx
    const calm = spawn('rain', 800, 600, sc({ code: 63, wind: 3 }), seeded()).vx
    expect(calm).toBe(WIND_PX.calm * 0.55)
    expect(windy).toBeGreaterThan(breezy)
    expect(breezy).toBeGreaterThan(calm)
  })
  it('everything stays on or near the screen forever', () => {
    for (const s of [sc({ code: 65, wind: 50 }), sc({ code: 75 }, '2026-12-16T12:00'), sc({ dust: 500, wind: 50 }), sc({ wind: 50 }, '2026-10-10T12:00')]) {
      const ps = run(s)
      expect(ps.length).toBeGreaterThan(0)
      for (const p of ps) {
        expect(p.x).toBeGreaterThan(-100)
        expect(p.x).toBeLessThan(900)
        expect(p.y).toBeGreaterThan(-100)
        expect(p.y).toBeLessThan(700)
      }
    }
  })
  it('the count never changes: particles are recycled, not lost', () => {
    const s = sc({ code: 63 })
    expect(run(s, 30).length).toBe(planCounts(s, 800, 600).rain)
  })
  it('stars stay exactly where they were put', () => {
    const rand = seeded(5)
    const s = sc({}, '2026-07-01T00:30')
    const ps = populate(s, 800, 600, rand)
    const before = ps.map((p: Particle) => [p.x, p.y])
    for (let i = 0; i < 100; i++) step(ps, 1 / 30, 800, 600, i, rand)
    expect(ps.map((p: Particle) => [p.x, p.y])).toEqual(before)
    expect(Math.max(...ps.map((p: Particle) => p.y))).toBeLessThan(600 * 0.66 + 1)
  })
  it('twinkling stays visible and bounded', () => {
    const star = spawn('star', 800, 600, sc({}, '2026-07-01T00:30'), seeded())
    for (let t = 0; t < 20; t += 0.37) {
      const a = twinkle(star, t)
      expect(a).toBeGreaterThanOrEqual(0.15)
      expect(a).toBeLessThanOrEqual(1)
    }
  })
})
