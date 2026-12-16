import { describe, it, expect } from 'vitest'
import { fit, bounds, pathOf, inRing, inFeature, districtAt, allPoints, type BoundaryFeature } from './geomap'
import { readFileSync } from 'node:fs'

const square = (x: number, y: number, s: number): [number, number][] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]
const feat = (slug: string, rings: [number, number][][], areaKm2?: number): BoundaryFeature =>
  ({ properties: { slug, areaKm2 }, geometry: { type: 'MultiPolygon', coordinates: [rings] } })

describe('projection', () => {
  it('latitude grows upward, so y shrinks as you go north', () => {
    const p = fit([69, 41, 70, 42], 600)
    expect(p.xy(69.5, 41.9)[1]).toBeLessThan(p.xy(69.5, 41.1)[1])
  })
  it('squeezes longitude by cos(latitude): a square degree is not drawn square', () => {
    const p = fit([69, 41, 70, 42], 600)
    // At 41.5°N a degree of longitude is ~75% of a degree of latitude.
    expect(p.height).toBeGreaterThan(p.width)
    expect(p.height / p.width).toBeCloseTo(1 / Math.cos(41.5 * Math.PI / 180), 1)
  })
  it('the box fills the viewBox within the margin', () => {
    const p = fit([69, 41, 70, 42], 600, 10)
    expect(p.xy(69, 42)).toEqual([10, 10])
    expect(p.xy(70, 41)[0]).toBeCloseTo(590, 0)
    expect(p.viewBox).toBe(`0 0 600 ${p.height}`)
  })
  it('does not divide by zero for a single point', () => {
    const p = fit([69, 41, 69, 41], 600)
    expect(Number.isFinite(p.height)).toBe(true)
  })
  it('bounds', () => expect(bounds([[1, 5], [3, 2], [2, 9]])).toEqual([1, 2, 3, 9]))
})

describe('paths', () => {
  it('draws every ring closed', () => {
    const d = pathOf(feat('a', [square(0, 0, 1)]), fit([0, 0, 1, 1], 100, 0))
    expect(d.startsWith('M')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
    expect((d.match(/M/g) ?? []).length).toBe(1)
  })
  it('a hole is a second ring in the same path', () => {
    const d = pathOf(feat('a', [square(0, 0, 4), square(1, 1, 1)]), fit([0, 0, 4, 4], 100, 0))
    expect((d.match(/M/g) ?? []).length).toBe(2)
  })
})

describe('point in boundary', () => {
  const ring = square(0, 0, 10)
  it('inside and outside', () => {
    expect(inRing(5, 5, ring)).toBe(true)
    expect(inRing(15, 5, ring)).toBe(false)
    expect(inRing(5, -1, ring)).toBe(false)
  })
  it('a hole is not inside', () => {
    const f = feat('donut', [square(0, 0, 10), square(4, 4, 2)])
    expect(inFeature(1, 1, f)).toBe(true)
    expect(inFeature(5, 5, f)).toBe(false)
  })
  it('the smallest containing boundary wins: a city inside a district is the city', () => {
    const district = feat('urganch', [square(0, 0, 10)], 475)
    const city = feat('urganch-shahri', [square(4, 4, 2)], 37)
    expect(districtAt(5, 5, [district, city])).toBe('urganch-shahri')
    expect(districtAt(1, 1, [district, city])).toBe('urganch')
    expect(districtAt(50, 50, [district, city])).toBeNull()
  })
})

describe('the real boundary file', () => {
  const geo = JSON.parse(readFileSync('public/geo/districts.json', 'utf8')) as { features: BoundaryFeature[] }
  const f = (slug: string) => geo.features.find((x) => x.properties.slug === slug)!

  it('has Tashkent\'s twelve districts and Khorezm\'s twelve shapes', () => {
    expect(geo.features.filter((x) => x.properties.city === 'toshkent')).toHaveLength(12)
    expect(geo.features.filter((x) => x.properties.city === 'xorazm')).toHaveLength(12)
  })
  it('known landmarks fall in the right district', () => {
    const tash = geo.features.filter((x) => x.properties.city === 'toshkent')
    const xor = geo.features.filter((x) => x.properties.city === 'xorazm')
    expect(districtAt(69.2350, 41.3267, tash)).toBe('shayxontohur')    // Chorsu bazaar
    expect(districtAt(69.2850, 41.3188, tash)).toBe('yunusobod')       // Oloy bazaar
    expect(districtAt(60.3598, 41.3781, xor)).toBe('xiva')             // Itchan Kala
    expect(districtAt(60.6333, 41.55, xor)).toBe('urganch-shahri')     // Urgench centre
  })
  it('every shape has at least one closed ring with real area', () => {
    for (const x of geo.features) {
      expect(x.geometry.coordinates.length, x.properties.slug).toBeGreaterThan(0)
      for (const [outer] of x.geometry.coordinates) { expect(outer!.length).toBeGreaterThan(3); expect(outer![0]).toEqual(outer![outer!.length - 1]) }
      expect(x.properties.areaKm2!, x.properties.slug).toBeGreaterThan(5)
    }
  })
  it('Tuproqqala no longer includes the stray shape in Turkmenistan', () => {
    const [min, , max] = [Math.min(...allPoints([f('tuproqqala')]).map((p) => p[0])), 0, Math.max(...allPoints([f('tuproqqala')]).map((p) => p[0]))]
    expect(max).toBeLessThan(61.6)
    expect(min).toBeGreaterThan(61)
  })
  it('stays small enough to ship', () => {
    expect(readFileSync('public/geo/districts.json').length).toBeLessThan(80_000)
  })
})
