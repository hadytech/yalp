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
import { addCountry, setCountryLayer, type CountryLayer } from '../../lib/mapcountry'

const props = defineProps<{
  city: string
  bbox: [number, number, number, number]
  center: [number, number]
  zoom?: number
  /** 'country': the whole of Uzbekistan — borders, water, mountains — instead of one city's places. */
  mode?: 'city' | 'country'
  /** A point to mark (a shared location, a search result). */
  pin?: { lat: number; lng: number } | null
  /** A small embedded map: no layers, no city data — just the basemap, the pin and these markers. */
  plain?: boolean
  markers?: { lat: number; lng: number; name: string; slug?: string }[]
}>()
const emit = defineEmits<{ pick: [{ lat: number; lng: number }] }>()
const country = computed(() => props.mode === 'country')
const cl = reactive<Record<CountryLayer, boolean>>({ borders: true, water: true, mountains: true })
const COUNTRY_BUTTONS: { key: CountryLayer; icon: string; label: string }[] = [
  { key: 'borders', icon: 'border', label: 'ouz.borders' },
  { key: 'water', icon: 'water', label: 'ouz.water' },
  { key: 'mountains', icon: 'mountain', label: 'ouz.mountains' },
]
function toggleCountry(k: CountryLayer) { cl[k] = !cl[k]; if (map) setCountryLayer(map, k, cl[k]) }
let mapgl: typeof import('maplibre-gl').default | undefined
let marker: import('maplibre-gl').Marker | undefined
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

/**
 * Logos are drawn as round badges — but only the ones in view, and only once
 * the map is zoomed in far enough for a logo to be readable. At city scale a
 * badge is a few pixels and the 3D icon says what the place is; fetching and
 * drawing every logo of a region up front is most of the work of a slow start.
 */
const BADGE_ZOOM = 12.5
const MAX_BADGES_PER_PASS = 60
const tried = new Set<string>()
let badgeBusy = false
async function loadBadges() {
  if (!map || badgeBusy || map.getZoom() < BADGE_ZOOM) return
  badgeBusy = true
  try {
    const b = map.getBounds()
    const queue = points
      .filter((p) => p.l && !tried.has(p.s) && on[groupKeyOf(p)] !== false && b.contains([p.lo, p.la]))
      .slice(0, MAX_BADGES_PER_PASS)
    for (const p of queue) tried.add(p.s)
    const worker = async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const data = await badgeImage(asset(`logos/${p.l}`))
        if (data && map) { map.addImage(`logo-${p.s}`, data, { pixelRatio: 2 }); badges.add(p.s) }
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
    refreshPlaces()
  } finally { badgeBusy = false }
}
const groupKeyOf = (p: PlacePoint) => p.g

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

/** Fetched while the map library is still downloading, not after it. */
function fetchData() {
  if (country.value || props.plain) return Promise.resolve([[] as PlacePoint[], null, null, null] as const)
  return Promise.all([
    $fetch<PlacePoint[]>(asset(`geo/places-${props.city}.json`)).catch(() => [] as PlacePoint[]),
    props.city === 'toshkent' ? $fetch<{ lines: { colour: string; stations: { lat: number; lng: number; name: string; slug: string }[] }[] }>(asset('geo/metro.json')).catch(() => null) : null,
    props.city === 'toshkent' ? $fetch<{ stops: [number, number, string][] }>(asset('geo/transit.json')).catch(() => null) : null,
    $fetch<{ stops: { lat: number; lng: number; name: string; ref: string }[] }>(asset(`geo/terminals-${props.city}.json`)).catch(() => null),
  ] as const)
}

async function start() {
  try {
    const data = fetchData()
    const [{ default: maplibregl }] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')])
    if (!el.value) return
    mapgl = maplibregl
    const pad = country.value ? 1.5 : 0.6
    map = new maplibregl.Map({
      container: el.value, style: baseStyle('satellite'), center: props.center, zoom: props.zoom ?? 10, maxZoom: 19,
      // A city map is kept near its city. The country map is free: a fixed box smaller than a tall phone screen draws nothing.
      ...(country.value ? { minZoom: 4 } : { maxBounds: [[props.bbox[0] - pad, props.bbox[1] - pad], [props.bbox[2] + pad, props.bbox[3] + pad]] as [[number, number], [number, number]] }),
      attributionControl: false, pitchWithRotate: false, dragRotate: false,
    })
    map.touchZoomRotate.disableRotation()
    if (import.meta.dev) (window as unknown as { __map: unknown }).__map = map
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left')

    const [pts, metro, transit, terminals] = await data
    points = pts

    await new Promise<void>((ok) => (map!.loaded() ? ok() : map!.once('load', () => ok())))

    // 3D icons load when a layer first asks for one, so the map is not held
    // up by seventeen small image requests it does not need yet.
    const loadingIcon = new Set<string>()
    map.on('styleimagemissing', async (e) => {
      const id = e.id
      if (!id.startsWith('i-') || loadingIcon.has(id)) return
      loadingIcon.add(id)
      try {
        const img = await map!.loadImage(asset(`icons3d/${id.slice(2)}.webp`))
        if (!map!.hasImage(id)) map!.addImage(id, img.data, { pixelRatio: 2 })
      } catch { /* the layer simply shows no icon */ }
    })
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

    if (country.value) {
      await addCountry(map, {
        asset, t, fetchJson: <T>(u: string) => $fetch<T>(u),
        popup: (at, lines) => showPopup(at, lines),
      })
    }

    // A tap on empty ground marks that spot: the page decides what to do with it.
    map.on('click', (e) => {
      const hit = ['places', 'metro-stations', 'bus-stops', 'terminals'].filter((l) => map!.getLayer(l))
      if (hit.length && map!.queryRenderedFeatures(e.point, { layers: hit }).length) return
      emit('pick', { lat: e.lngLat.lat, lng: e.lngLat.lng })
    })
    setPin(props.pin)

    if (props.plain && props.markers?.length) addMarkers()

    state.value = 'ready'
    // Logos for what is in view, now and each time the view settles.
    map.on('moveend', () => { void loadBadges() })
    void loadBadges()

    // Satellite labels are decoration: they follow the picture, not delay it.
    map.once('idle', () => { if (basemap.value === 'satellite') setTimeout(() => map?.getLayer('names') && map.setLayoutProperty('names', 'visibility', 'visible'), 400) })

    // If the satellite server is slow or unreachable (it is far, and some networks block it),
    // the street map is better than an empty grey box.
    let satErrors = 0
    map.on('error', (ev: { sourceId?: string }) => {
      if (ev.sourceId !== 'sat' || basemap.value !== 'satellite') return
      if (++satErrors === 6) setBase('street')
    })
  } catch {
    state.value = 'failed'
  }
}

/** A popup built from text nodes, so a feature's name can never be read as HTML. */
function showPopup(at: import('maplibre-gl').LngLatLike, lines: { title: string; sub?: string[]; href?: string }) {
  if (!map || !mapgl) return
  const box = document.createElement('div')
  box.className = 'mp'
  const h = document.createElement('strong'); h.textContent = lines.title; box.append(h)
  for (const s of lines.sub ?? []) { const p = document.createElement('span'); p.textContent = s; box.append(p) }
  if (lines.href) { const a = document.createElement('a'); a.href = lines.href; a.textContent = t('map.open') + ' ›'; box.append(a) }
  new mapgl.Popup({ offset: 16, closeButton: false, maxWidth: '260px' }).setLngLat(at).setDOMContent(box).addTo(map)
}

/** Pins for a list of results: each opens a small card linking to the place. */
let extra: import('maplibre-gl').Marker[] = []
function addMarkers() {
  if (!map || !mapgl || !props.markers) return
  for (const m of extra) m.remove()
  extra = props.markers.map((p) => {
    const img = document.createElement('img')
    img.src = asset('icons3d/pin.webp'); img.alt = p.name; img.width = 32; img.height = 32; img.style.cursor = 'pointer'
    img.addEventListener('click', (ev) => { ev.stopPropagation(); showPopup([p.lng, p.lat], { title: p.name, href: p.slug ? asset(`b/${p.slug}`) : undefined }) })
    return new mapgl!.Marker({ element: img, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(map!)
  })
  if (props.markers.length > 1) {
    const b = new mapgl.LngLatBounds()
    for (const p of props.markers) b.extend([p.lng, p.lat])
    map.fitBounds(b, { padding: 48, maxZoom: 16, duration: 0 })
  }
}
watch(() => props.markers, () => addMarkers())

/** The marker for a shared or searched location. */
function setPin(p?: { lat: number; lng: number } | null) {
  marker?.remove()
  marker = undefined
  if (!p || !map || !mapgl) return
  const img = document.createElement('img')
  img.src = asset('icons3d/pin.webp'); img.alt = ''; img.width = 44; img.height = 44
  img.style.filter = 'drop-shadow(0 4px 6px rgba(0,0,0,.5))'
  marker = new mapgl.Marker({ element: img, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(map)
}
watch(() => props.pin, (p) => setPin(p))

/** Fly to a point — for the page, when it has just parsed a location. */
function focus(p: { lat: number; lng: number }, zoom = 15) { map?.flyTo({ center: [p.lng, p.lat], zoom, essential: true }) }
defineExpose({ focus })

function locate() {
  if (!navigator.geolocation || !map) return
  navigator.geolocation.getCurrentPosition((p) => map!.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 15 }), () => {}, { timeout: 8000 })
}

onMounted(() => {
  // The map's Uzbek text is the lazy part of the dictionary (not in every page's JavaScript).
  void ensureExtras()
  void start()
  // The page can resize (rotating a phone, the address bar): keep the canvas the same size as its box.
  if (el.value && 'ResizeObserver' in window) { new ResizeObserver(() => map?.resize()).observe(el.value) }
})
onBeforeUnmount(() => { map?.remove(); map = undefined; marker = undefined })
</script>

<template>
  <div class="absolute inset-0 overflow-hidden bg-raised">
    <div ref="el" style="position:absolute;inset:0" />

    <!-- Satellite / street switch. -->
    <div :class="plain ? 'mt-12' : 'mt-[92px]'" class="absolute start-3 top-3 z-10 flex overflow-hidden rounded-pill border border-white/30 bg-black/55 text-xs font-semibold text-white shadow-lg backdrop-blur">
      <button type="button" class="px-3 py-1.5" :class="basemap === 'satellite' ? 'bg-white text-black' : ''" :aria-pressed="basemap === 'satellite'" @click="setBase('satellite')">{{ t('map.satellite') }}</button>
      <button type="button" class="px-3 py-1.5" :class="basemap === 'street' ? 'bg-white text-black' : ''" :aria-pressed="basemap === 'street'" @click="setBase('street')">{{ t('map.street') }}</button>
    </div>

    <button type="button" class="absolute start-3 bottom-12 z-10 grid size-10 place-items-center rounded-full border border-white/30 bg-black/55 text-white shadow-lg backdrop-blur" :aria-label="t('map.locate')" :title="t('map.locate')" @click="locate">
      <img :src="asset('icons3d/pin.webp')" alt="" class="size-6">
    </button>

    <!-- The layer buttons: 3D icons down the right-hand side. -->
    <ul v-if="country" class="absolute end-2 top-3 z-10 flex flex-col gap-1.5 rounded-2xl bg-black/45 p-1.5 shadow-lg backdrop-blur" :aria-label="t('map.layers')">
      <li v-for="g in COUNTRY_BUTTONS" :key="g.key" class="group relative">
        <button
          type="button"
          class="grid size-11 place-items-center rounded-xl transition"
          :class="cl[g.key] ? 'bg-white shadow-md ring-2 ring-accent' : 'bg-white/20 opacity-70 hover:opacity-100'"
          :aria-pressed="cl[g.key]"
          :aria-label="t(g.label)"
          :title="t(g.label)"
          @click="toggleCountry(g.key)"
        >
          <img :src="asset(`icons3d/${g.icon}.webp`)" alt="" class="size-8" width="32" height="32">
        </button>
        <span class="pointer-events-none absolute end-full top-1/2 me-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-black/80 px-2 py-1 text-xs text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">{{ t(g.label) }}</span>
      </li>
    </ul>
    <ul v-else-if="!plain" class="absolute end-2 top-3 z-10 flex max-h-[calc(100%-1.5rem)] flex-col gap-1.5 overflow-y-auto rounded-2xl bg-black/45 p-1.5 shadow-lg backdrop-blur" :aria-label="t('map.layers')">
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
