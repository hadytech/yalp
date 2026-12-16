/**
 * Fetch each business's own logo from its website.  `npm run logos`
 *
 *   npm run logos                 # every listing with a website and no logo
 *   npm run logos -- --force      # refetch all
 *   npm run logos -- some-slug    # just these
 *
 * What counts as "the logo": the icon a site publishes for exactly this
 * purpose — an apple-touch-icon first (a designed, square, high-resolution
 * mark), then the largest PNG/SVG icon, then whatever a favicon.ico holds.
 * Not og:image: that is a banner or a photograph, and a banner squeezed
 * into a 44px square is a smudge.
 *
 * Each image is normalised to 128x128 WebP and written to public/logos/,
 * served from this site rather than hot-linked — a third-party image on
 * every card would tell that site who browses this directory, and would
 * break when they move it. Where it came from is recorded in
 * public/logos/sources.json, so a logo can be traced and taken down.
 *
 * A logo is the business's own mark shown to identify that business in a
 * directory entry about it; it is not ours, and `sources.json` says so by
 * keeping the origin. Anyone who wants theirs removed can open an issue.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const ROOT = process.cwd()
const DATA = join(ROOT, 'data', 'businesses')
const OUT = join(ROOT, 'public', 'logos')
const SOURCES = join(OUT, 'sources.json')
const UA = 'yalp-logo-fetcher/1.0 (+https://github.com/hadytech/yalp)'

const args = process.argv.slice(2)
const force = args.includes('--force')
const only = args.filter((a) => !a.startsWith('--'))

/**
 * Looked at by a person and rejected. Automatic discovery cannot tell a
 * real logo from a CMS's default icon or a partner's mark, so these stay
 * on the category icon until somebody picks a better image by hand.
 */
const REJECTED = new Set([
  'toshkent-axborot-texnologiyalari-universiteti-urganch-filiali', // generic site-builder icon
  'new-uzbekistan-university', // header image is a different institution's seal
])

interface Candidate { url: string; score: number; kind: string; ico?: boolean; page?: boolean }

async function get(url: string, max = 2_000_000): Promise<{ buf: Buffer; type: string; url: string } | null> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'user-agent': UA, accept: '*/*' },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length === 0 || buf.length > max) return null
    return { buf, type: res.headers.get('content-type') ?? '', url: res.url }
  } catch {
    return null
  }
}

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
    ?.slice(1).find((x) => x !== undefined)
}

/** Every icon a page declares, best first. */
export function candidates(html: string, base: string): Candidate[] {
  const found: Candidate[] = []
  const add = (href: string | undefined, score: number, kind: string, extra: Partial<Candidate> = {}) => {
    if (!href || href.startsWith('data:')) return
    try { found.push({ url: new URL(href, base).href, score, kind, ...extra }) } catch { /* bad href */ }
  }

  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = (attr(tag, 'rel') ?? '').toLowerCase()
    if (!/\bicon\b|apple-touch-icon/.test(rel)) continue
    const href = attr(tag, 'href')
    const type = (attr(tag, 'type') ?? '').toLowerCase()
    const sizes = attr(tag, 'sizes') ?? ''
    const px = Math.max(0, ...[...sizes.matchAll(/(\d+)x\d+/g)].map((m) => Number(m[1])))
    const isSvg = type.includes('svg') || /\.svg(\?|$)/i.test(href ?? '')
    const isIco = type.includes('icon') && !type.includes('png') || /\.ico(\?|$)/i.test(href ?? '')

    if (rel.includes('apple-touch-icon')) add(href, 5000 + px, 'apple-touch-icon')
    else if (isSvg) add(href, 4000, 'svg icon')
    else if (isIco) add(href, 100 + px, 'ico', { ico: true })
    else add(href, 1000 + px, 'png icon')
  }

  for (const [path, score, kind] of [
    ['/apple-touch-icon.png', 4500, 'default apple-touch-icon'],
    ['/favicon.png', 900, 'default favicon.png'],
    ['/favicon.ico', 50, 'default favicon.ico'],
  ] as const) add(path, score, kind, { ico: path.endsWith('.ico') })

  // The site's own header logo, when it is an <img> that says so. Many
  // sites here ship only a 16px favicon but show a proper emblem in the
  // page. Squarish ones only: a wide wordmark squeezed into a 44px square
  // is a few unreadable pixels, so toLogo() rejects those.
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    const src = attr(tag, 'src') ?? attr(tag, 'data-src')
    const hint = (attr(tag, 'class') ?? '') + ' ' + (attr(tag, 'alt') ?? '') + ' ' + (attr(tag, 'id') ?? '') + ' ' + (src ?? '')
    if (!src || !/logo|emblem|gerb|герб|лого/i.test(hint)) continue
    if (/partner|sponsor|client|footer|banner|cover|slide|telegram|instagram|facebook|youtube|twitter|whatsapp|tiktok|linkedin|odnoklassniki|vkontakte|social|play-?store|app-?store|qr/i.test(hint)) continue
    add(src, 2500, 'page logo', { page: true })
  }

  // Best first, one entry per URL.
  const seen = new Set<string>()
  return found.sort((a, b) => b.score - a.score).filter((c) => !seen.has(c.url) && seen.add(c.url))
}

/** A .ico is a container; most modern ones hold PNG frames. Take the largest. */
function icoLargestPng(buf: Buffer): Buffer | null {
  if (buf.length < 22 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null
  const count = buf.readUInt16LE(4)
  let best: { size: number; data: Buffer } | null = null
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16
    const w = buf[o]! || 256
    const len = buf.readUInt32LE(o + 8)
    const off = buf.readUInt32LE(o + 12)
    const data = buf.subarray(off, off + len)
    const isPng = data.length > 8 && data.subarray(1, 4).toString() === 'PNG'
    if (isPng && (!best || w > best.size)) best = { size: w, data }
  }
  return best?.data ?? null
}

async function toLogo(buf: Buffer, isSvg: boolean, squareOnly = false): Promise<Buffer | null> {
  try {
    const img = sharp(buf, isSvg ? { density: 384 } : {})
    const meta = await img.metadata()
    // A 16px favicon blown up to 44px is a blur; better to show the
    // category icon than a bad logo.
    if (!isSvg && (meta.width ?? 0) < 48) return null
    if (squareOnly) {
      const ratio = (meta.width ?? 1) / (meta.height ?? 1)
      if (ratio < 0.6 || ratio > 1.7) return null
    }
    let q = 90
    for (;;) {
      const out = await sharp(buf, isSvg ? { density: 384 } : {})
        .resize(128, 128, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
        .webp({ quality: q })
        .toBuffer()
      if (out.length <= 14_000 || q <= 50) return (await isBlank(out)) ? null : out
      q -= 10
    }
  } catch {
    return null
  }
}

/**
 * Nearly all one colour once laid on white — typically a white logo on a
 * transparent background, which a light tile turns into an empty square.
 * Better to show the category icon than a blank.
 */
async function isBlank(webp: Buffer): Promise<boolean> {
  const flat = await sharp(webp).flatten({ background: '#ffffff' }).stats()
  return flat.channels.every((c) => c.stdev < 6)
}
function websiteOf(text: string): string | null {
  const m = /^website:\s*"?([^"\n]+?)"?\s*$/m.exec(text)
  return m ? m[1]! : null
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const sources: Record<string, { website: string; icon: string; kind: string }> =
    existsSync(SOURCES) ? JSON.parse(readFileSync(SOURCES, 'utf8')) : {}

  let ok = 0, skipped = 0
  const failed: string[] = []

  for (const file of readdirSync(DATA).filter((f) => f.endsWith('.yaml')).sort()) {
    const slug = file.replace(/\.yaml$/, '')
    if (only.length && !only.includes(slug)) continue
    if (REJECTED.has(slug)) continue
    const path = join(DATA, file)
    const text = readFileSync(path, 'utf8')
    const site = websiteOf(text)
    if (!site) continue
    if (/^logo:/m.test(text) && !force) { skipped++; continue }

    const page = await get(site, 3_000_000)
    const html = page ? page.buf.toString('utf8') : ''
    const base = page?.url ?? site
    let done = false

    for (const c of candidates(html, base).slice(0, 8)) {
      const img = await get(c.url)
      if (!img) continue
      let data = img.buf
      const isSvg = c.url.toLowerCase().split('?')[0]!.endsWith('.svg') || img.type.includes('svg')
      if (c.ico || img.type.includes('x-icon') || img.type.includes('vnd.microsoft.icon')) {
        const png = icoLargestPng(data)
        if (!png) continue
        data = png
      }
      // A server answering 200 with an HTML error page is common.
      if (data.subarray(0, 15).toString().toLowerCase().includes('<!doctype') || data.subarray(0, 5).toString() === '<html') continue
      const webp = await toLogo(data, isSvg, c.page === true)
      if (!webp) continue

      writeFileSync(join(OUT, `${slug}.webp`), webp)
      sources[slug] = { website: site, icon: c.url, kind: c.kind }
      if (!/^logo:/m.test(text)) {
        const next = text.replace(/^(website:.*)$/m, `$1\nlogo: ${slug}.webp`)
        writeFileSync(path, next)
      }
      console.log(`✓ ${slug.padEnd(52)} ${String(webp.length).padStart(6)} B  ${c.kind}`)
      ok++
      done = true
      break
    }
    if (!done) { failed.push(`${slug} (${page ? 'no usable icon' : 'site unreachable'})`); console.log(`✗ ${slug}`) }
  }

  writeFileSync(SOURCES, JSON.stringify(Object.fromEntries(Object.entries(sources).sort()), null, 2) + '\n')
  console.log(`\n${ok} logo, ${skipped} oldindan bor, ${failed.length} olinmadi`)
  if (failed.length) console.log('Olinmadi:\n  ' + failed.join('\n  '))
}

if (process.argv[1]?.endsWith('logos.ts')) main()
