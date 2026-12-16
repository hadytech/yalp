import { REGION_SLUGS } from '../../lib/uzregions'
import { catalog, lastModified, DEFAULT_CITY } from '../utils/catalog'

export default defineEventHandler((event) => {
  const base = (useRuntimeConfig().public.siteUrl as string).replace(/\/$/, '')

  const urls = [
    { loc: '/', priority: '1.0' },
    // /qidiruv is deliberately absent — it is noindex, being thin and
    // duplicative of the pages it links to.
    { loc: '/qoshish', priority: '0.5' },
    { loc: '/tumanlar', priority: '0.6' },
    { loc: '/royxat', priority: '0.8' },
    { loc: '/ozbekiston', priority: '0.7' },
    { loc: '/viloyatlar', priority: '0.7' },
    { loc: '/masofa', priority: '0.6' },
    { loc: '/xarita', priority: '0.5' },
    ...REGION_SLUGS.map((s) => ({ loc: `/viloyat/${s}`, priority: '0.6' })),
    { loc: '/metro', priority: '0.7' },
    { loc: '/yol', priority: '0.6' },
    { loc: '/yonalishlar', priority: '0.5' },
    ...catalog.cities.filter((c) => !c.default).map((c) => ({ loc: `/${c.slug}/tumanlar`, priority: '0.6' })),
    ...catalog.cities.filter((c) => !c.default).map((c) => ({ loc: `/${c.slug}/royxat`, priority: '0.8' })),
    // Each non-default city's own home page (the default city is '/').
    ...catalog.cities.filter((c) => !c.default).map((c) => ({ loc: `/${c.slug}`, priority: '0.9' })),
    ...catalog.businesses.map((b) => ({
      loc: `/b/${b.slug}`,
      priority: '0.8',
      lastmod: lastModified(b.slug),
    })),
    ...[...new Set(catalog.businesses.map((b) => b.district))]
      .map((d) => ({ loc: `/tuman/${d}`, priority: '0.7' })),
    // One category page per city that has listings in it; the default
    // city keeps the short URL.
    ...[...new Set(catalog.businesses.map((b) => `${b.city}/${b.categoryTop}`))]
      .map((pair) => {
        const [city, cat] = pair.split('/')
        return { loc: city === DEFAULT_CITY.slug ? `/kategoriya/${cat}` : `/${city}/kategoriya/${cat}`, priority: '0.7' }
      }),
    // The city belongs to the listing, not to a literal: this used to write
    // every landing page under /toshkent/, Khorezm's included.
    ...[...new Set(catalog.businesses.map((b) => `${b.city}/${b.district}/${b.categoryTop}`))]
      .map((p) => ({ loc: `/${p}`, priority: '0.7' })),
  ]

  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => {
  const lastmod = 'lastmod' in u && u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''
  return `  <url><loc>${base}${u.loc}</loc>${lastmod}<priority>${u.priority}</priority></url>`
}).join('\n')}
</urlset>`
})
