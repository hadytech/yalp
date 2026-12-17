/*
 * Keeps map tiles, so a place you have looked at once opens instantly the next
 * time and still draws with no connection.
 *
 * What it caches: the satellite and street tiles the map asks for, and the
 * small images and data files it draws with. Cache first — a tile of a given
 * address does not change meaningfully from one visit to the next — with the
 * newest ~900 tiles kept, so it cannot grow without bound. Nothing else is
 * touched: pages, scripts and API calls go straight to the network, and
 * the user's data is never stored here.
 */
const TILES = 'yalp-tiles-v1'
const ASSETS = 'yalp-assets-v1'
const MAX_TILES = 900

const isTile = (u) => /^https:\/\/(server\.arcgisonline\.com\/ArcGIS\/rest\/services\/(World_Imagery|Reference\/World_Boundaries_and_Places)\/MapServer\/tile\/|tile\.openstreetmap\.org\/\d)/.test(u)
const isAsset = (u) => {
  const x = new URL(u)
  return x.origin === self.location.origin && /^\/(icons3d|logos|geo)\//.test(x.pathname)
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![TILES, ASSETS].includes(k)) await caches.delete(k)
    await self.clients.claim()
  })())
})

async function trim(cache) {
  const keys = await cache.keys()
  if (keys.length <= MAX_TILES) return
  for (const k of keys.slice(0, keys.length - MAX_TILES)) await cache.delete(k)
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = req.url
  if (isTile(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(TILES)
      const hit = await cache.match(req)
      if (hit) return hit
      const res = await fetch(req)
      // Only whole, successful answers; an error or an opaque response is not worth keeping.
      if (res.ok && res.type !== 'opaque') { cache.put(req, res.clone()); trim(cache) }
      return res
    })())
  } else if (isAsset(url)) {
    // Stale while revalidate: show what we have, refresh it for next time.
    event.respondWith((async () => {
      const cache = await caches.open(ASSETS)
      const hit = await cache.match(req)
      const fresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res }).catch(() => hit)
      return hit ?? fresh
    })())
  }
})
