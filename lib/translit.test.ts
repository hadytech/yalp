import { describe, it, expect } from 'vitest'
import { translit, nameKey } from './translit'

describe('Cyrillic to the site Latin', () => {
  it('converts Uzbek Cyrillic letters, keeping case', () => {
    expect(translit('Ўзбекистон')).toBe('Özbekiston')
    expect(translit('Хоразм')).toBe('Xorazm')
    expect(translit('Шовот')).toBe('Şovot')
    expect(translit('Чорсу')).toBe('Çorsu')
  })
  it('leaves Latin alone', () => { expect(translit('Korzinka 5')).toBe('Korzinka 5') })
})

describe('matching names across spellings', () => {
  it('official and new Latin spellings give the same key', () => {
    expect(nameKey("Qo'shko'pir")).toBe(nameKey('Qöşköpir'))
    expect(nameKey('Urganch dehqon bozori')).toBe(nameKey('Urganç dehqon bozori'))
    expect(nameKey('Shovot')).toBe(nameKey('Şovot'))
  })
  it('generic words are dropped so "tuman markazi" is the district itself', () => {
    expect(nameKey('Xonqa tuman markazi')).toBe(nameKey('Xonqa'))
    expect(nameKey('Gurlan avtostansiyasi')).toBe(nameKey('Gurlan'))
  })
  it('a name in brackets is a hint, not part of the name', () => {
    expect(nameKey('Cholish (Urganch tumani)')).toBe(nameKey('Cholish'))
  })
})
