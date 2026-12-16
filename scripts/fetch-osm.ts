/**
 * Fetch places from OpenStreetMap through Overpass.  `tsx scripts/fetch-osm.ts <out-dir>`
 * One JSON file per kind and city, each element reduced to what import-osm.ts reads.
 * Overpass is shared and often at capacity, so mirrors and retries are built in.
 */
import { writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
const CITIES = { toshkent: '41.15,69.10,41.45,69.55', xorazm: '40.90,59.90,42.20,61.60' } as const
const KINDS: Record<string, string> = {
  mosque: 'nwr["amenity"="place_of_worship"]["religion"="muslim"]["name"]',
  library: 'nwr["amenity"="library"]["name"]',
  books: 'nwr["shop"="books"]["name"]',
  chains: 'nwr["shop"~"supermarket|convenience|mall"]["name"~"Korzinka|Makro|Havas|Carrefour|Magnit|Baraka|Корзинка|Макро|Хавас"]',
}
// two queries for chains: shops and eateries
const EXTRA: Record<string, string> = {
  rail: 'nwr["railway"="station"]["name"]["station"!="subway"]["subway"!="yes"]',
  air: 'nwr["aeroway"~"aerodrome|terminal"]["name"]',
  food: 'nwr["amenity"~"fast_food|restaurant|cafe"]["name"~"Evos|EVOS|Oqtepa|KFC|Les Ailes|Max ?Way|Bellissimo|Chopar|Safia|Bon!|Black Star|Burger|Papa John|Dodo|Додо|Эвос|Макс ?Вэй|Чопар|Беллиссимо|Оқтепа|Coffee|Cafe 1|Bon Cafe|Starbucks|Gloria Jean|Costa|Segafredo",i]',
}
// Added later: education for both cities, and everything named in Khorezm.
const MORE: Record<string, { sel: string; only?: keyof typeof CITIES }> = {
  school: { sel: 'nwr["amenity"="school"]["name"]' },
  kg: { sel: 'nwr["amenity"="kindergarten"]["name"]' },
  college: { sel: 'nwr["amenity"="college"]["name"]' },
  allx: { only: 'xorazm', sel: 'nwr[~"^(amenity|shop|tourism|leisure|office|craft|healthcare|historic)$"~"."]["name"]["amenity"!~"school|kindergarten|college|university|place_of_worship|library|bench|waste_basket|parking|parking_space|parking_entrance|toilets|shelter|bicycle_parking|fountain|drinking_water|post_box|recycling|waste_disposal|vending_machine|clock|bus_station"]' },
  places: { only: 'xorazm', sel: 'nwr["place"~"city|town|village|hamlet|suburb|neighbourhood|quarter|locality"]["name"]' },
  mfy: { only: 'xorazm', sel: 'rel["boundary"="administrative"]["admin_level"~"^(8|9|10|11)$"]["name"]' },
  resid: { only: 'xorazm', sel: 'nwr["landuse"="residential"]["name"]' },
  stops: { only: 'xorazm', sel: 'nwr["amenity"~"marketplace|bus_station"]["name"]' },
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function run(q: string): Promise<any[]> {
  for (let round = 0; round < 8; round++) {
    for (const url of MIRRORS) {
      try {
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'yalp-import/1.0 (+https://github.com/hadytech/yalp)' }, signal: AbortSignal.timeout(120_000) })
        if (res.ok) return ((await res.json()) as any).elements
      } catch { /* next mirror */ }
    }
    await sleep(8000 * (round + 1))
  }
  throw new Error('Overpass unavailable')
}

const out = process.argv[2]!
const only = process.argv[3]?.split(',')
const all: Record<string, { sel: string; only?: string }> = { ...Object.fromEntries(Object.entries({ ...KINDS, ...EXTRA }).map(([k, v]) => [k, { sel: v }])), ...MORE }
for (const [kind, { sel, only: cityOnly }] of Object.entries(all)) {
  if (only && !only.includes(kind)) continue
  for (const [city, bbox] of Object.entries(CITIES)) {
    if (cityOnly && cityOnly !== city) continue
    const file = join(out, `${kind}-${city}.json`)
    if (existsSync(file)) continue
    const els = await run(`[out:json][timeout:60];(${sel}(${bbox}););out center tags;`)
    writeFileSync(file, JSON.stringify(els))
    console.log(kind, city, els.length)
  }
}
