/**
 * Settlements of Khorezm with coordinates, from Wikidata (CC0).  `tsx scripts/fetch-wikidata-places.ts`
 * Written to data/osm/xorazm-wikidata.json; build-xorazm-transit.ts reads it
 * as one more source of "where is this village".
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const q = `
SELECT ?item ?uz ?ru ?en ?coord WHERE {
  SERVICE wikibase:box { ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point(59.9 40.9)"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point(61.6 42.2)"^^geo:wktLiteral . }
  ?item wdt:P31/wdt:P279* wd:Q486972 .
  OPTIONAL { ?item rdfs:label ?uz FILTER(LANG(?uz)="uz") }
  OPTIONAL { ?item rdfs:label ?ru FILTER(LANG(?ru)="ru") }
  OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en)="en") }
}`
const res = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), {
  headers: { 'user-agent': 'yalp-import/1.0 (https://github.com/hadytech/yalp)', accept: 'application/sparql-results+json' },
})
if (!res.ok) throw new Error(`wikidata ${res.status}`)
const j = (await res.json()) as { results: { bindings: Record<string, { value: string }>[] } }
const items = j.results.bindings.flatMap((b) => {
  const m = /Point\(([\d.]+) ([\d.]+)\)/.exec(b.coord!.value)
  if (!m) return []
  return [{ n: b.uz?.value ?? b.en?.value ?? b.ru?.value ?? '', n2: b.ru?.value ?? b.en?.value, la: +(+m[2]!).toFixed(5), lo: +(+m[1]!).toFixed(5), k: 'place' as const, t: 'wikidata' }].filter((x) => x.n)
})
writeFileSync(join(process.cwd(), 'data/osm/xorazm-wikidata.json'), JSON.stringify({ source: 'Wikidata (CC0)', fetchedAt: '2026-12-16', items }))
console.log(items.length, 'settlements')
