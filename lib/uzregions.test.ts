import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { REGION_SLUGS } from './uzregions'

describe('regions of Uzbekistan', () => {
  it('there are fourteen: twelve viloyat, Karakalpakstan, Tashkent city', () => {
    expect(REGION_SLUGS).toHaveLength(14)
    expect(new Set(REGION_SLUGS).size).toBe(14)
  })
  it('nuxt.config prerenders a page for every one of them', () => {
    const cfg = readFileSync('nuxt.config.ts', 'utf8')
    for (const s of REGION_SLUGS) expect(cfg, s).toContain(`'${s}'`)
  })
})
