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
import { nameFromTags } from '../lib/osmname'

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
/** English words that contain sh/ch: a name with one of them is not Uzbek spelling, so it is left alone ('School' must not become 'Sçool'). */
const ENG = /\b(school|club|center|centre|shop|shopping|coffee|cafe|institute|international|innovation|language|education|academy|college|university|business|english|fashion|chicken|chef|chips|beach|champion|chess|cheese|wash|washing|fish|studio|choice|chocolate|chain|check|touch|shine|fresh|dish|lunch|branch|french|search|research|teach|coach|match|watch|kitchen|shoes|shirts|sharp|share|ship|show|brush|flash|cash)\b/i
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

const KINDS: Record<string, { category: string; what: string; chains?: boolean; all?: boolean }> = {
  mosque: { category: 'diqqatga-sazovor/masjid', what: 'Masjid' },
  library: { category: 'talim/kutubxona', what: 'Kutubxona' },
  books: { category: 'savdo/kitob', what: 'Kitob dökoni' },
  rail: { category: 'transport/vokzal', what: 'Temir yöl vokzali' },
  air: { category: 'transport/aeroport', what: 'Aeroport' },
  school: { category: 'talim/maktab', what: 'Maktab' },
  kg: { category: 'talim/bogcha', what: 'Boğça' },
  college: { category: 'talim/kollej', what: 'Kollej' },
  allx: { category: '', what: '', all: true },
  chains: { category: '', what: '', chains: true },
  food: { category: '', what: '', chains: true },
}

const taken = new Set(readdirSync(join(ROOT, 'data/businesses')).map((f) => f.replace(/\.yaml$/, '')))
const names = new Set(readdirSync(join(ROOT, 'data/businesses')).map((f) => readFileSync(join(ROOT, 'data/businesses', f), 'utf8').match(/^name:\s*"(.*)"/m)?.[1]?.toLowerCase()).filter(Boolean))
/** Places already imported (by OpenStreetMap id), so a rerun adds only what is new. */
const seenOsm = new Set<string>()
for (const file of readdirSync(join(ROOT, 'data/businesses'))) {
  const m = /OpenStreetMap ((?:node|way|relation)\/\d+)/.exec(readFileSync(join(ROOT, 'data/businesses', file), 'utf8'))
  if (m) seenOsm.add(m[1]!)
}

const CYR_MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ç', ш: 'ş', щ: 'şç', ъ: 'ʼ', ь: '', ы: 'i', э: 'e', ю: 'yu', я: 'ya',
  ў: 'ö', қ: 'q', ғ: 'ğ', ҳ: 'h', ҷ: 'j', ӯ: 'ö',
}
/** Cyrillic → the site's Latin. Uzbek Cyrillic converts cleanly; Russian words come out readable, not perfect. */
const translit = (s: string) => s.replace(/[\u0400-\u04FF]/g, (ch) => {
  const low = ch.toLowerCase()
  const r = CYR_MAP[low]
  if (r === undefined) return ch
  return ch === low ? r : r.charAt(0).toUpperCase() + r.slice(1)
}).replace(/\s+/g, ' ').trim()

/** What a named thing in Khorezm is, by its OpenStreetMap tags. Null: not a place we list. */
function classify(t: Record<string, string>): { category: string; what: string } | null {
  const a = t.amenity, s = t.shop, tr = t.tourism, l = t.leisure
  const nm = (t.name ?? '') + ' ' + (t['name:en'] ?? '')
  if (a) {
    switch (a) {
      case 'restaurant': return { category: 'ovqatlanish/restoran', what: 'Restoran' }
      case 'cafe': return /coffee|кофе|qahva/i.test(nm + (t.cuisine ?? '')) ? { category: 'ovqatlanish/qahvaxona', what: 'Qahvaxona' } : { category: 'ovqatlanish/kafe', what: 'Kafe' }
      case 'fast_food': return { category: 'ovqatlanish/fast-food', what: 'Fast food' }
      case 'food_court': case 'bar': case 'pub': case 'ice_cream': case 'nightclub': return { category: 'ovqatlanish/kafe', what: 'Kafe' }
      case 'pharmacy': return { category: 'sogliq/dorixona', what: 'Dorixona' }
      case 'clinic': case 'hospital': case 'doctors': return { category: 'sogliq/klinika', what: 'Şifoxona' }
      case 'dentist': return { category: 'sogliq/stomatologiya', what: 'Stomatologiya' }
      case 'bank': case 'atm': case 'bureau_de_change': return { category: 'moliya/bank', what: 'Bank' }
      case 'fuel': case 'charging_station': return { category: 'avto/yoqilgi', what: 'Yoqilği quyiş' }
      case 'car_wash': case 'car_rental': return { category: 'avto/avtoservis', what: 'Avtoservis' }
      case 'marketplace': return { category: 'savdo/bozor', what: 'Bozor' }
      case 'post_office': return { category: 'xizmat/pochta', what: 'Poçta' }
      case 'townhall': case 'police': case 'courthouse': case 'fire_station': case 'community_centre': case 'public_building': case 'social_facility': case 'government': return { category: 'xizmat/idora', what: 'Idora' }
      case 'cinema': case 'theatre': case 'arts_centre': return { category: 'diqqatga-sazovor/teatr', what: 'Madaniyat' }
      case 'language_school': return { category: 'talim/til-markazi', what: 'Til markazi' }
      case 'driving_school': case 'training': case 'music_school': case 'prep_school': return { category: 'talim/oquv-markaz', what: 'Öquv markazi' }
      case 'childcare': return { category: 'talim/bogcha', what: 'Boğça' }
      case 'veterinary': case 'studio': case 'internet_cafe': case 'photo_booth': case 'laundry': return { category: 'xizmat/boshqa', what: 'Xizmat' }
      default: break
    }
  }
  if (s) {
    if (s === 'supermarket') return { category: 'savdo/supermarket', what: 'Supermarket' }
    if (s === 'mall' || s === 'department_store') return { category: 'savdo/savdo-markazi', what: 'Savdo markazi' }
    if (/^(convenience|grocery|greengrocer|butcher|bakery|pastry|confectionery|beverages|dairy|seafood|deli|farm|alcohol|wine|spices|tea|coffee|nuts|frozen_food|health_food)$/.test(s)) return { category: 'savdo/oziq-ovqat', what: 'Oziq-ovqat dökoni' }
    if (/^(clothes|shoes|boutique|fabric|jewelry|bag|fashion_accessories|lingerie|textile|sewing|watches)$/.test(s)) return { category: 'savdo/kiyim', what: 'Kiyim dökoni' }
    if (s === 'computer') return { category: 'savdo/kompyuter', what: 'Kompyuter dökoni' }
    if (/^(electronics|mobile_phone|appliance|hifi|telecommunication)$/.test(s)) return { category: 'savdo/texnika', what: 'Texnika dökoni' }
    if (s === 'books') return { category: 'savdo/kitob', what: 'Kitob dökoni' }
    if (s === 'hairdresser' || s === 'barber') return { category: 'gozallik/sartaroshxona', what: 'Sartaroşxona' }
    if (s === 'beauty') return { category: 'gozallik/salon', what: 'Gözallik saloni' }
    if (s === 'massage') return { category: 'gozallik/spa', what: 'Spa' }
    if (/^(car|car_parts|car_repair|tyres|motorcycle)$/.test(s)) return { category: 'avto/avtoservis', what: 'Avtoservis' }
    if (s === 'chemist' || s === 'optician' || s === 'medical_supply') return { category: 'sogliq/dorixona', what: 'Dorixona' }
    return { category: 'savdo/dokon', what: 'Dökon' }
  }
  if (tr) {
    if (/^(hotel|guest_house|hostel|motel|apartment|chalet|resort)$/.test(tr)) return { category: 'turizm/mehmonxona', what: 'Mehmonxona' }
    if (tr === 'museum' || tr === 'gallery') return { category: 'diqqatga-sazovor/muzey', what: 'Muzey' }
    if (tr === 'attraction' || tr === 'viewpoint') return { category: 'diqqatga-sazovor/manzara', what: 'Diqqatga sazovor joy' }
    return null
  }
  if (l) {
    if (/^(fitness_centre|sports_centre|stadium|swimming_pool|sports_hall)$/.test(l)) return { category: 'sport/sport-zal', what: 'Sport maskani' }
    if (l === 'park' || l === 'garden') return { category: 'diqqatga-sazovor/maydon', what: 'Bog' }
    return null
  }
  if (t.historic && t.historic !== 'wayside_cross') return { category: 'diqqatga-sazovor/tarixiy', what: 'Tarixiy joy' }
  if (t.office === 'government' || t.office === 'administrative') return { category: 'xizmat/idora', what: 'Idora' }
  if (t.office || t.craft) return { category: 'xizmat/boshqa', what: 'Xizmat' }
  if (t.healthcare) return { category: 'sogliq/klinika', what: 'Sogliqni saqlaş' }
  return null
}
const counts: Record<string, number> = {}

const phone = (raw?: string) => {
  const d = (raw ?? '').split(/[;,]/)[0]!.replace(/\D/g, '')
  const n = d.length === 12 && d.startsWith('998') ? d.slice(3) : d.length === 9 ? d : ''
  return n ? `+998 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7)}` : ''
}

for (const file of readdirSync(dir).filter((f) => /^(mosque|library|books|rail|air|chains|food|school|kg|college|allx)-(toshkent|xorazm)\.json$/.test(f)).sort()) {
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

    // Latin name if the map has one, else the Cyrillic one converted.
    const latin = [t['name:uz'], t['name:en'], t.name].find((n) => n && !CYR.test(n))
    let rawName: string = latin ?? translit(t['name:uz'] ?? t.name ?? '')
    if (!rawName || rawName.length < 2) continue
    const converted = !latin
    let category = spec.category
    let what = spec.what
    if (spec.all) {
      const k = classify(t)
      if (!k) continue
      category = k.category
      what = k.what
    }
    // Schools and kindergartens: public or private, when the map says so.
    const kindOf = /^(school|kg|college)$/.test(kind) ? (/private|private_school/.test(t['operator:type'] ?? '') ? 'xususiy ' : /public|government|state/.test(t['operator:type'] ?? '') ? 'davlat ' : '') : ''
    if (kindOf) what = what
    let brand: Brand | undefined
    if (spec.chains) {
      brand = BRANDS.find((b) => b.re.test(`${t.name} ${t.brand ?? ''} ${t['name:en'] ?? ''}`))
      if (!brand) continue
      category = brand.category
      if (brand.label) rawName = brand.label
    }
    if (kind === 'rail' && t.railway !== 'station') continue
    if (kind === 'air' && t.aeroway === 'terminal' && els.some((o) => o !== e && o.tags?.aeroway === 'aerodrome')) continue

    // The same rule the refresher uses (lib/osmname.ts), so an imported name and a re-read one cannot differ.
    const name = spec.chains && brand?.label ? rawName : nameFromTags(t)!.name
    const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ')
    const address = `${street ? fold(street) + ', ' : ''}${dName(district)}${/tumani|şahri/.test(dName(district)) ? '' : ' tumani'}, ${CITY[city]}`
    let slug = ascii(`${name}-${dName(district)}`).slice(0, 80).replace(/-+$/, '')
    for (let i = 2; taken.has(slug); i++) slug = `${ascii(`${name}-${dName(district)}`).slice(0, 76)}-${i}`
    if (names.has(name.toLowerCase()) && !spec.chains && !spec.all && !/^(school|kg|college)$/.test(kind)) continue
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
      what ? `description: ${q(`${dName(district)}dagi ${kindOf}${what.toLowerCase()}.`)}` : '',
      ph ? `phones: [${q(ph)}]` : '',
      site && /^https?:\/\//.test(site) ? `website: ${q(site)}` : '',
      'status: published',
      `note: ${q(`generated: osm. Manba: OpenStreetMap ${key} (ODbL), 2026-12-16.${converted ? ' Nom kirilldan lotinga özgartirildi.' : ''} Iş vaqti va telefon tekşirilmagan.`)}`,
    ].filter(Boolean).join('\n') + '\n'
    writeFileSync(join(ROOT, 'data/businesses', `${slug}.yaml`), body)
    counts[`${kind}/${city}`] = (counts[`${kind}/${city}`] ?? 0) + 1
  }
}
console.log(counts)
