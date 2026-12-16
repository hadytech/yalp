/**
 * Latest population of each region and district, from Wikidata (CC0).
 *   tsx scripts/fetch-uz-population.ts <dir>
 *
 * <dir> is the folder of Overpass downloads (build-uzbekistan.ts's input):
 * every boundary relation there carries its Wikidata id. Wikidata's
 * population statement (P1082) comes with a "point in time" qualifier; the
 * newest one wins, and its year travels with the number — the interface
 * shows "(2024)" beside it rather than pretending it is this year's.
 * Writes data/osm/uz-population.json.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]!
const ids = new Set<string>()
for (const f of readdirSync(dir).filter((x) => /^(reg|dist)-\d+\.json$|^regions-meta\.json$|^kk-meta\.json$/.test(x))) {
  for (const e of JSON.parse(readFileSync(join(dir, f), 'utf8')) as { tags?: Record<string, string> }[]) if (e.tags?.wikidata) ids.add(e.tags.wikidata)
}
console.log(ids.size, 'items with a Wikidata id')

const out: Record<string, { p: number; y: number }> = {}
const list = [...ids]
for (let i = 0; i < list.length; i += 60) {
  const values = list.slice(i, i + 60).map((q) => `wd:${q}`).join(' ')
  const q = `SELECT ?item ?pop ?t WHERE { VALUES ?item { ${values} } ?item p:P1082 ?st . ?st ps:P1082 ?pop . OPTIONAL { ?st pq:P585 ?t } }`
  const res = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { 'user-agent': 'yalp-import/1.0 (https://github.com/hadytech/yalp)', accept: 'application/sparql-results+json' } })
  if (!res.ok) { console.warn('wikidata', res.status); continue }
  const j = (await res.json()) as { results: { bindings: Record<string, { value: string }>[] } }
  for (const b of j.results.bindings) {
    const id = b.item!.value.split('/').pop()!
    const y = b.t ? new Date(b.t.value).getUTCFullYear() : 0
    const p = Number(b.pop!.value)
    if (!Number.isFinite(p) || p <= 0) continue
    if (!out[id] || y > out[id]!.y) out[id] = { p, y }
  }
}
writeFileSync(join(process.cwd(), 'data/osm/uz-population.json'), JSON.stringify(out))
console.log(Object.keys(out).length, 'populations')
