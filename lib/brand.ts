/**
 * The brand, defined once.
 *
 * Every colour the site uses comes from here, and `lib/brand.test.ts`
 * asserts both that the palette meets WCAG AA in each theme and that
 * app/assets/css/main.css still matches these values — so the stylesheet
 * and this file cannot drift apart without a test failing.
 */

/** Mint. The accent the identity is built from. */
export const MINT = {
  50: '#ECFBF6',
  100: '#D1F5EA',
  200: '#A3EAD6',
  300: '#6BDBBF',
  400: '#34C4A4',
  500: '#14A88B',
  600: '#0C8A72',
  700: '#0B6D5B',
  800: '#0C5749',
  900: '#0A463C',
} as const

/**
 * Neutrals carry a slight green bias rather than being pure grey, so they
 * read as chosen alongside the mint instead of inherited from a default.
 */
export const LIGHT = {
  canvas: '#F6F9F7',
  surface: '#FFFFFF',
  raised: '#EBF2EE',
  ink: '#0F1A17',
  muted: '#5A6A64',
  line: '#DCE8E3',
  // mint-600 measures 4.29:1 on white and fails AA for text; 700 passes.
  accent: MINT[700],
  accentInk: '#FFFFFF',
  accentSoft: MINT[100],
} as const

export const DARK = {
  canvas: '#0E1513',
  surface: '#16211E',
  raised: '#1F2C28',
  ink: '#E9F1EE',
  muted: '#90A49E',
  line: '#27342F',
  accent: MINT[300],
  accentInk: '#062019',
  accentSoft: '#123029',
} as const

/** Relative luminance, per WCAG 2.x. */
export function luminance(hexColor: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hexColor.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** WCAG contrast ratio between two hex colours, 1–21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

// ===========================================================================
// Eight themes: four seasons × day and night.
//
// Spring IS the original mint identity (LIGHT and DARK above), so the brand
// does not change for anyone the season has not changed for. Summer, autumn
// and winter are the same eight roles in different hues:
//
//   summer — sun-gold and apricot on cream; dusk aubergine at night
//   autumn — burgundy on a warm paper; roasted brown at night
//   winter — steel blue on frost; midnight navy at night
//
// The season comes from the calendar and day/night from the sun's position
// (lib/scene.ts); the palette never depends on the weather. Weather changes
// the sky BEHIND the content and the particles in front of it, and the
// tests below prove the text stays readable over every sky.
// ===========================================================================

export type Tokens = { [K in keyof typeof LIGHT]: string }

export const SUMMER_DAY: Tokens = {
  canvas: '#FFF8EB', surface: '#FFFFFF', raised: '#FBEFD8',
  ink: '#1F1608', muted: '#6A5836', line: '#F0E0BF',
  accent: '#A8480A', accentInk: '#FFFFFF', accentSoft: '#FDE9C8',
}
export const SUMMER_NIGHT: Tokens = {
  canvas: '#141117', surface: '#1D1920', raised: '#28232C',
  ink: '#F5EEE6', muted: '#B3A596', line: '#35303A',
  accent: '#FDBA74', accentInk: '#2A1503', accentSoft: '#3A2616',
}
export const AUTUMN_DAY: Tokens = {
  canvas: '#FBF3EC', surface: '#FFFFFF', raised: '#F3E5D8',
  ink: '#25140D', muted: '#6D5143', line: '#EBD8C8',
  accent: '#8F2D2D', accentInk: '#FFFFFF', accentSoft: '#F8DADA',
}
export const AUTUMN_NIGHT: Tokens = {
  canvas: '#17100D', surface: '#211611', raised: '#2E211A',
  ink: '#F3E7DD', muted: '#B39C8D', line: '#3A2B22',
  accent: '#F0A58F', accentInk: '#2B1105', accentSoft: '#3B2020',
}
export const WINTER_DAY: Tokens = {
  canvas: '#F3F7FB', surface: '#FFFFFF', raised: '#E6EEF6',
  ink: '#0E1A28', muted: '#4F6074', line: '#D5E1EC',
  accent: '#1D4F91', accentInk: '#FFFFFF', accentSoft: '#D6E6F8',
}
export const WINTER_NIGHT: Tokens = {
  canvas: '#0B1220', surface: '#121B2D', raised: '#1A2640',
  ink: '#E8EFF9', muted: '#94A7C4', line: '#26344F',
  accent: '#8CC0FF', accentInk: '#06182E', accentSoft: '#14274A',
}

export const THEMES = {
  'spring-day': LIGHT as Tokens,
  'spring-night': DARK as Tokens,
  'summer-day': SUMMER_DAY,
  'summer-night': SUMMER_NIGHT,
  'autumn-day': AUTUMN_DAY,
  'autumn-night': AUTUMN_NIGHT,
  'winter-day': WINTER_DAY,
  'winter-night': WINTER_NIGHT,
} as const
export type ThemeKey = keyof typeof THEMES

/**
 * The sky behind the page: top and bottom of a vertical gradient. Kept
 * close to each theme's canvas in lightness — a sky is atmosphere, not a
 * second background that text has to compete with.
 */
export const SKY: Record<ThemeKey, readonly [string, string]> = {
  'spring-day': ['#CDEFE3', '#F6F9F7'],
  'spring-night': ['#0B1F2A', '#0E1513'],
  'summer-day': ['#BFE3FB', '#FFF8EB'],
  'summer-night': ['#1B1A3A', '#141117'],
  'autumn-day': ['#F4D9BE', '#FBF3EC'],
  'autumn-night': ['#2A1A16', '#17100D'],
  'winter-day': ['#CFE0F3', '#F3F7FB'],
  'winter-night': ['#0F2142', '#0B1220'],
}

export type SkyCondition = 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm' | 'dust'

/** What each kind of weather does to the sky: a colour and how much of it. */
export const TINTS: Record<SkyCondition, { day: readonly [string, number]; night: readonly [string, number] }> = {
  cloudy: { day: ['#AEB8C2', 0.35], night: ['#2A3340', 0.35] },
  fog: { day: ['#C8CDD2', 0.45], night: ['#3A424C', 0.40] },
  rain: { day: ['#8794A3', 0.45], night: ['#1B232E', 0.40] },
  snow: { day: ['#DDE6F0', 0.40], night: ['#5A6A80', 0.30] },
  storm: { day: ['#5E6B7A', 0.55], night: ['#0D1119', 0.50] },
  dust: { day: ['#C9A878', 0.50], night: ['#6B5638', 0.40] },
}

/**
 * How opaque the page's own background is over the sky: the content
 * column, and the side rails that carry navigation. The sky shows through
 * the rest. Held at or above these values so text keeps AA over the worst
 * sky there is — proved in brand.test.ts, not hoped.
 */
export const VEIL = {
  /** The content column on a wide screen, where the rails and margins show the sky too. */
  main: 0.9,
  /** The same column on a phone, where it IS the whole screen and the sky would otherwise never be seen. */
  mobile: 0.8,
  /** The navigation rail and side panel. */
  rail: 0.82,
} as const

/** Linear sRGB mix, the same arithmetic as CSS `color-mix(in srgb, …)`. */
export function mixHex(a: string, b: string, t: number): string {
  return '#' + [1, 3, 5].map((i) => {
    const x = parseInt(a.slice(i, i + 2), 16)
    const y = parseInt(b.slice(i, i + 2), 16)
    return Math.round(x * (1 - t) + y * t).toString(16).padStart(2, '0')
  }).join('').toUpperCase()
}

const KEBAB: Record<keyof Tokens, string> = {
  canvas: 'canvas', surface: 'surface', raised: 'raised', ink: 'ink', muted: 'muted',
  line: 'line', accent: 'accent', accentInk: 'accent-ink', accentSoft: 'accent-soft',
}
const tokenBlock = (t: Tokens, scheme: 'light' | 'dark') =>
  Object.entries(KEBAB).map(([k, css]) => `  --${css}: ${t[k as keyof Tokens]};`).join('\n')
  + `\n  color-scheme: ${scheme};`

/**
 * themes.css, generated. `scripts/build-themes.ts` writes it and a test
 * fails if the file on disk is not exactly this — so the stylesheet and
 * this file cannot drift, the same rule main.css already lives under.
 *
 * Spring's colours stay in main.css (they ARE the base brand); everything
 * else — the other six palettes, all eight skies, every weather tint — is
 * here. Selector scheme:
 *   :root[data-season="summer"]                       summer, day
 *   :root[data-season="summer"][data-theme="dark"]    summer, night
 *   :root[data-weather="rain"]                        a tint over the sky
 */
export function themesCss(): string {
  const out: string[] = [
    '/* GENERATED by scripts/build-themes.ts from lib/brand.ts — do not edit by hand. */',
    '',
    ':root {',
    `  --veil-main: ${Math.round(VEIL.main * 100)}%;`,
    `  --veil-rail: ${Math.round(VEIL.rail * 100)}%;`,
    '  --tint: transparent;',
    '  --tint-amount: 0%;',
    '}',
    // On a phone the column fills the screen, so let more of the sky through.
    '@media (max-width: 1023px) {',
    `  :root { --veil-main: ${Math.round(VEIL.mobile * 100)}%; }`,
    '}',
    '',
  ]
  const seasons = ['spring', 'summer', 'autumn', 'winter'] as const
  for (const s of seasons) {
    for (const part of ['day', 'night'] as const) {
      const key = `${s}-${part}` as ThemeKey
      const sel = part === 'day' ? `:root[data-season="${s}"]` : `:root[data-season="${s}"][data-theme="dark"]`
      const tokens = s === 'spring' ? '' : tokenBlock(THEMES[key], part === 'day' ? 'light' : 'dark') + '\n'
      out.push(`/* ${key} */`, `${sel} {`, tokens + `  --sky-a: ${SKY[key][0]};\n  --sky-b: ${SKY[key][1]};`, '}', '')
    }
  }
  // Before JavaScript has chosen a season: the spring sky, light or dark by system preference.
  out.push(
    ':root { --sky-a: ' + SKY['spring-day'][0] + '; --sky-b: ' + SKY['spring-day'][1] + '; }',
    '@media (prefers-color-scheme: dark) {',
    '  :root:not([data-theme="light"]):not([data-season]) { --sky-a: ' + SKY['spring-night'][0] + '; --sky-b: ' + SKY['spring-night'][1] + '; }',
    '}',
    '',
  )
  for (const [cond, t] of Object.entries(TINTS)) {
    out.push(
      `/* ${cond} */`,
      `:root[data-weather="${cond}"] { --tint: ${t.day[0]}; --tint-amount: ${Math.round(t.day[1] * 100)}%; }`,
      `:root[data-theme="dark"][data-weather="${cond}"] { --tint: ${t.night[0]}; --tint-amount: ${Math.round(t.night[1] * 100)}%; }`,
      '',
    )
  }
  return out.join('\n')
}
