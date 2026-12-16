import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { REGION_SLUGS } from './uzregions'
import { whereIs, type Fc } from './geolookup'

const read = <T>(f: string) => JSON.parse(readFileSync(`public/geo/${f}`, 'utf8')) as T
type Props = Record<string, string | number | undefined>
type Fcol = { features: { properties: Props; geometry: { type: string; coordinates: number[][][][] } }[] }
const regions = read<Fcol>('uz-regions.geojson')
const districts = read<Fcol>('uz-districts.geojson')
const nature = read<Fcol>('uz-nature.geojson')
const index = read<{ items: { s: string; n: string; t: string; r?: string; a: number; p?: number; py?: number }[] }>('uz-index.json')

describe('the country data', () => {
  it('has all 14 regions and exactly those the site routes', () => {
    expect(regions.features.map((f) => f.properties.s).sort()).toEqual([...REGION_SLUGS].sort())
  })
  it('every district belongs to a known region, and slugs are unique', () => {
    const slugs = new Set(REGION_SLUGS as readonly string[])
    const seen = new Set<string>()
    for (const d of districts.features) {
      expect(slugs.has(String(d.properties.r)), String(d.properties.s)).toBe(true)
      expect(seen.has(String(d.properties.s)), String(d.properties.s)).toBe(false)
      seen.add(String(d.properties.s))
    }
    for (const i of index.items) expect(i.n.trim().length).toBeGreaterThan(1)
    expect(districts.features.length).toBeGreaterThan(130)
  })
  it('every region has districts', () => {
    for (const s of REGION_SLUGS) expect(index.items.some((i) => i.t === 'district' && i.r === s), s).toBe(true)
  })
  it('areas are plausible: Karakalpakstan largest, Tashkent city smallest, the country about 449,000 km²', () => {
    const area = (s: string) => Number(regions.features.find((f) => f.properties.s === s)!.properties.a)
    expect(area('qoraqalpogiston')).toBeGreaterThan(150000)
    expect(area('toshkent')).toBeLessThan(900)
    const total = regions.features.reduce((s, f) => s + Number(f.properties.a), 0)
    expect(total).toBeGreaterThan(420000); expect(total).toBeLessThan(470000)
  })
  it('populations are recent and sum to the statistics committee total of 1 October 2026', () => {
    let sum = 0
    for (const f of regions.features) { expect(Number(f.properties.py)).toBeGreaterThanOrEqual(2026); sum += Number(f.properties.p) }
    expect(sum).toBe(39535225)
    for (const i of index.items) if (i.p) expect(i.py!).toBeGreaterThanOrEqual(2020)
  })
  it('Sirdaryo carries the proposed name Turon as an alternative, not a replacement', () => {
    const s = regions.features.find((f) => f.properties.s === 'sirdaryo')!
    expect(s.properties.alt).toBe('Turon')
    expect(String(s.properties.n)).toMatch(/Sirdaryo/)
  })
})

describe('where is a point', () => {
  const R = regions as unknown as Fc, D = districts as unknown as Fc
  it('finds Samarkand and Urgench', () => {
    expect(whereIs({ lat: 39.6542, lng: 66.9597 }, R, D).region?.s).toBe('samarqand')
    expect(whereIs({ lat: 41.5503, lng: 60.6334 }, R, D).region?.s).toBe('xorazm')
  })
  it('Tashkent city is an enclave of Tashkent region, and the smaller one wins', () => {
    const w = whereIs({ lat: 41.2995, lng: 69.2401 }, R, D)
    expect(w.region?.s).toBe('toshkent')
    expect(w.district?.s ?? '').not.toBe('')
  })
  it('a point far outside the country is nowhere', () => { expect(whereIs({ lat: 36, lng: 30 }, R, D)).toEqual({}) })
})

describe('natural features', () => {
  const by = (k: string) => nature.features.filter((f) => f.properties.k === k)
  it('includes the great rivers, the Aral Sea, lakes, peaks and waterfalls', () => {
    const names = new Set(by('river').map((f) => String(f.properties.n)))
    for (const r of ['Amudaryo', 'Sirdaryo']) expect(names.has(r), r).toBe(true)
    expect(by('sea').map((f) => f.properties.n)).toContain('Orol dengizi')
    expect(by('lake').length).toBeGreaterThanOrEqual(3)
    expect(by('peak').length).toBeGreaterThan(50)
    expect(by('falls').length).toBeGreaterThan(20)
  })
  it('elevations are sane: nothing above 5,000 m, Hazrati Sulton about 4,643 m', () => {
    for (const p of by('peak')) expect(Number(p.properties.ele ?? 0)).toBeLessThan(5000)
    const hs = by('peak').find((f) => /Hazrati/.test(String(f.properties.n)))
    expect(Number(hs?.properties.ele)).toBeGreaterThan(4500)
  })
})
