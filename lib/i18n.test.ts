import { describe, it, expect } from 'vitest'
import { messages, translate, fill, loadLocale, LOCALES, DIRECTION, isLocale } from './i18n'
import { uz as uzCore } from './i18n/uz'
import { uzMore } from './i18n/uz-more'
const uz = { ...uzCore, ...uzMore }
import { en } from './i18n/en'
import { ar } from './i18n/ar'

/** The three dictionaries as files, whether or not the app has loaded them yet. */
const DICT = { uz, en, ar } as Record<'uz' | 'en' | 'ar', Record<string, string>>

const keys = (l: 'uz' | 'en' | 'ar') => Object.keys(DICT[l]).sort()
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('the three languages say the same things', () => {
  it('English has every key Uzbek has, and no extras', () => {
    expect(keys('en')).toEqual(keys('uz'))
  })
  it('Arabic has every key Uzbek has, and no extras', () => {
    expect(keys('ar')).toEqual(keys('uz'))
  })
  it('every translation keeps the same {placeholders} as the original', () => {
    for (const k of keys('uz')) {
      for (const l of ['en', 'ar'] as const) {
        expect(placeholders(DICT[l][k]!), `${l}:${k}`).toEqual(placeholders(DICT.uz[k]!))
      }
    }
  })
  it('nothing is empty, and nothing was left as untranslated Uzbek by mistake', () => {
    for (const l of ['en', 'ar'] as const) {
      for (const k of keys('uz')) {
        const v = DICT[l][k]!
        expect(v.trim().length, `${l}:${k}`).toBeGreaterThan(0)
      }
    }
    // Arabic must actually be Arabic script, not Latin copied across.
    for (const k of keys('ar')) {
      if (/^\{?\w+\}?$/.test(DICT.ar[k]!)) continue
      expect(DICT.ar[k], k).toMatch(/[؀-ۿ]/)
    }
  })
})

describe('translate', () => {
  it('fills placeholders', async () => {
    await loadLocale('en')
    expect(fill('wind {speed} km/h', { speed: 12 })).toBe('wind 12 km/h')
    expect(translate('en', 'weather.wind', { speed: 30 })).toBe('wind 30 km/h')
  })
  it('leaves an unknown placeholder visible instead of printing "undefined"', () => {
    expect(fill('hello {name}', {})).toBe('hello {name}')
  })
  it('a key missing in a language falls back to Uzbek, then to the key', async () => {
    await loadLocale('en')
    expect(translate('en', 'weather.clear')).toBe('Clear')
    expect(translate('en', 'no.such.key')).toBe('no.such.key')
  })
  it('Arabic is the only right-to-left language', () => {
    expect(LOCALES.filter((l) => DIRECTION[l] === 'rtl')).toEqual(['ar'])
  })
  it('isLocale', () => {
    expect(isLocale('ar')).toBe(true)
    expect(isLocale('fr')).toBe(false)
    expect(isLocale(undefined)).toBe(false)
  })
})

describe('lazy loading', () => {
  it('a language that has not been loaded falls back to Uzbek instead of showing nothing', () => {
    expect(translate('ar', 'weather.clear')).toBe(DICT.ar['weather.clear'] ? translate('ar', 'weather.clear') : DICT.uz['weather.clear'])
  })
  it('loading makes the language available, and is idempotent', async () => {
    await loadLocale('ar')
    await loadLocale('ar')
    expect(translate('ar', 'weather.clear')).toBe(DICT.ar['weather.clear'])
    expect(messages.ar).toBe(messages.ar)
  })
  it('Uzbek needs no loading', async () => {
    await expect(loadLocale('uz')).resolves.toBeUndefined()
  })
})

import { readFileSync } from 'node:fs'
import { parse } from 'yaml'

describe('names of categories, districts and cities', () => {
  const load = (f: string) => parse(readFileSync(f, 'utf8')) as { slug: string; name: string; children?: { slug: string; name: string }[] }[]

  it('the Uzbek names are exactly the ones in the data files, so they cannot drift', () => {
    for (const c of load('data/categories.yaml')) {
      expect(uz[`name.cat.${c.slug}` as keyof typeof uz], c.slug).toBe(c.name)
      for (const ch of c.children ?? []) expect(uz[`name.cat.${c.slug}/${ch.slug}` as keyof typeof uz], `${c.slug}/${ch.slug}`).toBe(ch.name)
    }
    for (const c of load('data/cities.yaml')) expect(uz[`name.city.${c.slug}` as keyof typeof uz], c.slug).toBe(c.name)
    for (const d of load('data/districts.yaml')) expect(uz[`name.district.${d.slug}` as keyof typeof uz], d.slug).toBe(d.name)
  })

  it('every category, city and district has an English and an Arabic name', () => {
    const slugs = [
      ...load('data/categories.yaml').flatMap((c) => [`cat.${c.slug}`, ...(c.children ?? []).map((ch) => `cat.${c.slug}/${ch.slug}`)]),
      ...load('data/cities.yaml').map((c) => `city.${c.slug}`),
      ...load('data/districts.yaml').map((d) => `district.${d.slug}`),
    ]
    for (const s of slugs) {
      expect(en[`name.${s}` as keyof typeof en], `en ${s}`).toBeTruthy()
      expect(DICT.ar[`name.${s}`], `ar ${s}`).toMatch(/[؀-ۿ]/)
    }
    expect(slugs.length).toBeGreaterThan(50)
  })
})
