/**
 * The country map's data.  `tsx scripts/build-uzbekistan.ts <dir>`
 *
 * <dir> holds what scripts/fetch-uzbekistan (the Overpass downloads) saved:
 * region and district boundary relations with full geometry, and the lists
 * of rivers, lakes, peaks, hills, waterfalls and ranges. This turns them
 * into small files the browser can afford:
 *
 *   public/geo/uz-regions.geojson     14 regions, simplified outlines
 *   public/geo/uz-districts.geojson   every district and city of regional status
 *   public/geo/uz-nature.geojson      rivers, lakes, the Aral Sea, peaks, hills, falls
 *   public/geo/uz-index.json          names, centres, areas, populations — no geometry
 *
 * Names are folded into the site's alphabet. Populations come from Wikidata
 * (data/osm/uz-population.json, a separate download) and carry their year.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { stitch, simplifyRing, simplifyLine, roundRing, ringAreaKm2, centroid, bboxOf, type Ring, type LngLat } from '../lib/geoprep'
import { translit, nameKey } from '../lib/translit'

const dir = process.argv[2]!
const OUT = join(process.cwd(), 'public/geo')
const read = <T>(f: string, fallback: T): T => (existsSync(join(dir, f)) ? (JSON.parse(readFileSync(join(dir, f), 'utf8')) as T) : fallback)

type Tags = Record<string, string>
interface Member { type: string; role: string; geometry?: { lat: number; lon: number }[] }
interface Rel { id: number; tags: Tags; members?: Member[]; center?: { lat: number; lon: number }; lat?: number; lon?: number }

const fold = (s: string) => translit(s)
  .replace(/([oOgG])['’ʻʼ‘`´"]/g, (_, c: string) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' } as Record<string, string>)[c]!)
  .replace(/sh/g, 'ş').replace(/Sh/g, 'Ş').replace(/ch/g, 'ç').replace(/Ch/g, 'Ç')
  .replace(/['’ʻʼ‘`´]/g, 'ʼ')
const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’ʻʼ‘`´"]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const nameOf = (t: Tags) => {
  const latin = [t['name:uz'], t['name:en'], t.name].find((n) => n && !/[Ѐ-ӿ]/.test(n))
  return fold((latin ?? t['name:uz'] ?? t.name ?? '').replace(/\s+District$/i, ' tumani').replace(/\s+City$/i, ' şahri'))
}

/** Outer rings of a boundary relation, full resolution. */
function ringsOf(rel: Rel): Ring[] {
  const ways: Ring[] = (rel.members ?? [])
    .filter((m) => m.type === 'way' && m.geometry && (m.role === 'outer' || m.role === ''))
    .map((m) => m.geometry!.map((p) => [p.lon, p.lat] as LngLat))
  return stitch(ways)
}

const REGIONS: Record<string, { slug: string; name: string; en: string; capital: string; alt?: string }> = {
  'UZ-AN': { slug: 'andijon', name: 'Andijon viloyati', en: 'Andijan Region', capital: 'and' },
  'UZ-NG': { slug: 'namangan', name: 'Namangan viloyati', en: 'Namangan Region', capital: 'nam' },
  'UZ-FA': { slug: 'fargona', name: 'Farğona viloyati', en: 'Fergana Region', capital: 'far' },
  'UZ-XO': { slug: 'xorazm', name: 'Xorazm viloyati', en: 'Khorezm Region', capital: 'uru' },
  'UZ-NW': { slug: 'navoiy', name: 'Navoiy viloyati', en: 'Navoiy Region', capital: 'nav' },
  'UZ-SU': { slug: 'surxondaryo', name: 'Surxondaryo viloyati', en: 'Surxondaryo Region', capital: 'ter' },
  'UZ-SA': { slug: 'samarqand', name: 'Samarqand viloyati', en: 'Samarkand Region', capital: 'sam' },
  'UZ-TO': { slug: 'toshkent-viloyati', name: 'Toşkent viloyati', en: 'Tashkent Region', capital: 'tas' },
  'UZ-SI': { slug: 'sirdaryo', name: 'Sirdaryo viloyati', en: 'Sirdaryo Region', capital: 'gul', alt: 'Turon' },
  'UZ-JI': { slug: 'jizzax', name: 'Jizzax viloyati', en: 'Jizzakh Region', capital: 'jiz' },
  'UZ-BU': { slug: 'buxoro', name: 'Buxoro viloyati', en: 'Bukhara Region', capital: 'buk' },
  'UZ-QA': { slug: 'qashqadaryo', name: 'Qaşqadaryo viloyati', en: 'Kashkadarya Region', capital: 'qar' },
  'UZ-TK': { slug: 'toshkent', name: 'Toşkent şahri', en: 'Tashkent City', capital: 'tas' },
  'UZ-QR': { slug: 'qoraqalpogiston', name: 'Qoraqalpoğiston Respublikasi', en: 'Republic of Karakalpakstan', capital: 'nuk' },
}

const pop: Record<string, { p: number; y: number }> = {}
const popFile = join(process.cwd(), 'data/osm/uz-population.json')
// A population from Wikidata is used only when it is recent: a 2009 figure shown beside today's map misleads.
const RAW_POP: Record<string, { p: number; y: number }> = existsSync(popFile) ? JSON.parse(readFileSync(popFile, 'utf8')) : pop
const POP: Record<string, { p: number; y: number }> = Object.fromEntries(Object.entries(RAW_POP).filter(([, v]) => v.y >= 2020))
const REGION_POP = JSON.parse(readFileSync(join(process.cwd(), 'data/osm/uz-region-population.json'), 'utf8')) as { year: number; regions: Record<string, number> }

const meta = [...read<Rel[]>('regions-meta.json', []), ...read<Rel[]>('kk-meta.json', [])]
const existing = readFileSync(join(process.cwd(), 'data/districts.yaml'), 'utf8')
const existingSlugs = new Set([...existing.matchAll(/- slug: ([a-z0-9-]+)/g)].map((m) => m[1]!))

const tagDistricts = ['dtags-6.json', 'dtags-5.json', 'dtags-7.json'].flatMap((f) => read<Rel[]>(f, [])).filter((d) => d.tags['ISO3166-2'] === undefined || true)
const gb = read<{ features: { properties: Record<string, string>; geometry: { type: string; coordinates: unknown } }[] }>('gb2-simplified.geojson', { features: [] })
const detailed = JSON.parse(readFileSync(join(OUT, 'districts.json'), 'utf8')) as { features: { properties: { slug: string; city: string; center?: number[] }; geometry: { coordinates: number[][][][] } }[] }
const districtYaml = new Map<string, { name: string; population?: number; year?: number }>()
for (const m of existing.matchAll(/- slug: ([a-z0-9-]+)\n  name: (.+)(?:\n(?:  .*))*/g)) {
  const block = m[0]
  districtYaml.set(m[1]!, { name: m[2]!.trim(), population: Number(/population: (\d+)/.exec(block)?.[1]) || undefined, year: Number(/populationYear: (\d+)/.exec(block)?.[1]) || undefined })
}
/** Edit distance, to recognise the same name spelled two ways (Iştixon / Iştikhan). */
function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[])
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length]![b.length]!
}
const sameName = (a: string, b: string) => {
  const x = nameKey(a).replace(/kh/g, 'x').replace(/ /g, ''), y = nameKey(b).replace(/kh/g, 'x').replace(/ /g, '')
  return x === y || (Math.min(x.length, y.length) >= 5 && lev(x, y) <= 2)
}
/** Point in a ring given as [lng, lat] pairs. */
function inRingLL(x: number, y: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function ringsFromGeo(g: { type: string; coordinates: unknown }): Ring[] {
  const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as number[][][][]
  return polys.map((p) => p[0]! as unknown as Ring)
}
const inGeo = (x: number, y: number, g: { type: string; coordinates: unknown }) => ringsFromGeo(g).some((r) => inRingLL(x, y, r))

/** Simplified outline of each region, by slug, filled in a first pass over the regions. */
const outlines = new Map<string, { rings: Ring[]; area: number }>()
for (const m of [...read<Rel[]>('regions-meta.json', []), ...read<Rel[]>('kk-meta.json', [])]) {
  const R0 = REGIONS[m.tags['ISO3166-2']!]
  const full0 = read<Rel[]>(`reg-${m.id}.json`, [])[0]
  if (!R0 || !full0) continue
  const rings0 = ringsOf(full0)
  outlines.set(R0.slug, { rings: rings0.map((r) => roundRing(simplifyRing(r, 0.006), 3)).filter((r) => r.length >= 4), area: rings0.reduce((q, r) => q + ringAreaKm2(r), 0) })
}
/** The smallest region whose outline contains the point. */
const regionOfPoint = (x: number, y: number) => [...outlines.entries()].filter(([, o]) => o.rings.some((r) => inRingLL(x, y, r))).sort((a, b) => a[1].area - b[1].area)[0]?.[0]
const NOT_A_DISTRICT = /k[oö]ç?a(si)?\b|ko'?cha|street|ulitsa|ул\.|прос/i

const regionFeatures: GeoJSON.Feature[] = []
const districtFeatures: GeoJSON.Feature[] = []
const index: { s: string; n: string; en?: string; t: 'region' | 'district'; r?: string; c: [number, number]; a: number; p?: number; py?: number; alt?: string }[] = []
const seen = new Set<number>()

for (const m of meta) {
  const iso = m.tags['ISO3166-2']!
  const R = REGIONS[iso]
  if (!R) continue
  const full = read<Rel[]>(`reg-${m.id}.json`, [])[0]
  if (!full) { console.warn('no geometry for region', iso); continue }
  const rings = ringsOf(full)
  const area = rings.reduce((s, r) => s + ringAreaKm2(r), 0)
  const wd = m.tags.wikidata
  const pp = REGION_POP.regions[R.slug] ? { p: REGION_POP.regions[R.slug]!, y: REGION_POP.year } : wd ? POP[wd] : undefined
  const simple = rings.map((r) => roundRing(simplifyRing(r, 0.006), 3)).filter((r) => r.length >= 4)

  // Districts. The best shape available for each, in this order:
  //   1. Tashkent and Khorezm: the detailed outlines already in public/geo/districts.json;
  //   2. a region whose full OpenStreetMap boundaries were downloaded;
  //   3. otherwise the geoBoundaries outline (CC BY 3.0 IGO) that contains the district's centre.
  // Names and Wikidata ids always come from OpenStreetMap.
  let nd = 0
  const mine = tagDistricts.filter((d) => d.center && regionOfPoint(d.center.lon, d.center.lat) === R.slug)
  const fullDist = new Map(read<Rel[]>(`dist-${m.id}.json`, []).map((d) => [d.id, d]))
  const usedGb = new Set<number>()
  const emitted: Ring[] = []
  const emittedNames: string[] = []
  const emit = (dn: string, en: string | undefined, kind: 't' | 'sh', slug: string, wd: string | undefined, rings: Ring[] | null, centre: [number, number]) => {
    const dpop = wd ? POP[wd] : undefined
    const a2 = rings ? Math.round(rings.reduce((q, r) => q + ringAreaKm2(r), 0)) : 0
    const ds = rings ? rings.map((r) => roundRing(simplifyRing(r, 0.003), 3)).filter((r) => r.length >= 4) : []
    const c2 = ds.length ? centroid(ds) : centre
    emitted.push(...ds)
    emittedNames.push(`${kind}|${dn}`)
    if (ds.length) districtFeatures.push({ type: 'Feature', properties: { s: slug, r: R.slug, n: dn, ...(en ? { en } : {}), k: kind, a: a2, ...(dpop ? { p: dpop.p, py: dpop.y } : {}) }, geometry: { type: 'MultiPolygon', coordinates: ds.map((r) => [r]) } })
    index.push({ s: slug, n: dn, ...(en ? { en } : {}), t: 'district', r: R.slug, c: [+c2[0].toFixed(4), +c2[1].toFixed(4)], a: a2, ...(dpop ? { p: dpop.p, py: dpop.y } : {}) })
    nd++
  }
  if (R.slug === 'toshkent' || R.slug === 'xorazm') {
    for (const f of detailed.features.filter((x) => x.properties.city === R.slug)) {
      const slug = f.properties.slug
      const y = districtYaml.get(slug)
      if (!y) continue
      const shown = /(tumani|şahri)$/.test(y.name) ? y.name : `${y.name} tumani`
      emit(shown, undefined, /şahri/.test(y.name) ? 'sh' : 't', slug, undefined, f.geometry.coordinates.map((p) => p[0]!) as Ring[], f.properties.center as [number, number])
      const last = index[index.length - 1]!
      if (y.population && y.year) { last.p = y.population; last.py = y.year }
      const feat = districtFeatures[districtFeatures.length - 1]
      if (feat && y.population && y.year) { (feat.properties as Record<string, unknown>).p = y.population; (feat.properties as Record<string, unknown>).py = y.year }
    }
  } else {
    for (const d of mine) {
      if (seen.has(d.id)) continue
      const dn = nameOf(d.tags)
      if (!dn || dn === R.name || NOT_A_DISTRICT.test(dn)) continue
      const kind = /şahri|shahri/i.test(dn) ? 'sh' : 't'
      if (emittedNames.some((n) => n.startsWith(`${kind}|`) && sameName(n.split('|')[1]!.replace(/\s+(tumani|şahri)$/i, ''), dn.replace(/\s+(tumani|şahri)$/i, '')))) continue
      seen.add(d.id)
      const slug = `${R.slug}-${ascii(dn.replace(/\s+(tumani|şahri|shahri)$/i, ''))}${kind === 'sh' ? '-shahri' : ''}`
      let rings: Ring[] | null = null
      const own = fullDist.get(d.id)
      if (own) rings = ringsOf(own)
      else {
        const hit = gb.features.findIndex((g, i) => !usedGb.has(i) && inGeo(d.center!.lon, d.center!.lat, g.geometry))
        if (hit >= 0) { usedGb.add(hit); rings = ringsFromGeo(gb.features[hit]!.geometry) }
        else {
          // The centre did not land in any outline (a district's centre can sit outside a simplified shape): match by name and kind within this region.
          const base = dn.replace(/\s+(tumani|şahri|shahri)$/i, '')
          const byName = gb.features.map((g, i) => ({ g, i })).filter(({ g }) => {
            const gn = String(g.properties.shapeName ?? '')
            const gKind = /city$/i.test(gn) ? 'sh' : 't'
            const gbase = gn.replace(/\s*city$/i, '')
            const k1 = nameKey(gbase).replace(/kh/g, 'x').replace(/ /g, ''), k2 = nameKey(base).replace(/kh/g, 'x').replace(/ /g, '')
            // Looser than the dedupe rule: English spellings of Uzbek names differ by several letters (Chinaz / Çinaz, Khavast / Xovos).
            if (gKind !== kind || !(sameName(gbase, base) || (Math.min(k1.length, k2.length) >= 6 && lev(k1, k2) <= 3))) return false
            const gr = ringsFromGeo(g.geometry)
            const c0 = gr.length ? centroid(gr) : null
            return Boolean(c0 && regionOfPoint(c0[0], c0[1]) === R.slug)
          })
          const pick = byName.find(({ i }) => !usedGb.has(i)) ?? byName[0]
          if (pick) { usedGb.add(pick.i); rings = ringsFromGeo(pick.g.geometry) }
        }
      }
      emit(dn, d.tags['name:en'], kind, slug, d.tags.wikidata, rings, [d.center!.lon, d.center!.lat])
    }
    // geoBoundaries outlines no OpenStreetMap centre landed in: keep them under their own (transliterated) name.
    gb.features.forEach((g, i) => {
      if (usedGb.has(i)) return
      const rings = ringsFromGeo(g.geometry)
      const c0 = rings.length ? centroid(rings) : null
      if (!c0 || regionOfPoint(c0[0], c0[1]) !== R.slug) return
      // Already drawn under its OpenStreetMap name (its shape came from elsewhere, or it is the same place).
      if (emitted.some((r) => inRingLL(c0[0], c0[1], r))) return
      const shown0 = /city$/i.test(String(g.properties.shapeName)) ? String(g.properties.shapeName) : `${g.properties.shapeName} tumani`
      const gKind = /city$/i.test(String(g.properties.shapeName)) ? 'sh' : 't'
      if (emittedNames.some((n) => n.startsWith(`${gKind}|`) && sameName(n.split('|')[1]!.replace(/\s+(tumani|şahri)$/i, ''), String(g.properties.shapeName).replace(/\s*city$/i, '')))) return
      void shown0
      const dn = fold(String(g.properties.shapeName ?? ''))
      if (!dn) return
      emit(/city$/i.test(dn) ? dn.replace(/\s*city$/i, ' şahri') : `${dn} tumani`, undefined, /city$/i.test(dn) ? 'sh' : 't', `${R.slug}-${ascii(dn)}`, undefined, rings, c0)
    })
  }

  const c = centroid(simple)
  regionFeatures.push({
    type: 'Feature',
    properties: { s: R.slug, n: R.name, en: R.en, a: Math.round(area), nd, ...(pp ? { p: pp.p, py: pp.y } : {}), ...(R.alt ? { alt: R.alt } : {}) },
    geometry: { type: 'MultiPolygon', coordinates: simple.map((r) => [r]) },
  })
  index.push({ s: R.slug, n: R.name, en: R.en, t: 'region', c: [+c[0].toFixed(4), +c[1].toFixed(4)], a: Math.round(area), ...(pp ? { p: pp.p, py: pp.y } : {}), ...(R.alt ? { alt: R.alt } : {}) })
  console.log(R.slug.padEnd(20), `${nd} districts`, `${Math.round(area)} km²`)
}

// ------------------------------------------------------------ nature
const nat: GeoJSON.Feature[] = []
const pt = (e: Rel) => { const c = e.center ?? (e.lat !== undefined ? { lat: e.lat, lon: e.lon! } : null); return c ? ([+c.lon.toFixed(4), +c.lat.toFixed(4)] as [number, number]) : null }
const eleOf = (t: Tags) => { const v = Number(String(t.ele ?? '').replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(v) && v > 0 && v < 8000 ? Math.round(v) : undefined }
const natName = (t: Tags) => { const n = nameOf(t); return (n && !/[\u0400-\u04FF]/.test(n) ? n : translit(t.name ?? '')).replace(/\s+River$/i, '').replace(/\s+Lake$/i, '').replace(/\s+ridge$/i, ' tizmasi') }

const seenNames = new Set<string>()
for (const [file, kind] of [['nat-peaks.json', 'peak'], ['nat-peaks2.json', 'peak'], ['nat-hills.json', 'hill'], ['nat-falls.json', 'falls'], ['nat-ranges.json', 'range']] as const) {
  for (const e of read<Rel[]>(file, [])) {
    const p = pt(e); if (!p) continue
    const n = natName(e.tags); if (!n) continue
    if (kind === 'range' && !/^(mountain_range|ridge)$/.test(e.tags.natural ?? '')) continue
    const key = `${kind}|${n}`
    if (seenNames.has(key)) continue
    seenNames.add(key)
    nat.push({ type: 'Feature', properties: { n, k: kind, ...(eleOf(e.tags) ? { ele: eleOf(e.tags) } : {}) }, geometry: { type: 'Point', coordinates: p } })
  }
}

// Lakes (including the Aral Sea) as simplified polygons.
for (const e of read<Rel[]>('lake-geom.json', [])) {
  const rings = ringsOf(e.members ? e : ({ ...e, members: [{ type: 'way', role: 'outer', geometry: (e as unknown as { geometry?: { lat: number; lon: number }[] }).geometry }] } as Rel))
  const s = rings.map((r) => roundRing(simplifyRing(r, 0.004), 3)).filter((r) => r.length >= 4)
  if (!s.length) continue
  const name = natName(e.tags)
  const aral = /aral|orol|арал/i.test(`${e.tags.name} ${e.tags['name:en']} ${e.tags['name:uz']}`)
  nat.push({ type: 'Feature', properties: { n: aral ? 'Orol dengizi' : name, k: aral ? 'sea' : 'lake' }, geometry: { type: 'MultiPolygon', coordinates: s.map((r) => [r]) } })
}

// Rivers as simplified lines.
for (const e of [...read<Rel[]>('river-geom.json', []), ...read<Rel[]>('amu-geom.json', [])]) {
  // A geometry clipped to the country has nulls where the river leaves it: split there.
  const lines: LngLat[][] = []
  for (const m of e.members ?? []) {
    if (m.type !== 'way' || !m.geometry) continue
    let run: LngLat[] = []
    for (const p of m.geometry as ({ lat: number; lon: number } | null)[]) {
      if (p) run.push([p.lon, p.lat]); else { if (run.length > 1) lines.push(run); run = [] }
    }
    if (run.length > 1) lines.push(run)
  }
  const s = lines.map((l) => roundRing(simplifyLine(l, 0.005), 3)).filter((l) => l.length >= 2)
  if (!s.length) continue
  const n = natName(e.tags)
  const n2 = /amu ?dar|amudar|амудар/i.test(`${e.tags.name} ${e.tags['name:en']}`) ? 'Amudaryo' : n
  nat.push({ type: 'Feature', properties: { n: n2, k: 'river' }, geometry: { type: 'MultiLineString', coordinates: s } })
}

// ------------------------------------------------------------ district populations
// Wikidata statements dated 2019 or later, matched to a district by where the item is (inside its outline)
// and, when several items fall in one outline, by name. Nothing is guessed: no match, no number.
{
  const file = join(process.cwd(), 'data/osm/uz-district-population.json')
  const items = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { items: { en: string; uz?: string; p: number; y: number; la: number; lo: number }[] }).items : []
  let attached = 0
  const byDistrict = new Map<string, { p: number; y: number; score: number }>()
  for (const it of items) {
    const inside = districtFeatures.filter((f) => {
      const polys = (f.geometry as { coordinates: Ring[][] }).coordinates
      return polys.some(([outer]) => outer && inRingLL(it.lo, it.la, outer))
    })
    if (!inside.length) continue
    const label = (it.uz ?? it.en).replace(/\s+(District|city|tumani|shahri)$/i, '')
    const named = inside.filter((f) => sameName(String(f.properties!.n).replace(/\s+(tumani|şahri)$/i, ''), label))
    // A match by name wins; otherwise only an item that is alone in its outline is trusted.
    const pick = named[0] ?? (inside.length === 1 ? inside[0] : undefined)
    if (!pick) continue
    const key = String(pick.properties!.s)
    const score = (named[0] ? 2 : 1) * 10000 + it.y
    const cur = byDistrict.get(key)
    if (!cur || score > cur.score) byDistrict.set(key, { p: it.p, y: it.y, score })
  }
  for (const f of districtFeatures) {
    const v = byDistrict.get(String(f.properties!.s))
    const props = f.properties as Record<string, unknown>
    if (!v || props.p) continue
    props.p = v.p; props.py = v.y; attached++
    const row = index.find((x) => x.s === props.s)
    if (row) { row.p = v.p; row.py = v.y }
  }
  console.log('district populations attached from Wikidata:', attached)
}

const fc = (features: GeoJSON.Feature[]) => ({ type: 'FeatureCollection', features })
writeFileSync(join(OUT, 'uz-regions.geojson'), JSON.stringify(fc(regionFeatures)))
writeFileSync(join(OUT, 'uz-districts.geojson'), JSON.stringify(fc(districtFeatures)))
writeFileSync(join(OUT, 'uz-nature.geojson'), JSON.stringify(fc(nat)))
writeFileSync(join(OUT, 'uz-index.json'), JSON.stringify({ source: 'OpenStreetMap (ODbL); Wikidata (CC0)', fetchedAt: '2026-12-16', capitals: Object.fromEntries(Object.values(REGIONS).map((r) => [r.slug, r.capital])), items: index }))
const kb = (f: string) => Math.round(readFileSync(join(OUT, f)).length / 1024)
console.log(`regions ${regionFeatures.length} (${kb('uz-regions.geojson')} KB), districts ${districtFeatures.length} (${kb('uz-districts.geojson')} KB), nature ${nat.length} (${kb('uz-nature.geojson')} KB), index ${kb('uz-index.json')} KB`)
void readdirSync; void bboxOf
