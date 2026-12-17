import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'

describe('renamed metro stations keep their old addresses', () => {
  const cfg = readFileSync('nuxt.config.ts', 'utf8')
  for (const [from, to] of [['almas', 'olmos'], ['tolarik', 'tolariq'], ['qipchok', 'qipchoq'], ['mingorik', 'ming-orik']] as const) {
    it(`${from} → ${to}`, () => {
      expect(cfg).toContain(`'/b/${from}-metro-bekati': { redirect: { to: '/b/${to}-metro-bekati'`)
      expect(existsSync(`data/businesses/${to}-metro-bekati.yaml`), 'the new page exists').toBe(true)
      expect(existsSync(`data/businesses/${from}-metro-bekati.yaml`), 'the old one is gone').toBe(false)
    })
  }
})
