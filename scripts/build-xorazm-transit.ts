/**
 * Khorezm's routes as a network the trip planner can use.  `npm run xorazm`
 *
 * What we have for Khorezm is a list of routes with their two ends, as the
 * regional transport department published them (public/geo/xorazm-routes.json),
 * and for 1-E the order of its stops. There are no stop coordinates in any
 * open source. This script finds the ENDS on the map by matching their names
 * against what OpenStreetMap and this directory know — villages and
 * neighbourhoods, bus stations, bazaars, schools, district centres — and
 * keeps a route only when both of its ends are found with confidence.
 *
 * A route becomes two stops (its ends), so the planner can say "take SHYT-345
 * from near Al-Xorazmiy to near Xonqa bazaar", and, through a shared hub, one
 * change. It does not know the streets in between and says so. Ends that
 * could not be matched are listed in data/osm/xorazm-unmatched.txt for a
 * person to fix, never guessed.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadBusinesses, publishedOnly } from '../lib/load'
import { nameKey, translit } from '../lib/translit'
import { metres, type Point } from '../lib/transit'

const ROOT = process.cwd()
interface Cand { key: string; name: string; lat: number; lng: number; kind: 'place' | 'stop' | 'poi' | 'district'; district?: string }

const osm = JSON.parse(readFileSync(join(ROOT, 'data/osm/xorazm-places.json'), 'utf8')) as { items: { n?: string; n2?: string; la: number; lo: number; k: 'place' | 'stop' }[] }
const geo = JSON.parse(readFileSync(join(ROOT, 'public/geo/districts.json'), 'utf8')) as { features: { properties: { slug: string; city: string; center?: [number, number] }; geometry: unknown }[] }
const routesFile = JSON.parse(readFileSync(join(ROOT, 'public/geo/xorazm-routes.json'), 'utf8')) as {
  routes: { ref: string; type: 'bus' | 'ebus' | 'minibus'; from: string; to: string; stops?: string[]; returnStops?: string[] }[]
}
const troll = JSON.parse(readFileSync(join(ROOT, 'data/osm/xorazm-trolleybus-ends.json'), 'utf8')) as { ends: { lat: number; lng: number; name: string }[] }
const districtsYaml = readFileSync(join(ROOT, 'data/districts.yaml'), 'utf8')
const dName = (slug: string) => new RegExp(`- slug: ${slug}\\n  name: (.+)`).exec(districtsYaml)?.[1] ?? slug

const cands: Cand[] = []
const wd = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'data/osm/xorazm-wikidata.json'), 'utf8')) as typeof osm } catch { return { items: [] } } })()
for (const it of [...osm.items, ...wd.items]) {
  for (const n of [it.n, it.n2]) if (n && n.trim()) cands.push({ key: nameKey(n), name: translit(n), lat: it.la, lng: it.lo, kind: it.k })
}
const { businesses } = loadBusinesses()
for (const b of publishedOnly(businesses).filter((x) => x.city === 'xorazm')) {
  cands.push({ key: nameKey(b.name), name: b.name, lat: b.location.lat, lng: b.location.lng, kind: 'poi', district: b.district })
}
const centres = new Map<string, Point>()
for (const f of geo.features.filter((x) => x.properties.city === 'xorazm')) {
  const c = f.properties.center
  if (!c) continue
  centres.set(f.properties.slug, { lat: c[1], lng: c[0] })
  cands.push({ key: nameKey(dName(f.properties.slug)), name: dName(f.properties.slug), lat: c[1], lng: c[0], kind: 'district', district: f.properties.slug })
}
// Khiva city has no polygon: its centre is in districts.yaml.
const xiva = /- slug: xiva-shahri[\s\S]*?center: \{ lat: ([\d.]+), lng: ([\d.]+) \}/.exec(districtsYaml)
if (xiva) cands.push({ key: nameKey('Xiva'), name: 'Xiva', lat: +xiva[1]!, lng: +xiva[2]!, kind: 'district' })

/** Edit distance, for names that differ by a letter (Xanqobod / Xonqobod). */
function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[])
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length]![b.length]!
}
const tokens = (k: string) => k.split(' ').filter(Boolean)
const hasAll = (hay: string, needle: string) => {
  const h = new Set(tokens(hay))
  return tokens(needle).length > 0 && tokens(needle).every((t) => h.has(t))
}

/** The best position for an end's name, or why not. */
function locate(raw: string): { p: Point; how: string } | { why: string } {
  const hintRaw = /\(([^)]*)\)/.exec(raw)?.[1]
  const hintKey = hintRaw ? nameKey(hintRaw) : ''
  const core = nameKey(raw)
  const wantsStation = /avtostansiya|bekati|vokzal|dehqon bozor|buyum bozor|bozori|bozor/i.test(translit(raw))
  if (!core) return { why: 'empty name' }

  // 1. Exact name.  2. The name inside a longer one ("Oq Oltin" in "Oq Oltin MFY, Urganch").
  let found = cands.filter((c) => c.key === core)
  if (!found.length) found = cands.filter((c) => c.key.length >= 4 && (hasAll(c.key, core) || (tokens(core).length >= 2 && hasAll(core, c.key))))
  if (!found.length) {
    const joint = core.replace(/ /g, '')
    const max = joint.length < 5 ? 0 : joint.length < 8 ? 1 : 2
    if (max > 0) found = cands.filter((c) => c.kind !== 'district' && Math.abs(c.key.replace(/ /g, '').length - joint.length) <= max && lev(c.key.replace(/ /g, ''), joint) <= max)
  }
  if (!found.length) return { why: 'no place with this name' }

  const rank = (c: Cand) => (wantsStation ? (c.kind === 'stop' ? 0 : c.kind === 'poi' ? 1 : 2) : (c.kind === 'place' ? 0 : c.kind === 'poi' ? 1 : 2))
  found.sort((a, b) => rank(a) - rank(b))
  const best = found.filter((c) => rank(c) === rank(found[0]!))
  // A hint such as "(Shovot tumani)" picks the one inside that district when several are left.
  const near0 = best[0]!
  const spread = Math.max(...best.map((c) => metres(c, near0)))
  if (spread <= 3000) {
    const lat = best.reduce((s, c) => s + c.lat, 0) / best.length, lng = best.reduce((s, c) => s + c.lng, 0) / best.length
    return { p: { lat, lng }, how: `${near0.kind}: ${near0.name}` }
  }
  // Several of the same name: the one nearest the district the route's text points at —
  // a hint in brackets, or a district's own name inside the end's name.
  const ct = new Set(tokens(core))
  const anchors = cands.filter((c) => c.kind === 'district' && (c.key === hintKey || (tokens(c.key).length > 0 && tokens(c.key).every((t) => ct.has(t)))))
  for (const dc of anchors) {
    const closest = [...best].sort((a, b) => metres(a, dc) - metres(b, dc))[0]!
    if (metres(closest, dc) < 12000) return { p: { lat: closest.lat, lng: closest.lng }, how: `${closest.kind}: ${closest.name} (near ${dc.name})` }
  }
  return { why: `${best.length} places with this name, far apart` }
}

const stops: [number, number, string][] = []
const index = new Map<string, number>()
const stopAt = (p: Point, name: string) => {
  const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`
  let i = index.get(key)
  if (i === undefined) { i = stops.length; stops.push([+p.lat.toFixed(5), +p.lng.toFixed(5), name]); index.set(key, i) }
  return i
}
const MODE = { bus: 'b', minibus: 'm', ebus: 't' } as const

const routes: { m: 'b' | 'm' | 't'; r: string; f: string; t: string; s: number[] }[] = []
const unmatched: string[] = []
const matched = new Map<string, string>()
for (const r of routesFile.routes) {
  if (r.stops?.length) continue // 1-E is handled below
  const a = locate(r.from), b = locate(r.to)
  if ('why' in a) unmatched.push(`${r.ref}\t${r.from}\t${a.why}`)
  if ('why' in b) unmatched.push(`${r.ref}\t${r.to}\t${b.why}`)
  if ('why' in a || 'why' in b) continue
  matched.set(r.from, a.how); matched.set(r.to, b.how)
  // A city route (SHIY) is a few kilometres long, the rest tens at most: a longer match means a wrong village of the same name.
  const span = metres(a.p, b.p), limit = /^SHIY/.test(r.ref) ? 25000 : 75000
  if (span > limit) { unmatched.push(`${r.ref}\t${r.from} — ${r.to}\timplausible: ends ${(span / 1000).toFixed(0)} km apart`); continue }
  const i = stopAt(a.p, r.from), j = stopAt(b.p, r.to)
  if (i !== j) routes.push({ m: MODE[r.type], r: r.ref, f: r.from, t: r.to, s: [i, j] })
}

// 1-E: the stops in order, kept only if most of them can be placed.
const e1 = routesFile.routes.find((r) => r.ref === '1-E')
if (e1?.stops) {
  const seq = [...e1.stops, ...(e1.returnStops ?? []).slice(1)]
  const placed: number[] = []
  for (const s of seq) {
    const l = locate(s)
    if ('p' in l) placed.push(stopAt(l.p, s)); else unmatched.push(`1-E\t${s}\t${l.why}`)
  }
  const uniq = placed.filter((v, i) => v !== placed[i - 1])
  if (uniq.length >= Math.ceil(seq.length * 0.6)) routes.push({ m: 't', r: '1-E', f: e1.from, t: e1.to, s: uniq })
}

// The Urgench–Khiva trolleybus: only its two ends are known (from the line OpenStreetMap draws).
{
  const [u, x] = troll.ends
  routes.push({ m: 't', r: 'T1', f: 'Urganç', t: 'Xiva', s: [stopAt(u!, 'Urganç'), stopAt(x!, 'Xiva (Içon qalʼa)')] })
}

// A route runs both ways; the notices give it once. 1-E is a loop whose return is already in its list.
for (const r of [...routes]) if (r.r !== '1-E' && r.s.length === 2) routes.push({ ...r, f: r.t, t: r.f, s: [...r.s].reverse() })
writeFileSync(join(ROOT, 'public/geo/xorazm-transit.json'), JSON.stringify({ source: 'Xorazm viloyati transport boshqarmasi eʼlonlari; joylar OpenStreetMap', fetchedAt: '2026-12-16', walk: 1500, stops, routes }))
// The ends, for the map's transport layer.
const refsAt = new Map<number, string[]>()
for (const r of routes) for (const s of [r.s[0]!, r.s[r.s.length - 1]!]) refsAt.set(s, [...(refsAt.get(s) ?? []), r.r])
writeFileSync(join(ROOT, 'public/geo/terminals-xorazm.json'), JSON.stringify({ stops: stops.map(([lat, lng, name], i) => ({ lat, lng, name, ref: [...new Set(refsAt.get(i) ?? [])].join(', ') })) }))
writeFileSync(join(ROOT, 'data/osm/xorazm-unmatched.txt'), unmatched.join('\n') + '\n')
console.log(`routes placed: ${routes.length} of ${routesFile.routes.length + 1}; stops: ${stops.length}; ends unmatched: ${unmatched.length}`)
