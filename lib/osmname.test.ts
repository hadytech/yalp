import { describe, it, expect } from 'vitest'
import { nameFromTags } from './osmname'

describe('the name a listing shows', () => {
  it('prefers an Uzbek Latin name and folds it into the site alphabet', () => {
    expect(nameFromTags({ 'name:uz': "Qo'shko'pir tumani markazi", name: 'Кўшкўпир' })?.name).toBe('Qöşköpir tumani markazi')
  })
  it('falls back to English, then the plain name', () => {
    expect(nameFromTags({ 'name:en': 'Central Park', name: 'Центральный парк' })?.name).toBe('Central Park')
    expect(nameFromTags({ name: 'Korzinka' })?.name).toBe('Korzinka')
  })
  it('converts a Cyrillic-only name rather than dropping the place', () => {
    const n = nameFromTags({ name: 'Хоразм' })
    expect(n?.name).toBe('Xorazm')
    expect(n?.converted).toBe(true)
  })
  it('does not turn English words into Uzbek spelling', () => {
    expect(nameFromTags({ name: 'Get Club Innovation language school' })?.name).toBe('Get Club Innovation language school')
  })
  it('a place with no name has none', () => { expect(nameFromTags({ amenity: 'cafe' })).toBeNull() })
})
