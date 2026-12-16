/**
 * Download the 3D icons this site uses.  `npm run icons`
 *
 * Source: Microsoft's Fluent Emoji (3D), MIT licence —
 * https://github.com/microsoft/fluentui-emoji. Each is resized to 96 px and
 * written as WebP to public/icons3d/<key>.webp (about 4-8 KB each), so the
 * site serves its own copies and no visitor's browser talks to GitHub.
 * The licence text is kept next to them in public/icons3d/LICENSE.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const OUT = join(process.cwd(), 'public', 'icons3d')
const BASE = 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets'

/** our key → Fluent folder name */
const ICONS: Record<string, string> = {
  bus: 'Bus', minibus: 'Minibus', trolleybus: 'Trolleybus', ebus: 'Trolleybus', subway: 'Metro', train: 'Train', plane: 'Airplane',
  mosque: 'Mosque', school: 'School', kindergarten: 'Teddy bear', university: 'Graduation cap', college: 'Books',
  market: 'Shopping cart', chain: 'Hamburger', coffee: 'Hot beverage', library: 'Books', bookshop: 'Open book',
  sun: 'Sun', moon: 'Crescent moon', storm: 'Cloud with lightning and rain', snow: 'Snowflake', rain: 'Cloud with rain', tornado: 'Tornado', fog: 'Fog', wind: 'Wind face', cloud: 'Cloud', partly: 'Sun behind small cloud',
  search: 'Magnifying glass tilted left', plus: 'Plus', user: 'Bust in silhouette',
  car: 'Automobile', office: 'Office building', swap: 'Counterclockwise arrows button',
  mountain: 'Snow-capped mountain', water: 'Droplet', border: 'Triangular flag', link: 'Link', satellite: 'Satellite', bike: 'Bicycle', hill: 'Mountain', falls: 'Water wave', lake: 'Water wave', river: 'Droplet', share: 'Link',
  food: 'Fork and knife with plate', beauty: 'Lipstick', health: 'Stethoscope', sights: 'Classical building',
  transport: 'Bus', pin: 'Round pushpin', walk: 'Footprints', shop: 'Shopping bags', bank: 'Bank', hotel: 'Hotel',
  fuel: 'Fuel pump', sport: 'Soccer ball', other: 'Round pushpin', layers: 'Compass', map: 'World map', list: 'Clipboard',
}

mkdirSync(OUT, { recursive: true })
const file = (folder: string) => `${folder.toLowerCase().replace(/ /g, '_')}_3d.png`
let failed = 0
for (const [key, folder] of Object.entries(ICONS)) {
  const url = `${BASE}/${encodeURIComponent(folder)}/3D/${file(folder)}`
  const res = await fetch(url)
  if (!res.ok) { console.log(`✗ ${key} (${folder}) ${res.status}`); failed++; continue }
  const webp = await sharp(Buffer.from(await res.arrayBuffer())).resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toBuffer()
  writeFileSync(join(OUT, `${key}.webp`), webp)
  console.log(`✓ ${key.padEnd(14)} ${webp.length} B`)
}
const lic = await fetch('https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/LICENSE')
if (lic.ok) writeFileSync(join(OUT, 'LICENSE'), 'Fluent Emoji (3D) © Microsoft Corporation, MIT License\nhttps://github.com/microsoft/fluentui-emoji\n\n' + await lic.text())
console.log(failed ? `${failed} failed` : 'all downloaded')
