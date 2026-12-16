import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LIGHT, DARK, MINT, THEMES, SKY, TINTS, VEIL, mixHex, themesCss, contrast } from './brand'

/** Text needs 4.5:1; a border only has to be perceptible. */
const AA_TEXT = 4.5
const UI = 1.2

for (const [themeName, t] of Object.entries(THEMES)) {
  describe(`palette — ${themeName}`, () => {
    for (const ground of ['canvas', 'surface'] as const) {
      it(`ink reads on ${ground}`, () => {
        expect(contrast(t.ink, t[ground])).toBeGreaterThanOrEqual(AA_TEXT)
      })
      it(`muted reads on ${ground}`, () => {
        // Muted is used for real content — addresses, categories — not
        // decoration, so it is held to the same bar as any other text.
        expect(contrast(t.muted, t[ground])).toBeGreaterThanOrEqual(AA_TEXT)
      })
      it(`accent reads on ${ground}`, () => {
        expect(contrast(t.accent, t[ground])).toBeGreaterThanOrEqual(AA_TEXT)
      })
    }

    it('button label reads on the accent fill', () => {
      expect(contrast(t.accentInk, t.accent)).toBeGreaterThanOrEqual(AA_TEXT)
    })

    it('accent reads on its own soft tint (the open/closed pill)', () => {
      expect(contrast(t.accent, t.accentSoft)).toBeGreaterThanOrEqual(AA_TEXT)
    })

    it('borders are perceptible against the surface', () => {
      expect(contrast(t.line, t.surface)).toBeGreaterThanOrEqual(UI)
    })
  })
}

describe('stylesheet matches the brand', () => {
  const css = readFileSync(join(process.cwd(), 'app/assets/css/main.css'), 'utf8')

  /** Reads the tokens out of one CSS block. */
  function tokensIn(marker: string): Record<string, string> {
    const start = css.indexOf(marker)
    expect(start, `block not found: ${marker}`).toBeGreaterThan(-1)
    const block = css.slice(start, css.indexOf('}', start))
    return Object.fromEntries(
      [...block.matchAll(/--([a-z-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1]!, m[2]!.toUpperCase()]),
    )
  }

  const EXPECTED = {
    canvas: 'canvas', surface: 'surface', raised: 'raised',
    ink: 'ink', muted: 'muted', line: 'line',
    accent: 'accent', 'accent-ink': 'accentInk', 'accent-soft': 'accentSoft',
  } as const

  it('light tokens match lib/brand.ts', () => {
    const found = tokensIn('/* LIGHT-TOKENS */')
    for (const [cssName, key] of Object.entries(EXPECTED)) {
      expect(found[cssName], cssName).toBe(LIGHT[key as keyof typeof LIGHT].toUpperCase())
    }
  })

  it('dark tokens match lib/brand.ts', () => {
    const found = tokensIn('/* DARK-TOKENS */')
    for (const [cssName, key] of Object.entries(EXPECTED)) {
      expect(found[cssName], cssName).toBe(DARK[key as keyof typeof DARK].toUpperCase())
    }
  })
})

describe('MINT scale', () => {
  it('runs light to dark without a reversal', () => {
    const steps = Object.values(MINT)
    for (let i = 1; i < steps.length; i++) {
      expect(contrast(steps[i]!, '#FFFFFF')).toBeGreaterThan(contrast(steps[i - 1]!, '#FFFFFF'))
    }
  })
})

describe('the eight themes', () => {
  it('there are exactly eight, four seasons by day and night', () => {
    expect(Object.keys(THEMES).sort()).toEqual([
      'autumn-day', 'autumn-night', 'spring-day', 'spring-night',
      'summer-day', 'summer-night', 'winter-day', 'winter-night',
    ])
  })

  it('spring is the original mint identity, unchanged', () => {
    expect(THEMES['spring-day']).toBe(LIGHT)
    expect(THEMES['spring-night']).toBe(DARK)
  })

  it('every theme is its own: no two share an accent or a canvas', () => {
    const accents = Object.values(THEMES).map((t) => t.accent.toUpperCase())
    const canvases = Object.values(THEMES).map((t) => t.canvas.toUpperCase())
    expect(new Set(accents).size).toBe(8)
    expect(new Set(canvases).size).toBe(8)
  })

  it('day themes are light and night themes are dark', () => {
    const lum = (hex: string) => contrast(hex, '#000000')
    for (const [id, t] of Object.entries(THEMES)) {
      if (id.endsWith('-day')) expect(lum(t.canvas), id).toBeGreaterThan(15)
      else expect(lum(t.canvas), id).toBeLessThan(2)
    }
  })
})

describe('text stays readable over every sky', () => {
  /**
   * The page background is the theme's canvas laid over the sky at a given
   * opacity (the "veil"), and the sky is the theme's gradient with a
   * weather tint mixed in. This tries every combination — 8 themes ×
   * clear + 6 weathers × both ends of the gradient — at the MOST
   * transparent veil the page uses (the side rails), and requires every
   * text role to keep WCAG AA. Colour changes that break it fail here.
   */
  const worstVeil = Math.min(VEIL.main, VEIL.mobile, VEIL.rail)

  for (const [id, t] of Object.entries(THEMES)) {
    const night = id.endsWith('night')
    const skies = SKY[id as keyof typeof SKY]
    const conditions = [['clear', null], ...Object.entries(TINTS).map(([k, v]) => [k, night ? v.night : v.day] as const)] as const

    for (const [cond, tint] of conditions) {
      it(`${id} / ${cond}`, () => {
        for (const sky of skies) {
          const tinted = tint ? mixHex(sky, tint[0], tint[1]) : sky
          const bg = mixHex(t.canvas, tinted, 1 - worstVeil)
          expect(contrast(t.ink, bg), 'ink').toBeGreaterThanOrEqual(AA_TEXT)
          expect(contrast(t.muted, bg), 'muted').toBeGreaterThanOrEqual(AA_TEXT)
          expect(contrast(t.accent, bg), 'accent').toBeGreaterThanOrEqual(AA_TEXT)
        }
      })
    }
  }

  it('the sky is never the page: the veil is mostly opaque', () => {
    expect(VEIL.main).toBeGreaterThanOrEqual(0.85)
    expect(VEIL.mobile).toBeGreaterThanOrEqual(0.8)
    expect(VEIL.rail).toBeGreaterThanOrEqual(0.8)
  })
})

describe('themes.css', () => {
  it('is exactly what lib/brand.ts generates', () => {
    const onDisk = readFileSync(join(process.cwd(), 'app/assets/css/themes.css'), 'utf8')
    expect(onDisk, 'run `npm run themes`').toBe(themesCss())
  })

  it('defines every theme and every weather', () => {
    const css = themesCss()
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
      expect(css).toContain(`:root[data-season="${season}"] {`)
      expect(css).toContain(`:root[data-season="${season}"][data-theme="dark"] {`)
    }
    for (const w of Object.keys(TINTS)) expect(css).toContain(`:root[data-weather="${w}"]`)
  })
})
