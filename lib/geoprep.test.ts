import { describe, it, expect } from 'vitest'
import { stitch, simplifyLine, simplifyRing, roundRing, ringAreaKm2, centroid, bboxOf, type Ring } from './geoprep'

describe('stitching ways into rings', () => {
  it('joins fragments end to end', () => {
    const rings = stitch([[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]])
    expect(rings).toHaveLength(1)
    expect(rings[0]![0]).toEqual(rings[0]![rings[0]!.length - 1])
    expect(rings[0]).toHaveLength(5)
  })
  it('joins fragments that run the wrong way', () => {
    const rings = stitch([[[0, 0], [1, 0]], [[1, 1], [1, 0]], [[1, 1], [0, 1]], [[0, 0], [0, 1]]])
    expect(rings).toHaveLength(1)
    expect(ringAreaKm2(rings[0]!)).toBeGreaterThan(0)
  })
  it('keeps an already closed way as a ring and separates two islands', () => {
    const sq = (o: number): Ring => [[o, 0], [o + 1, 0], [o + 1, 1], [o, 1], [o, 0]]
    expect(stitch([sq(0), sq(5)])).toHaveLength(2)
  })
  it('drops a fragment that never closes rather than faking a closing line', () => {
    expect(stitch([[[0, 0], [1, 0]], [[1, 0], [1, 1]]])).toEqual([])
  })
})

describe('simplifying', () => {
  it('removes points that lie on the line', () => {
    const line = Array.from({ length: 50 }, (_, i) => [i, 0] as [number, number])
    expect(simplifyLine(line, 0.01)).toEqual([[0, 0], [49, 0]])
  })
  it('keeps a corner that matters and drops a wobble that does not', () => {
    const out = simplifyLine([[0, 0], [5, 0.001], [10, 0], [10, 10]], 0.01)
    expect(out).toEqual([[0, 0], [10, 0], [10, 10]])
  })
  it('does not collapse a closed ring', () => {
    const circle: Ring = Array.from({ length: 361 }, (_, i) => [Math.cos((i * Math.PI) / 180) * 5, Math.sin((i * Math.PI) / 180) * 5])
    circle[360] = circle[0]!
    const s = simplifyRing(circle, 0.05)
    expect(s.length).toBeGreaterThan(20)
    expect(s.length).toBeLessThan(200)
    expect(s[0]).toEqual(s[s.length - 1])
    // The area survives: within 2 % of the original.
    expect(Math.abs(ringAreaKm2(s) - ringAreaKm2(circle)) / ringAreaKm2(circle)).toBeLessThan(0.02)
  })
  it('gives up on a sliver rather than returning a line', () => {
    expect(simplifyRing([[0, 0], [1, 0], [0, 0]], 0.1)).toEqual([])
  })
  it('rounds and drops repeats', () => {
    expect(roundRing([[1.00004, 2.00004], [1.00001, 2.00002], [3.5, 4.5]], 3)).toEqual([[1, 2], [3.5, 4.5]])
  })
})

describe('measuring', () => {
  it('a one-degree square near Tashkent is about 9,200 km² (111.3·cos41.5° × 110.6)', () => {
    const sq: Ring = [[69, 41], [70, 41], [70, 42], [69, 42], [69, 41]]
    expect(ringAreaKm2(sq)).toBeGreaterThan(9000)
    expect(ringAreaKm2(sq)).toBeLessThan(9500)
  })
  it('finds a centroid inside a rectangle and the bounding box', () => {
    const r: Ring = [[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]]
    const c = centroid([r])
    expect(c[0]).toBeCloseTo(2, 5); expect(c[1]).toBeCloseTo(1, 5)
    expect(bboxOf([r])).toEqual([0, 0, 4, 2])
  })
})
