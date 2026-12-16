/**
 * The country overlay for the map: regions, districts, rivers, lakes, the
 * sea, peaks, hills and waterfalls of Uzbekistan.
 *
 * It only adds sources and layers to a MapLibre map that already exists, so
 * the same map component serves a city (places, metro, logos) and the whole
 * country. The data is four GeoJSON files in public/geo, written by
 * `npm run uzbekistan`; none of it is fetched until this runs.
 *
 * There are no text layers: the basemap has no glyph server (and a glyph
 * server would be one more third party). Names appear when a feature is
 * tapped, and the satellite layer carries its own place labels.
 */
import type { Map as MapLibreMap, MapLayerMouseEvent, MapMouseEvent, LngLatLike } from 'maplibre-gl'

export type CountryLayer = 'borders' | 'water' | 'mountains'

/** Layer ids that belong to each toggle. */
export const COUNTRY_LAYERS: Record<CountryLayer, string[]> = {
  borders: ['uz-district-line', 'uz-region-line', 'uz-region-fill'],
  water: ['uz-rivers', 'uz-lakes'],
  mountains: ['uz-peaks', 'uz-hills', 'uz-falls', 'uz-ranges'],
}

export function setCountryLayer(map: MapLibreMap, key: CountryLayer, on: boolean) {
  for (const id of COUNTRY_LAYERS[key]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
}

interface Ctx {
  asset: (p: string) => string
  /** Plain-text popup builder, so this file has no HTML-escaping of its own to get wrong. */
  popup: (at: LngLatLike, lines: { title: string; sub?: string[]; href?: string }) => void
  t: (key: string, params?: Record<string, string | number>) => string
  fetchJson: <T>(url: string) => Promise<T>
}

const fmt = (n: number) => new Intl.NumberFormat('en').format(Math.round(n)).replace(/,/g, ' ')

export async function addCountry(map: MapLibreMap, ctx: Ctx) {
  const [regions, districts, nature] = await Promise.all([
    ctx.fetchJson<GeoJSON.FeatureCollection>(ctx.asset('geo/uz-regions.geojson')),
    ctx.fetchJson<GeoJSON.FeatureCollection>(ctx.asset('geo/uz-districts.geojson')),
    ctx.fetchJson<GeoJSON.FeatureCollection>(ctx.asset('geo/uz-nature.geojson')),
  ])
  map.addSource('uz-regions', { type: 'geojson', data: regions })
  map.addSource('uz-districts', { type: 'geojson', data: districts })
  map.addSource('uz-nature', { type: 'geojson', data: nature })

  // Water first, borders over it, icons on top.
  map.addLayer({ id: 'uz-lakes', type: 'fill', source: 'uz-nature', filter: ['in', ['get', 'k'], ['literal', ['lake', 'sea']]],
    paint: { 'fill-color': '#3b9bff', 'fill-opacity': 0.5, 'fill-outline-color': '#9fd0ff' } })
  map.addLayer({ id: 'uz-rivers', type: 'line', source: 'uz-nature', filter: ['==', ['get', 'k'], 'river'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#5cc0ff', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1, 8, 2, 12, 3.5], 'line-opacity': 0.95 } })

  map.addLayer({ id: 'uz-district-line', type: 'line', source: 'uz-districts', minzoom: 6.5,
    paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 10, 1.1], 'line-opacity': 0.55, 'line-dasharray': [2, 2] } })
  map.addLayer({ id: 'uz-region-line', type: 'line', source: 'uz-regions',
    paint: { 'line-color': '#ffd166', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.2, 9, 2.4], 'line-opacity': 0.95 } })
  // Invisible, so a tap anywhere inside a region or district hits something.
  map.addLayer({ id: 'uz-district-fill', type: 'fill', source: 'uz-districts', minzoom: 6.5, paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.001 } })
  map.addLayer({ id: 'uz-region-fill', type: 'fill', source: 'uz-regions', paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.001 } })

  const icon = (id: string, key: string, kind: string, size: number, minzoom: number) =>
    map.addLayer({ id, type: 'symbol', source: 'uz-nature', minzoom, filter: ['==', ['get', 'k'], kind],
      layout: { 'icon-image': `i-${key}`, 'icon-size': size, 'icon-padding': 4, 'icon-allow-overlap': false, 'symbol-sort-key': ['*', -1, ['coalesce', ['get', 'ele'], 0]] } })
  icon('uz-peaks', 'mountain', 'peak', 0.4, 6)
  icon('uz-hills', 'hill', 'hill', 0.34, 9)
  icon('uz-falls', 'falls', 'falls', 0.4, 7)
  map.addLayer({ id: 'uz-ranges', type: 'symbol', source: 'uz-nature', minzoom: 6, filter: ['==', ['get', 'k'], 'range'],
    layout: { 'icon-image': 'i-mountain', 'icon-size': 0.3, 'icon-allow-overlap': false, 'icon-padding': 12 } })

  const nat = (e: MapLayerMouseEvent) => {
    const f = e.features?.[0]; if (!f) return
    const p = f.properties as { n: string; k: string; ele?: number }
    const geom = f.geometry as GeoJSON.Geometry
    const at: LngLatLike = geom.type === 'Point' ? (geom.coordinates as [number, number]) : e.lngLat
    ctx.popup(at, { title: p.n, sub: [ctx.t(`ouz.kind.${p.k}`), ...(p.ele ? [ctx.t('ouz.ele', { m: fmt(p.ele) })] : [])] })
  }
  for (const id of ['uz-peaks', 'uz-hills', 'uz-falls', 'uz-ranges', 'uz-rivers', 'uz-lakes']) {
    map.on('click', id, nat)
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer' })
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = '' })
  }

  const admin = (e: MapMouseEvent) => {
    // Nature is on top; only answer when nothing more specific was hit.
    if (map.queryRenderedFeatures(e.point, { layers: ['uz-peaks', 'uz-hills', 'uz-falls', 'uz-ranges', 'uz-rivers', 'uz-lakes'].filter((l) => map.getLayer(l)) }).length) return
    const d = map.queryRenderedFeatures(e.point, { layers: ['uz-district-fill'] })[0]
    const r = map.queryRenderedFeatures(e.point, { layers: ['uz-region-fill'] })[0]
    const rp = r?.properties as { n?: string; a?: number; p?: number; py?: number; alt?: string; nd?: number } | undefined
    const dp = d?.properties as { n?: string; r?: string; a?: number; p?: number; py?: number } | undefined
    if (!rp && !dp) return
    const sub: string[] = []
    if (dp?.n) {
      sub.push(rp?.n ?? '')
      if (dp.a) sub.push(ctx.t('ouz.area', { n: fmt(dp.a) }))
      if (dp.p && dp.py) sub.push(ctx.t('ouz.pop', { n: fmt(dp.p), year: dp.py }))
    } else if (rp) {
      if (rp.nd) sub.push(ctx.t('ouz.districts', { n: rp.nd }))
      if (rp.a) sub.push(ctx.t('ouz.area', { n: fmt(rp.a) }))
      if (rp.p && rp.py) sub.push(ctx.t('ouz.pop', { n: fmt(rp.p), year: rp.py }))
      if (rp.alt) sub.push(ctx.t('ouz.altname', { name: rp.alt }))
    }
    ctx.popup(e.lngLat, { title: dp?.n ?? rp?.n ?? '', sub: sub.filter(Boolean) })
  }
  map.on('click', admin)
}
