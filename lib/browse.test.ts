import { describe, it, expect } from 'vitest'
import {
  inCity, inDistrict, categoryPath, filterBrowsable, byName, initialCity, ALL_CITIES,
} from './browse'

describe('place names in Uzbek', () => {
  it('cities take the locative', () => {
    expect(inCity('Toşkent')).toBe('Toşkentdagi')
    expect(inCity('Xorazm')).toBe('Xorazmdagi')
  })
  it('a bare district name gets "tumani"', () => {
    expect(inDistrict('Çilonzor')).toBe('Çilonzor tumanidagi')
    expect(inDistrict('Tuproqqalʼa')).toBe('Tuproqqalʼa tumanidagi')
  })
  it('a name that already says what it is does not say it twice', () => {
    expect(inDistrict('Urganç tumani')).toBe('Urganç tumanidagi')
    expect(inDistrict('Xiva şahri')).toBe('Xiva şahridagi')
    expect(inDistrict('Urganç şahri')).not.toMatch(/tumani.*tumani|şahri.*tumani/)
  })
})

describe('category URLs', () => {
  it('the default city keeps the short URL', () => {
    expect(categoryPath(undefined, 'toshkent', 'talim')).toBe('/kategoriya/talim')
    expect(categoryPath('toshkent', 'toshkent', 'talim')).toBe('/kategoriya/talim')
  })
  it('another city carries its slug in the path, never in the query', () => {
    expect(categoryPath('xorazm', 'toshkent', 'talim')).toBe('/xorazm/kategoriya/talim')
    expect(categoryPath('xorazm', 'toshkent', 'talim')).not.toContain('?')
  })
})

const docs = [
  { id: 'a', name: 'Zafar', city: 'toshkent', districtSlug: 'chilonzor', categoryTop: 'savdo' },
  { id: 'b', name: 'Alisher', city: 'toshkent', districtSlug: 'yunusobod', categoryTop: 'talim' },
  { id: 'c', name: 'Mamun', city: 'xorazm', districtSlug: 'xiva-shahri', categoryTop: 'talim' },
  { id: 'd', name: 'Beruniy', city: 'xorazm', districtSlug: 'urganch-shahri', categoryTop: 'talim' },
]

describe('filtering', () => {
  it('no filter keeps everything', () => {
    expect(filterBrowsable(docs, {})).toHaveLength(4)
  })
  it('by city', () => {
    expect(filterBrowsable(docs, { city: 'xorazm' }).map((d) => d.id)).toEqual(['c', 'd'])
  })
  it('"hamma" means every city, not a city called hamma', () => {
    expect(filterBrowsable(docs, { city: ALL_CITIES })).toHaveLength(4)
  })
  it('by category, across cities', () => {
    expect(filterBrowsable(docs, { city: ALL_CITIES, category: 'talim' }).map((d) => d.id)).toEqual(['b', 'c', 'd'])
  })
  it('by district', () => {
    expect(filterBrowsable(docs, { district: 'xiva-shahri' }).map((d) => d.id)).toEqual(['c'])
  })
  it('filters combine', () => {
    expect(filterBrowsable(docs, { city: 'xorazm', category: 'talim', district: 'urganch-shahri' }).map((d) => d.id)).toEqual(['d'])
    expect(filterBrowsable(docs, { city: 'toshkent', category: 'talim', district: 'xiva-shahri' })).toEqual([])
  })
  it('does not mutate its input', () => {
    const copy = [...docs]
    filterBrowsable(docs, { city: 'xorazm' })
    expect(docs).toEqual(copy)
  })
})

describe('ordering', () => {
  it('alphabetical, without touching the original', () => {
    expect(byName(docs).map((d) => d.name)).toEqual(['Alisher', 'Beruniy', 'Mamun', 'Zafar'])
    expect(docs[0]!.name).toBe('Zafar')
  })
})

describe('which tab the search page opens on', () => {
  it('an explicit city always wins', () => {
    expect(initialCity('xorazm', false, 'toshkent')).toBe('xorazm')
    expect(initialCity('xorazm', true, 'toshkent')).toBe('xorazm')
  })
  it('browsing with no city opens on the default city', () => {
    expect(initialCity(undefined, false, 'toshkent')).toBe('toshkent')
  })
  it('searching with no city looks everywhere', () => {
    expect(initialCity(undefined, true, 'toshkent')).toBe(ALL_CITIES)
  })
})
