import { describe, it, expect } from 'vitest'
import { localeForCountry, countryFromHeaders, AFRICAN_COUNTRIES } from './locale'

describe('Uzbek: the Turkic countries, China and Russia', () => {
  for (const [code, name] of [['UZ', 'Uzbekistan'], ['TR', 'Türkiye'], ['AZ', 'Azerbaijan'], ['KZ', 'Kazakhstan'], ['KG', 'Kyrgyzstan'], ['TM', 'Turkmenistan'], ['CN', 'China'], ['RU', 'Russia']]) {
    it(name, () => expect(localeForCountry(code)).toBe('uz'))
  }
})

describe('Arabic: the Arab world, the Persian-speaking countries, all of Africa', () => {
  const arab = ['SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'YE', 'IQ', 'SY', 'JO', 'LB', 'PS', 'EG', 'LY', 'TN', 'DZ', 'MA', 'MR', 'SD', 'SO', 'DJ', 'KM']
  for (const c of arab) it(`Arab League: ${c}`, () => expect(localeForCountry(c)).toBe('ar'))
  for (const c of ['IR', 'AF', 'TJ']) it(`Persian: ${c}`, () => expect(localeForCountry(c)).toBe('ar'))

  it('every African country, all 54 of them', () => {
    expect(AFRICAN_COUNTRIES).toHaveLength(54)
    for (const c of AFRICAN_COUNTRIES) expect(localeForCountry(c), c).toBe('ar')
  })
  it('including the ones that are not Arab: Nigeria, Kenya, South Africa, Ethiopia, Ghana', () => {
    for (const c of ['NG', 'KE', 'ZA', 'ET', 'GH', 'SN', 'TZ', 'UG']) expect(localeForCountry(c), c).toBe('ar')
  })
})

describe('English: everywhere else', () => {
  for (const c of ['US', 'GB', 'DE', 'FR', 'IN', 'PK', 'JP', 'BR', 'AU', 'CA', 'KR', 'ID', 'IL', 'UA', 'GE', 'AM', 'MN', 'PL', 'IT', 'ES', 'MX', 'CY']) {
    it(c, () => expect(localeForCountry(c)).toBe('en'))
  }
})

describe('the edges', () => {
  it('no country is Uzbek, the site\'s own language', () => {
    expect(localeForCountry(null)).toBe('uz')
    expect(localeForCountry(undefined)).toBe('uz')
    expect(localeForCountry('')).toBe('uz')
  })
  it('junk and non-countries are Uzbek too, never English by accident', () => {
    for (const c of ['XX', 'T1', 'ZZZ', '1', 'uzb', ' ', '??']) expect(localeForCountry(c), c).toBe('uz')
  })
  it('case and spaces do not matter', () => {
    expect(localeForCountry('eg')).toBe('ar')
    expect(localeForCountry(' us ')).toBe('en')
    expect(localeForCountry('Ru')).toBe('uz')
  })
  it('the lists never overlap in a way that changes an answer: Uzbek wins first', () => {
    // Nothing is in both today; this pins the order if that ever changes.
    expect(localeForCountry('TR')).toBe('uz')
  })
})

describe('reading the country from a host\'s headers', () => {
  const from = (h: Record<string, string>) => countryFromHeaders((n) => h[n])
  it('Vercel', () => expect(from({ 'x-vercel-ip-country': 'DE' })).toBe('DE'))
  it('Cloudflare', () => expect(from({ 'cf-ipcountry': 'eg' })).toBe('EG'))
  it('prefers Vercel when both are present', () => expect(from({ 'x-vercel-ip-country': 'US', 'cf-ipcountry': 'EG' })).toBe('US'))
  it('none, or nonsense, is null', () => {
    expect(from({})).toBeNull()
    expect(from({ 'x-vercel-ip-country': 'USA' })).toBeNull()
    expect(from({ 'x-vercel-ip-country': '' })).toBeNull()
  })
})
