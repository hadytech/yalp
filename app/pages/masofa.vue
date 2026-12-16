<script setup lang="ts">
/**
 * `/masofa` — how far, and how long, from anywhere in Uzbekistan to anywhere
 * else: on foot, by bike, car, bus, train and plane.
 *
 * Both ends can be a listed place, a region or district, a pasted
 * coordinate or map link, or "my location". The numbers come from
 * lib/eta.ts and are estimates: the page says so beside the table.
 */
import { estimate, hm, type Mode, type Estimate } from '../../lib/eta'
import { parseLocation } from '../../lib/geoshare'
import type { Picked } from '../components/PlacePicker.vue'

const { t, ensureExtras } = useI18n()
await ensureExtras()
const route = useRoute()
const { load: loadIndex } = useSearchIndex()

const from = ref<Picked | null>(null)
const to = ref<Picked | null>(null)

/** `?from=` / `?to=` take a listing slug or a coordinate pair, so a link can open the page filled in. */
onMounted(async () => {
  for (const [key, target] of [['from', from], ['to', to]] as const) {
    const v = route.query[key]
    if (typeof v !== 'string') continue
    const loc = parseLocation(v)
    if (loc.ok) { target.value = { id: '', name: `${loc.point.lat.toFixed(4)}, ${loc.point.lng.toFixed(4)}`, lat: loc.point.lat, lng: loc.point.lng, city: '' }; continue }
    const idx = await loadIndex()
    const d = idx.getStoredFields(v) as { name?: string; lat?: number; lng?: number; city?: string } | undefined
    if (d?.name && d.lat !== undefined && d.lng !== undefined) target.value = { id: v, name: d.name, lat: d.lat, lng: d.lng, city: d.city ?? '' }
  }
})

const result = computed(() => (from.value && to.value ? estimate(from.value, to.value) : null))
const swap = () => { const f = from.value; from.value = to.value; to.value = f }

const ORDER: Mode[] = ['car', 'bus', 'train', 'plane', 'bike', 'walk']
const rows = computed(() => (result.value ? ORDER.map((m) => result.value!.estimates.find((e) => e.mode === m)!) : []))
const fastest = computed(() => {
  const ok = rows.value.filter((r) => r.available && r.mode !== 'walk' && r.mode !== 'bike')
  return ok.length ? ok.reduce((a, b) => (a.minutes <= b.minutes ? a : b)).mode : null
})

const nf = new Intl.NumberFormat('en')
const kmText = (r: Estimate) => t('eta.km', { n: nf.format(r.km >= 10 ? Math.round(r.km) : Math.round(r.km * 10) / 10).replace(/,/g, ' ') })
function when(min: number) {
  const x = hm(min)
  if (x.d) return t('eta.dhm', { d: x.d, h: x.h, m: x.m })
  if (x.h) return t('eta.hm', { h: x.h, m: x.m })
  return t('eta.m', { m: Math.max(1, x.m) })
}
const why = (r: Estimate) => t(r.reason === 'no-station' ? 'eta.noStation' : r.reason === 'no-airport' ? 'eta.noAirport' : r.reason === 'same-airport' ? 'eta.sameAirport' : 'eta.far')
const straight = computed(() => (result.value ? nf.format(Math.round(result.value.straight * 10) / 10).replace(/,/g, ' ') : ''))

const mapLink = computed(() => (to.value ? { path: '/xarita', query: { ll: `${to.value.lat.toFixed(5)},${to.value.lng.toFixed(5)}`, n: to.value.name } } : null))

useHead({ title: () => `${t('eta.title')} | yalp.uz`, meta: [{ name: 'description', content: () => t('eta.intro') }] })
</script>

<template>
  <div class="px-4 py-4">
    <nav class="mb-2 flex flex-wrap gap-x-1 text-sm text-muted">
      <NuxtLink to="/" class="hover:text-accent">{{ t('nav.home') }}</NuxtLink><span>›</span><span>{{ t('eta.title') }}</span>
    </nav>
    <h1 class="mb-1 text-xl font-bold">{{ t('eta.title') }}</h1>
    <p class="mb-4 text-sm text-muted">{{ t('eta.intro') }}</p>

    <div class="space-y-3">
      <PlacePicker v-model="from" :label="t('eta.from')" locate country />
      <div class="flex justify-center">
        <button type="button" class="rounded-pill border border-line px-3 py-1 text-sm text-muted hover:border-accent" :aria-label="t('eta.swap')" @click="swap">⇅</button>
      </div>
      <PlacePicker v-model="to" :label="t('eta.to')" country />
    </div>

    <template v-if="result">
      <p class="mt-5 text-sm text-muted tabular-nums">{{ t('eta.straight', { km: straight }) }}</p>
      <ul class="mt-2 divide-y divide-line rounded-soft border border-line bg-surface">
        <li v-for="r in rows" :key="r.mode" class="flex items-center gap-3 px-3 py-3" :class="r.available ? '' : 'opacity-55'">
          <Icon3d :name="r.mode" :size="34" />
          <div class="min-w-0 flex-1">
            <p class="flex items-center gap-2 font-medium">
              {{ t(`eta.${r.mode}`) }}
              <span v-if="fastest === r.mode" class="rounded-pill bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">⚡</span>
            </p>
            <p v-if="r.available && r.via.length" class="truncate text-xs text-muted">{{ t('eta.via', { path: r.via.join(' › ') }) }}</p>
            <p v-else-if="!r.available" class="text-xs text-muted">{{ why(r) }}</p>
          </div>
          <div v-if="r.available" class="shrink-0 text-end tabular-nums">
            <p class="font-semibold">{{ when(r.minutes) }}</p>
            <p class="text-xs text-muted">{{ kmText(r) }}</p>
          </div>
        </li>
      </ul>
      <p class="mt-3 text-xs leading-relaxed text-muted">{{ t('eta.note') }}</p>
      <p class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <NuxtLink v-if="mapLink" :to="mapLink" class="text-accent hover:underline">{{ t('loc.openMap') }} ›</NuxtLink>
        <NuxtLink to="/yol" class="text-accent hover:underline">{{ t('eta.route') }} ›</NuxtLink>
      </p>
    </template>
  </div>
</template>
