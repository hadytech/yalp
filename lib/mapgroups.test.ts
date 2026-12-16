import { describe, it, expect } from 'vitest'
import { groupOf, GROUPS } from './mapgroups'

describe('map layers', () => {
  it('has the eight layers the map offers, each with an icon and a label key', () => {
    expect(GROUPS.map((g) => g.key)).toEqual(['transport', 'university', 'school', 'kindergarten', 'market', 'chain', 'coffee', 'mosque'])
    for (const g of GROUPS) { expect(g.icon).toBeTruthy(); expect(g.label).toMatch(/^map\./) }
  })

  it('puts each kind of place in its layer', () => {
    expect(groupOf('transport/metro')).toBe('transport')
    expect(groupOf('transport/aeroport')).toBe('transport')
    expect(groupOf('talim/universitet')).toBe('university')
    expect(groupOf('talim/kollej')).toBe('university')
    expect(groupOf('talim/maktab')).toBe('school')
    expect(groupOf('talim/bogcha')).toBe('kindergarten')
    expect(groupOf('savdo/bozor')).toBe('market')
    expect(groupOf('savdo/supermarket')).toBe('market')
    expect(groupOf('ovqatlanish/qahvaxona')).toBe('coffee')
    expect(groupOf('diqqatga-sazovor/masjid')).toBe('mosque')
  })

  it('a food place is a chain only when its name is a known chain', () => {
    expect(groupOf('ovqatlanish/fast-food', 'Evos')).toBe('chain')
    expect(groupOf('ovqatlanish/fast-food', "Max Way")).toBe('chain')
    expect(groupOf('ovqatlanish/restoran', 'Plov markazi')).toBeNull()
  })

  it('leaves everything else off the map layers', () => {
    expect(groupOf('gozallik/salon', 'Salon')).toBeNull()
    expect(groupOf('sogliq/dorixona', 'Apteka')).toBeNull()
  })
})
