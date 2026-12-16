<script setup lang="ts">
/**
 * `/xarita` — a shared location, or a place to find one.
 *
 *   /xarita?ll=41.3111,69.2797&z=16&n=Chorsu%20bozori
 *
 * The link is the whole message: coordinates (and an optional name) in the
 * address, so opening it needs no account and no server lookup. The box
 * accepts what people actually paste — coordinates, or a link from Google,
 * Yandex, OpenStreetMap, 2GIS — and the map can be tapped to mark a spot,
 * which is then ready to send.
 */
import { parseLocation, type Point } from '../../lib/geoshare'
import { cityOfPoint } from '../composables/useTransit'

definePageMeta({ wide: true })
useHead({ link: [{ rel: 'preconnect', href: 'https://server.arcgisonline.com', crossorigin: 'anonymous' }] })
const { t, ensureExtras } = useI18n()
await ensureExtras()
const route = useRoute()
const router = useRouter()
const { data } = await useFetch('/api/facets', { key: 'facets-xarita' })
const cities = computed(() => data.value?.cities ?? [])

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined
const fromQuery = (): { point: Point | null; label: string; zoom?: number } => {
  const ll = first(route.query.ll)
  if (!ll) return { point: null, label: '' }
  const r = parseLocation(ll)
  if (!r.ok) return { point: null, label: '' }
  const z = Number(first(route.query.z))
  return { point: r.point, label: first(route.query.n) ?? '', zoom: Number.isFinite(z) && z > 0 ? z : undefined }
}
const start = fromQuery()
const point = ref<Point | null>(start.point)
const label = ref(start.label)
const text = ref('')
const error = ref('')

const mapRef = ref<{ focus: (p: Point, z?: number) => void } | null>(null)
/** The city's map when the spot is in Tashkent or Khorezm, the country's when it is anywhere else. */
const inCity = computed(() => {
  const p = point.value
  if (!p) return true
  const c = cities.value.find((x) => x.slug === cityOfPoint(p))
  return Boolean(c && p.lat >= c.bbox.latMin && p.lat <= c.bbox.latMax && p.lng >= c.bbox.lngMin && p.lng <= c.bbox.lngMax)
})
const view = computed(() => {
  if (!inCity.value) return { mode: 'country' as const, slug: 'toshkent', bbox: [55.9, 37.1, 73.2, 45.6] as [number, number, number, number], center: [64.5, 41.4] as [number, number], zoom: 5.2 }
  const slug = point.value ? cityOfPoint(point.value) : 'toshkent'
  const c = cities.value.find((x) => x.slug === slug) ?? cities.value[0]
  return {
    mode: 'city' as const, slug,
    bbox: c ? [c.bbox.lngMin, c.bbox.latMin, c.bbox.lngMax, c.bbox.latMax] as [number, number, number, number] : [69.1, 41.15, 69.55, 41.45] as [number, number, number, number],
    center: c ? [c.center.lng, c.center.lat] as [number, number] : [69.28, 41.31] as [number, number],
    zoom: slug === 'toshkent' ? 11.1 : 9.3,
  }
})

const busy = ref(false)
async function submit() {
  const r = parseLocation(text.value)
  if (r.ok) {
    error.value = ''
    set(r.point, '')
    nextTick(() => mapRef.value?.focus(r.point, r.zoom ?? 15))
    return
  }
  if (r.reason === 'short-link') {
    // A short link holds no coordinates: our server follows it (to map hosts only, see api/resolve-link) and reads where it ends up.
    const url = /https?:\/\/\S+/.exec(text.value)?.[0] ?? text.value.trim()
    busy.value = true
    try {
      const res = await $fetch<{ ok: boolean; coords?: { lat: number; lng: number }; name?: string }>('/api/resolve-link', { method: 'POST', body: { url } })
      if (res.ok && res.coords) {
        error.value = ''
        set(res.coords, res.name ?? '')
        nextTick(() => mapRef.value?.focus(res.coords!, 15))
        return
      }
    } catch { /* fall through to the explanation */ } finally { busy.value = false }
    error.value = t('loc.errShort')
    return
  }
  error.value = r.reason === 'out-of-range' ? t('loc.errRange') : t('loc.errNone')
}
function set(p: Point, name: string) {
  point.value = p; label.value = name
  // Keep the address equal to what is on screen, so copying it shares this spot.
  router.replace({ query: { ll: `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`, ...(name ? { n: name } : {}) } })
}
const onPick = (p: Point) => set(p, '')

useHead({ title: () => `${t('loc.title')} | yalp.uz`, meta: [{ name: 'description', content: () => t('loc.intro') }] })
</script>

<template>
  <div class="xarita-page relative">
    <ClientOnly>
      <LazyAppMap
        ref="mapRef"
        :key="view.mode + view.slug"
        :city="view.slug"
        :mode="view.mode"
        :bbox="view.bbox"
        :center="point ? [point.lng, point.lat] : view.center"
        :zoom="point ? (view.mode === 'city' ? 15 : 12) : view.zoom"
        :pin="point"
        @pick="onPick"
      />
      <template #fallback><div class="absolute inset-0 bg-raised" /></template>
    </ClientOnly>

    <div class="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center gap-2 p-2">
      <h1 class="sr-only">{{ t('loc.title') }}</h1>
      <form class="pointer-events-auto flex w-full max-w-xl gap-2 rounded-pill bg-canvas/95 p-1.5 shadow-lg backdrop-blur" @submit.prevent="submit">
        <label class="sr-only" for="loc-q">{{ t('loc.title') }}</label>
        <input id="loc-q" v-model="text" type="search" inputmode="text" autocomplete="off" :placeholder="t('loc.placeholder')" class="min-w-0 flex-1 rounded-pill bg-transparent px-4 py-2 outline-none">
        <button type="submit" class="shrink-0 rounded-pill bg-accent px-4 py-2 font-semibold text-accent-ink">{{ t('loc.find') }}</button>
      </form>
      <p v-if="error" class="pointer-events-auto max-w-xl rounded-soft bg-canvas/95 px-3 py-2 text-sm shadow-lg">{{ error }}</p>
      <p v-else-if="!point" class="pointer-events-auto max-w-xl rounded-soft bg-canvas/90 px-3 py-2 text-center text-sm text-muted shadow">{{ t('loc.intro') }}</p>
    </div>

    <div v-if="point" class="absolute inset-x-2 bottom-2 z-20 mx-auto max-w-xl">
      <LazyShareLocation :point="point" :label="label || undefined" />
    </div>
  </div>
</template>

<style>
.xarita-page { height: calc(100dvh - 3.5rem - 4.25rem); }
@media (min-width: 1024px) { .xarita-page { height: 100dvh; } }
</style>
