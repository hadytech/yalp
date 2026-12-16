<script setup lang="ts">
/**
 * The city map: satellite by default, with a button for each layer.
 *
 * MapLibre draws everything — the basemap (lib/mapstyle.ts), the places as
 * one symbol layer with 3D icons, the metro and bus stops, and a round
 * badge in place of the icon for every place that has a logo. Symbols
 * declutter themselves, so a dense street shows the most useful pins
 * (logos first) and more of them as you zoom in.
 *
 * Nothing here is rendered on the server: MapLibre is fetched when the page
 * reaches the browser, and the page around it (tabs, links) is already there.
 */
import { GROUPS, type GroupKey, type PlacePoint } from '../../lib/mapgroups'
import { baseStyle, setBasemap, badgeImage, type Basemap } from '../../lib/mapstyle'

const props = defineProps<{ city: string; bbox: [number, number, number, number]; center: [number, number]; zoom?: number }>()
const { t, name, ensureExtras } = useI18n()
const asset = useAssetUrl()
const router = useRouter()

const el = ref<HTMLElement | null>(null)
const state = ref<'loading' | 'ready' | 'failed'>('loading')
const basemap = ref<Basemap>('satellite')
const on = reactive<Record<string, boolean>>(Object.fromEntries(GROUPS.map((g) => [g.key, g.on])))

let map: import('maplibre-gl').Map | undefined
let points: PlacePoint[] = []
const badges = new Set<string>()

const enabled = () => GROUPS.filter((g) => on[g.key]).map((g) => g.key)

function applyFilter() {
  if (!map?.getLayer('places')) return
  map.setFilter('places', ['in', ['get', 'g'], ['literal', enabled()]])
  const vis = on.transport ? 'visible' : 'none'
  for (const id of ['metro-lines', 'metro-stations', 'bus-stops', 'terminals']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis)
}

function toggle(key: GroupKey) { on[key] = !on[key]; applyFilter() }
function setBase(b: Basemap) { basemap.value = b; if (map) setBasemap(map, b) }

const feature = (p: PlacePoint) => ({
  type: 'Feature' as const,
  geometry: { type: 'Point' as const, coordinates: [p.lo, p.la] },
  properties: { s: p.s, n: p.n, g: p.g, c: p.c, ...(badges.has(p.s) ? { img: `logo-${p.s}` } : {}) },
})

function refreshPlaces() {
  const src = map?.getSource('places') as import('maplibre-gl').GeoJSONSource | undefined
  src?.setData({ type: 'FeatureCollection', features: points.map(feature) })
}

/** Logos are drawn as round badges, fetched a few at a time once the map is up. */
async function loadBadges() {
  const queue = points.filter((p) => p.l)
  let done = 0
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const data = await badgeImage(asset(`logos/${p.l}`))
      if (data && map) { map.addImage(`logo-${p.s}`, data, { pixelRatio: 2 }); badges.add(p.s) }
      if (++done % 25 === 0) refreshPlaces()
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  refreshPlaces()
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

async function start() {
  try {
    const [{ default: maplibregl }] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')])
    if (!el.value) return
    map = new maplibregl.Map({
      container: el.value, style: baseStyle('satellite'), center: props.center, zoom: props.zoom ?? 10, maxZoom: 19,
      maxBounds: [[props.bbox[0] - 0.6, props.bbox[1] - 0.5], [props.bbox[2] + 0.6, props.bbox[3] + 0.5]], attributionControl: false, pitchWithRotate: false, dragRotate: false,
    })
    map.touchZoomRotate.disableRotation()
    if (import.meta.dev) (window as unknown as { __map: unknown }).__map = map
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left')

    const [pts, metro, transit, terminals] = await Promise.all([
      $fetch<PlacePoint[]>(asset(`geo/places-${props.city}.json`)).catch(() => []),
      props.city === 'toshkent' ? $fetch<{ lines: { colour: string; stations: { lat: number; lng: number; name: string; slug: string }[] }[] }>(asset('geo/metro.json')).catch(() => null) : null,
      props.city === 'toshkent' ? $fetch<{ stops: [number, number, string][] }>(asset('geo/transit.json')).catch(() => null) : null,
      $fetch<{ stops: { lat: number; lng: number; name: string; ref: string }[] }>(asset(`geo/terminals-${props.city}.json`)).catch(() => null),
    ])
    points = pts

    await new Promise<void>((ok) => (map!.loaded() ? ok() : map!.once('load', () => ok())))

    // 3D icons: one image per layer, plus the metro and bus markers.
    const want = [...GROUPS.map((g) => g.icon), 'subway', 'bus', 'minibus', 'pin']
    await Promise.all([...new Set(want)].map(async (k) => {
      const img = await map!.loadImage(asset(`icons3d/${k}.webp`))
      map!.addImage(`i-${k}`, img.data, { pixelRatio: 2 })
    }))
    const iconOf = ['match', ['get', 'g'], ...GROUPS.flatMap((g) => [g.key, `i-${g.icon}`]), 'i-pin']

    if (metro) {
      map.addSource('metro', { type: 'geojson', data: {
        type: 'FeatureCollection',
        features: metro.lines.map((l) => ({ type: 'Feature' as const, properties: { colour: l.colour },
          geometry: { type: 'LineString' as const, coordinates: l.stations.map((s) => [s.lng, s.lat]) } })),
      } })
      map.addLayer({ id: 'metro-lines', type: 'line', source: 'metro',
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'colour'], 'line-width': 4, 'line-opacity': 0.9 } })
      map.addSource('stations', { type: 'geojson', data: {
        type: 'FeatureCollection',
        features: metro.lines.flatMap((l) => l.stations.map((s) => ({ type: 'Feature' as const,
          properties: { n: s.name, s: s.slug }, geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] } }))),
      } })
      map.addLayer({ id: 'metro-stations', type: 'symbol', source: 'stations', minzoom: 11.5,
        layout: { 'icon-image': 'i-subway', 'icon-size': 0.42, 'icon-padding': 3 } })
    }
    if (transit) {
      map.addSource('bus', { type: 'geojson', data: {
        type: 'FeatureCollection',
        features: transit.stops.map(([la, lo, n]) => ({ type: 'Feature' as const, properties: { n }, geometry: { type: 'Point' as const, coordinates: [lo, la] } })),
      } })
      map.addLayer({ id: 'bus-stops', type: 'symbol', source: 'bus', minzoom: 14,
        layout: { 'icon-image': 'i-bus', 'icon-size': 0.34, 'icon-padding': 4 } })
    }
    if (terminals) {
      map.addSource('terminals', { type: 'geojson', data: {
        type: 'FeatureCollection',
        features: terminals.stops.map((s) => ({ type: 'Feature' as const, properties: { n: s.name, r: s.ref }, geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] } })),
      } })
      map.addLayer({ id: 'terminals', type: 'symbol', source: 'terminals', minzoom: 10,
        layout: { 'icon-image': 'i-minibus', 'icon-size': 0.4, 'icon-padding': 3 } })
    }

    map.addSource('places', { type: 'geojson', data: { type: 'FeatureCollection', features: points.map(feature) } })
    map.addLayer({
      id: 'places', type: 'symbol', source: 'places',
      layout: {
        'icon-image': ['coalesce', ['get', 'img'], iconOf] as never,
        'icon-size': 0.42, 'icon-padding': 2, 'icon-allow-overlap': false,
        'symbol-sort-key': ['case', ['has', 'img'], 0, 1] as never,
      },
    })
    applyFilter()

    const open = (e: import('maplibre-gl').MapLayerMouseEvent) => {
      const f = e.features?.[0]; if (!f) return
      const p = f.properties as { s?: string; n: string; c?: string }
      const href = p.s ? asset(`b/${p.s}`) : ''
      const cat = p.c ? name('cat', p.c, '') : ''
      const html = `<div class="mp"><strong>${esc(p.n)}</strong>${cat ? `<span>${esc(cat)}</span>` : ''}`
        + (href ? `<a href="${href}">${esc(t('map.open'))} ›</a>` : '') + '</div>'
      const popup = new maplibregl.Popup({ offset: 18, closeButton: false, maxWidth: '260px' }).setLngLat((f.geometry as { coordinates: [number, number] }).coordinates).setHTML(html).addTo(map!)
      popup.getElement().querySelector('a')?.addEventListener('click', (ev) => { ev.preventDefault(); router.push(`/b/${p.s}`) })
    }
    for (const id of ['places', 'metro-stations', 'bus-stops', 'terminals']) {
      if (!map.getLayer(id)) continue
      map.on('click', id, open)
      map.on('mouseenter', id, () => { map!.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', id, () => { map!.getCanvas().style.cursor = '' })
    }
    // Metro stations open the station's own page.
    map.on('click', 'metro-stations', (e) => { const s = e.features?.[0]?.properties?.s; if (s) router.push(`/b/${s}`) })

    state.value = 'ready'
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback
    ;(idle ?? ((cb: () => void) => setTimeout(cb, 300)))(() => { void loadBadges() })
  } catch {
    state.value = 'failed'
  }
}

function locate() {
  if (!navigator.geolocation || !map) return
  navigator.geolocation.getCurrentPosition((p) => map!.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 15 }), () => {}, { timeout: 8000 })
}

onMounted(() => {
  // The map's Uzbek text is the lazy part of the dictionary (not in every page's JavaScript).
  void ensureExtras().then(start)
  // The page can resize (rotating a phone, the address bar): keep the canvas the same size as its box.
  if (el.value && 'ResizeObserver' in window) { new ResizeObserver(() => map?.resize()).observe(el.value) }
})
onBeforeUnmount(() => map?.remove())
</script>

<template>
  <div class="absolute inset-0 overflow-hidden bg-raised">
    <div ref="el" style="position:absolute;inset:0" />

    <!-- Satellite / street switch. -->
    <div class="absolute start-3 top-3 z-10 mt-[92px] flex overflow-hidden rounded-pill border border-white/30 bg-black/55 text-xs font-semibold text-white shadow-lg backdrop-blur">
      <button type="button" class="px-3 py-1.5" :class="basemap === 'satellite' ? 'bg-white text-black' : ''" :aria-pressed="basemap === 'satellite'" @click="setBase('satellite')">{{ t('map.satellite') }}</button>
      <button type="button" class="px-3 py-1.5" :class="basemap === 'street' ? 'bg-white text-black' : ''" :aria-pressed="basemap === 'street'" @click="setBase('street')">{{ t('map.street') }}</button>
    </div>

    <button type="button" class="absolute start-3 bottom-12 z-10 grid size-10 place-items-center rounded-full border border-white/30 bg-black/55 text-white shadow-lg backdrop-blur" :aria-label="t('map.locate')" :title="t('map.locate')" @click="locate">
      <img :src="asset('icons3d/pin.webp')" alt="" class="size-6">
    </button>

    <!-- The layer buttons: 3D icons down the right-hand side. -->
    <ul class="absolute end-2 top-3 z-10 flex max-h-[calc(100%-1.5rem)] flex-col gap-1.5 overflow-y-auto rounded-2xl bg-black/45 p-1.5 shadow-lg backdrop-blur" :aria-label="t('map.layers')">
      <li v-for="g in GROUPS" :key="g.key" class="group relative">
        <button
          type="button"
          class="grid size-11 place-items-center rounded-xl transition"
          :class="on[g.key] ? 'bg-white shadow-md ring-2 ring-accent' : 'bg-white/20 opacity-70 hover:opacity-100'"
          :aria-pressed="on[g.key]"
          :aria-label="t(g.label)"
          :title="t(g.label)"
          @click="toggle(g.key)"
        >
          <img :src="asset(`icons3d/${g.icon}.webp`)" alt="" class="size-8" width="32" height="32">
        </button>
        <span class="pointer-events-none absolute end-full top-1/2 me-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-black/80 px-2 py-1 text-xs text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">{{ t(g.label) }}</span>
      </li>
    </ul>

    <p v-if="state === 'loading'" class="absolute inset-x-0 top-1/2 z-10 text-center text-sm text-white drop-shadow">{{ t('map.loading') }}</p>
    <p v-if="state === 'failed'" class="absolute inset-0 z-10 grid place-items-center bg-canvas/80 p-6 text-center text-sm">{{ t('map.failed') }}</p>
  </div>
</template>

<style>
.maplibregl-popup-content { border-radius: 14px; padding: 10px 12px; box-shadow: 0 8px 24px rgba(0,0,0,.35); }
.mp { display: flex; flex-direction: column; gap: 2px; font-family: inherit; color: #14202b; }
.mp strong { font-size: 14px; }
.mp span { font-size: 12px; color: #52606d; }
.mp a { margin-top: 4px; font-size: 13px; font-weight: 600; color: #0f766e; text-decoration: none; }
</style>
