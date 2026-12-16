/**
 * Turn the OpenStreetMap extracts from fetch-osm.ts into listings.
 *   tsx scripts/import-osm.ts <dir-with-json>
 *
 * Mosques, libraries, bookshops, railway stations, airports, and the
 * chains (food, coffee, supermarkets). The district of each place comes
 * from its coordinates and the district boundaries, never from a guess; a
 * place outside every district (across the border, say) is dropped.
 * A place whose name is Cyrillic only is skipped rather than transliterated
 * by a program: a wrong spelling of a mosque's name is worse than a gap.
 * Files are marked `generated: osm`; a hand-edited file is never overwritten.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { districtAt, type BoundaryFeature } from '../lib/geomap'

const ROOT = process.cwd()
const dir = process.argv[2]!
const geo = JSON.parse(readFileSync(join(ROOT, 'public/geo/districts.json'), 'utf8')) as { features: BoundaryFeature[] }
const districtsYaml = readFileSync(join(ROOT, 'data/districts.yaml'), 'utf8')
const dName = (s: string) => new RegExp(`- slug: ${s}\\n  name: (.+)`).exec(districtsYaml)?.[1] ?? s
const CITY: Record<string, string> = { toshkent: 'Toşkent', xorazm: 'Xorazm' }

const fold = (s: string) => s
  .replace(/([oOgG])['’ʻʼ‘`´]/g, (_, c: string) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' } as Record<string, string>)[c]!)
  .replace(/sh/g, 'ş').replace(/Sh/g, 'Ş').replace(/ch/g, 'ç').replace(/Ch/g, 'Ç')
  .replace(/['’ʻʼ‘`´]/g, 'ʼ')
const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’ʻʼ‘`´]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const CYR = /[Ѐ-ӿ]/
const q = (s: string) => JSON.stringify(s)

interface Brand { re: RegExp; label: string; category: string; site?: string }
const BRANDS: Brand[] = [
  { re: /korzinka|корзинка/i, label: 'Korzinka', category: 'savdo/supermarket', site: 'https://korzinka.uz/' },
  { re: /\bmakro\b|макро/i, label: 'Makro', category: 'savdo/supermarket', site: 'https://makromarket.uz/' },
  { re: /havas|хавас/i, label: 'Havas', category: 'savdo/supermarket' },
  { re: /carrefour/i, label: 'Carrefour', category: 'savdo/supermarket' },
  { re: /magnit|магнит/i, label: 'Magnit', category: 'savdo/supermarket' },
  { re: /baraka/i, label: 'Baraka', category: 'savdo/supermarket' },
  { re: /evos|эвос/i, label: 'Evos', category: 'ovqatlanish/fast-food', site: 'https://evos.uz/' },
  { re: /oqtepa|оқтепа|октепа/i, label: 'Oqtepa Lavash', category: 'ovqatlanish/fast-food' },
  { re: /\bkfc\b/i, label: 'KFC', category: 'ovqatlanish/fast-food' },
  { re: /les ailes/i, label: 'Les Ailes', category: 'ovqatlanish/fast-food', site: 'https://lesailes.uz/' },
  { re: /max ?way|макс ?вэй/i, label: 'MaxWay', category: 'ovqatlanish/fast-food', site: 'https://maxway.uz/' },
  { re: /bellissimo|беллиссимо/i, label: 'Bellissimo', category: 'ovqatlanish/fast-food', site: 'https://bellissimo.uz/' },
  { re: /chopar|чопар/i, label: 'Chopar Pizza', category: 'ovqatlanish/fast-food' },
  { re: /papa john/i, label: "Papa John's", category: 'ovqatlanish/fast-food' },
  { re: /dodo|додо/i, label: 'Dodo Pizza', category: 'ovqatlanish/fast-food' },
  { re: /black star/i, label: 'Black Star Burger', category: 'ovqatlanish/fast-food' },
  { re: /safia/i, label: 'Safia', category: 'ovqatlanish/kafe' },
  { re: /bon!?\s*cafe|\bbon!/i, label: 'Bon!', category: 'ovqatlanish/qahvaxona', site: 'https://boncafe.uz/' },
  { re: /starbucks|gloria jean|costa coffee|segafredo/i, label: '', category: 'ovqatlanish/qahvaxona' },
  { re: /coffee|кофе|qahva/i, label: '', category: 'ovqatlanish/qahvaxona' },
]

const KINDS: Record<string, { category: string; what: string; chains?: boolean }> = {
  mosque: { category: 'diqqatga-sazovor/masjid', what: 'Masjid' },
  library: { category: 'talim/kutubxona', what: 'Kutubxona' },
  books: { category: 'savdo/kitob', what: 'Kitob dökoni' },
  rail: { category: 'transport/vokzal', what: 'Temir yöl vokzali' },
  air: { category: 'transport/aeroport', what: 'Aeroport' },
  chains: { category: '', what: '', chains: true },
  food: { category: '', what: '', chains: true },
}

const taken = new Set(readdirSync(join(ROOT, 'data/businesses')).map((f) => f.replace(/\.yaml$/, '')))
const names = new Set(readdirSync(join(ROOT, 'data/businesses')).map((f) => readFileSync(join(ROOT, 'data/businesses', f), 'utf8').match(/^name:\s*"(.*)"/m)?.[1]?.toLowerCase()).filter(Boolean))
const seenOsm = new Set<string>()
const counts: Record<string, number> = {}

const phone = (raw?: string) => {
  const d = (raw ?? '').split(/[;,]/)[0]!.replace(/\D/g, '')
  const n = d.length === 12 && d.startsWith('998') ? d.slice(3) : d.length === 9 ? d : ''
  return n ? `+998 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7)}` : ''
}

for (const file of readdirSync(dir).filter((f) => /^(mosque|library|books|rail|air|chains|food)-(toshkent|xorazm)\.json$/.test(f)).sort()) {
  const kind = file.split('-')[0]!
  const spec = KINDS[kind]!
  const els = JSON.parse(readFileSync(join(dir, file), 'utf8')) as any[]
  for (const e of els) {
    const key = `${e.type}/${e.id}`
    if (seenOsm.has(key)) continue
    seenOsm.add(key)
    const t = e.tags ?? {}
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon
    if (lat == null || lng == null) continue
    const district = districtAt(lng, lat, geo.features)
    if (!district) continue
    const f = geo.features.find((x) => x.properties.slug === district)!
    const city = f.properties.city

    let rawName: string = t['name:uz'] && !CYR.test(t['name:uz']) ? t['name:uz'] : t['name:en'] ?? t.name
    if (!rawName || CYR.test(rawName)) continue
    let category = spec.category
    let brand: Brand | undefined
    if (spec.chains) {
      brand = BRANDS.find((b) => b.re.test(`${t.name} ${t.brand ?? ''} ${t['name:en'] ?? ''}`))
      if (!brand) continue
      category = brand.category
      if (brand.label) rawName = brand.label
    }
    if (kind === 'rail' && t.railway !== 'station') continue
    if (kind === 'air' && t.aeroway === 'terminal' && els.some((o) => o !== e && o.tags?.aeroway === 'aerodrome')) continue

    const name = spec.chains ? rawName : fold(rawName)
    const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ')
    const address = `${street ? fold(street) + ', ' : ''}${dName(district)}${/tumani|şahri/.test(dName(district)) ? '' : ' tumani'}, ${CITY[city]}`
    let slug = ascii(`${name}-${dName(district)}`).slice(0, 80)
    for (let i = 2; taken.has(slug); i++) slug = `${ascii(`${name}-${dName(district)}`).slice(0, 76)}-${i}`
    if (names.has(name.toLowerCase()) && !spec.chains) continue
    taken.add(slug)

    const ph = phone(t.phone ?? t['contact:phone'])
    const site = (t.website ?? t['contact:website'] ?? brand?.site) as string | undefined
    const body = [
      `name: ${q(name)}`,
      `city: ${city}`,
      `category: ${q(category)}`,
      `district: ${district}`,
      `address: ${q(address)}`,
      'location:', `  lat: ${(+lat).toFixed(5)}`, `  lng: ${(+lng).toFixed(5)}`,
      spec.what ? `description: ${q(`${dName(district)}dagi ${spec.what.toLowerCase()}.`)}` : '',
      ph ? `phones: [${q(ph)}]` : '',
      site && /^https?:\/\//.test(site) ? `website: ${q(site)}` : '',
      'status: published',
      `note: ${q(`generated: osm. Manba: OpenStreetMap ${key} (ODbL), 2026-12-16. Iş vaqti va telefon tekşirilmagan.`)}`,
    ].filter(Boolean).join('\n') + '\n'
    writeFileSync(join(ROOT, 'data/businesses', `${slug}.yaml`), body)
    counts[`${kind}/${city}`] = (counts[`${kind}/${city}`] ?? 0) + 1
  }
}
console.log(counts)
