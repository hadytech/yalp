/**
 * The map's basemaps: satellite (the default) and a street map.
 *
 * Both are raster tiles from public servers, so there is no tile archive to
 * host and no key to keep. Esri World Imagery is shown with its required
 * credit; the street layer is OpenStreetMap's own, also credited. Both are
 * fetched only by a visitor who opens a map.
 *
 * Switching between them is a visibility toggle, not a new style, so the
 * places drawn on top stay where they are.
 */
export type Basemap = 'satellite' | 'street'

export const SATELLITE_CREDIT = 'Imagery © Esri, Maxar, Earthstar Geographics'
export const STREET_CREDIT = '© OpenStreetMap contributors'

export function baseStyle(initial: Basemap = 'satellite') {
  const sat = initial === 'satellite'
  return {
    version: 8 as const,
    sources: {
      sat: {
        type: 'raster' as const, tileSize: 256, maxzoom: 19, attribution: SATELLITE_CREDIT,
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      },
      names: {
        type: 'raster' as const, tileSize: 256, maxzoom: 19,
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
      },
      osm: {
        type: 'raster' as const, tileSize: 256, maxzoom: 19, attribution: STREET_CREDIT,
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      },
    },
    layers: [
      { id: 'osm', type: 'raster' as const, source: 'osm', layout: { visibility: sat ? 'none' as const : 'visible' as const } },
      { id: 'sat', type: 'raster' as const, source: 'sat', layout: { visibility: sat ? 'visible' as const : 'none' as const } },
      // The labels start hidden and are switched on after the picture has drawn (AppMap).
      { id: 'names', type: 'raster' as const, source: 'names', layout: { visibility: 'none' as const } },
    ],
  }
}

export function setBasemap(map: { setLayoutProperty: (id: string, k: string, v: string) => void }, b: Basemap) {
  const sat = b === 'satellite'
  map.setLayoutProperty('sat', 'visibility', sat ? 'visible' : 'none')
  map.setLayoutProperty('names', 'visibility', sat ? 'visible' : 'none')
  map.setLayoutProperty('osm', 'visibility', sat ? 'none' : 'visible')
}

/**
 * A logo as a round badge the map can draw: a white disc, the logo inside it.
 * Returns an ImageData of `size`×`size`, or null when the image will not load.
 */
export async function badgeImage(url: string, size = 96, ring = '#ffffff'): Promise<ImageData | null> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.decoding = 'async'
  try {
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error('img')); img.src = url })
  } catch { return null }
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const r = size / 2
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = size * 0.06; g.shadowOffsetY = size * 0.025
  g.fillStyle = ring
  g.beginPath(); g.arc(r, r, r - size * 0.07, 0, Math.PI * 2); g.fill()
  g.shadowColor = 'transparent'
  g.save()
  g.beginPath(); g.arc(r, r, r - size * 0.13, 0, Math.PI * 2); g.clip()
  const inner = size - size * 0.26
  const k = Math.min(inner / img.width, inner / img.height)
  g.drawImage(img, r - (img.width * k) / 2, r - (img.height * k) / 2, img.width * k, img.height * k)
  g.restore()
  return g.getImageData(0, 0, size, size)
}
