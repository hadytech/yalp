<script setup lang="ts">
/**
 * `/yol` — plan a trip by metro and bus.
 *
 * Pick a start and a destination (or use your location). The page asks the
 * route engine (lib/transit.ts) for direct routes first, then for routes
 * with one change, and draws the chosen one on a small map. Everything
 * runs in the browser against a route file loaded on demand; nothing about
 * where you are going is sent anywhere.
 */
import type { Option, Network } from '../../lib/transit'
import { bounds, fit, pathOf } from '../../lib/geomap'
import type { Picked } from '../components/PlacePicker.vue'

const { t, ensureExtras } = useI18n()
await ensureExtras()
const route = useRoute()
const { load } = useTransit()
const cityId = ref<'toshkent' | 'xorazm'>('toshkent')
const { load: loadIndex } = useSearchIndex()
const geo = useDistrictGeo()

const from = ref<Picked | null>(null)
const to = ref<Picked | null>(null)
const net = ref<Network | null>(null)
const busy = ref(false)
const state = ref<'idle' | 'ready' | 'nodata'>('idle')
const options = ref<Option[]>([])
const chosen = ref(0)

/** `?to=<slug>` and `?from=<slug>` open the planner already filled in. */
onMounted(async () => {
  for (const [key, target] of [['to', to], ['from', from]] as const) {
    const slug = route.query[key]
    if (typeof slug !== 'string') continue
    const index = await loadIndex()
    const d = index.getStoredFields(slug) as { name?: string; lat?: number; lng?: number; city?: string } | undefined
    if (d?.name && d.lat !== undefined && d.lng !== undefined) target.value = { id: slug, name: d.name, lat: d.lat, lng: d.lng, city: d.city ?? '' }
  }
})

watch([from, to], async () => {
  options.value = []
  chosen.value = 0
  if (!from.value || !to.value) { state.value = 'idle'; return }
  busy.value = true
  // The route engine is only needed once both ends are chosen.
  cityId.value = cityOfPoint(from.value)
  const crossing = cityOfPoint(from.value) !== cityOfPoint(to.value)
  const [loaded, { direct, withChange }] = await Promise.all([crossing ? Promise.resolve(null) : load(cityId.value), import('../../lib/transit')])
  busy.value = false
  if (!loaded) { state.value = 'nodata'; return }
  net.value = loaded.net
  const a = from.value, b = to.value
  let found = direct(loaded.net, a, b)
  if (!found.length) found = withChange(loaded.net, a, b)
  options.value = found
  state.value = 'ready'
})

const swap = () => { const f = from.value; from.value = to.value; to.value = f }
const m = (x: number) => Math.round(x / 10) * 10
const hop = (o: Option) => m(o.walkChange)

/** The selected option as a map: outline, the walk, and the ride. */
const map = computed(() => {
  const o = options.value[chosen.value]
  if (!o || !from.value || !to.value || !net.value) return null
  const ride = o.legs.flatMap((l) => l.route.stops.slice(l.from, l.to + 1).map((i) => net.value!.stops[i]!))
  const pts: [number, number][] = [[from.value.lng, from.value.lat], [to.value.lng, to.value.lat], ...ride.map((s) => [s.lng, s.lat] as [number, number])]
  const [a, b, c, d] = bounds(pts)
  const padX = Math.max((c - a) * 0.12, 0.004), padY = Math.max((d - b) * 0.12, 0.004)
  const proj = fit([a - padX, b - padY, c + padX, d + padY], 640, 12)
  const P = (p: { lat: number; lng: number }) => proj.xy(p.lng, p.lat).join(',')
  return {
    proj,
    outlines: geo.value.filter((f) => f.properties.city === cityId.value).map((f) => ({ slug: f.properties.slug, d: pathOf(f, proj) })),
    legs: o.legs.map((l) => ({
      colour: l.route.colour ?? (l.route.mode === 'subway' ? '#1F6FD0' : '#B45309'),
      points: l.route.stops.slice(l.from, l.to + 1).map((i) => P(net.value!.stops[i]!)).join(' '),
      board: proj.xy(l.board.lng, l.board.lat), alight: proj.xy(l.alight.lng, l.alight.lat),
    })),
    walkIn: `${P(from.value)} ${P(o.legs[0]!.board)}`,
    walkOut: `${P(o.legs[o.legs.length - 1]!.alight)} ${P(to.value)}`,
    start: proj.xy(from.value.lng, from.value.lat), end: proj.xy(to.value.lng, to.value.lat),
  }
})

/** The two ends are in different cities: no route connects them in the data. */
const outsideTashkent = computed(() => Boolean(from.value && to.value && cityOfPoint(from.value) !== cityOfPoint(to.value)))
const approx = computed(() => Boolean(net.value?.walk))

useHead({
  title: () => `${t('yol.title')} | yalp.uz`,
  meta: [{ name: 'description', content: () => t('yol.intro') }],
})
</script>

<template>
  <div class="px-4 py-4">
    <nav class="mb-2 flex flex-wrap gap-x-1 text-sm text-muted">
      <NuxtLink to="/" class="hover:text-accent">{{ t('nav.home') }}</NuxtLink>
      <span>›</span>
      <span>{{ t('yol.title') }}</span>
    </nav>
    <h1 class="mb-1 text-xl font-bold">{{ t('yol.title') }}</h1>
    <p class="mb-4 text-sm text-muted">{{ t('yol.intro') }}</p>

    <div class="space-y-3">
      <PlacePicker v-model="from" :label="t('yol.from')" locate />
      <div class="flex justify-center">
        <button type="button" class="rounded-pill border border-line px-3 py-1 text-sm text-muted hover:border-accent" :aria-label="t('yol.swap')" @click="swap">⇅</button>
      </div>
      <PlacePicker v-model="to" :label="t('yol.to')" />
    </div>

    <p v-if="busy" class="mt-5 text-sm text-muted">{{ t('yol.searching') }}</p>

    <template v-else-if="state === 'ready'">
      <p v-if="outsideTashkent" class="mt-5 rounded-soft border border-line p-3 text-sm text-muted">{{ t('yol.noData') }}</p>
      <p v-else-if="!options.length" class="mt-5 text-sm text-muted">{{ t('yol.noRoute') }}</p>

      <template v-else>
        <ol class="mt-5 space-y-3">
          <li v-for="(o, i) in options" :key="i">
            <button
              type="button"
              class="w-full rounded-soft border bg-surface p-3 text-start hover:border-accent"
              :class="i === chosen ? 'border-accent' : 'border-line'"
              :aria-pressed="i === chosen"
              @click="chosen = i"
            >
              <div class="flex flex-wrap items-center gap-2">
                <template v-for="(l, k) in o.legs" :key="k">
                  <span v-if="k" class="text-muted" aria-hidden="true">›</span>
                  <span class="inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-sm font-semibold text-white" :style="{ background: l.route.colour ?? (l.route.mode === 'subway' ? '#1F6FD0' : '#8A4A06') }">
                    <Icon3d :name="l.route.mode" :size="18" />{{ l.route.ref }}
                  </span>
                </template>
                <span class="ms-auto text-xs text-muted">{{ o.legs.length > 1 ? t('yol.transfer') : t('yol.direct') }}</span>
              </div>

              <ul v-if="i === chosen" class="mt-3 space-y-1.5 text-sm">
                <li><Icon3d name="walk" :size="18" /> {{ t('yol.walkIn', { m: m(o.walkIn), stop: o.legs[0]!.board.name }) }}</li>
                <template v-for="(l, k) in o.legs" :key="k">
                  <li><Icon3d :name="l.route.mode" :size="18" /> {{ t('yol.ride', { ref: l.route.ref, n: l.rides, stop: l.alight.name }) }}</li>
                  <li v-if="k < o.legs.length - 1" class="text-muted"><Icon3d name="swap" :size="18" /> {{ t('yol.transferWalk', { m: hop(o) }) }}</li>
                </template>
                <li><Icon3d name="walk" :size="18" /> {{ t('yol.walkOut', { m: m(o.walkOut) }) }}</li>
              </ul>
            </button>
          </li>
        </ol>

        <figure v-if="map" class="mt-4 rounded-soft border border-line bg-surface p-2">
          <svg :viewBox="map.proj.viewBox" class="block h-auto w-full" role="img" :aria-label="t('yol.mapAria')">
            <path v-for="o in map.outlines" :key="o.slug" :d="o.d" fill-rule="evenodd" class="metro-district" />
            <polyline :points="map.walkIn" fill="none" stroke="var(--muted)" stroke-width="2.5" stroke-dasharray="5 5" />
            <polyline :points="map.walkOut" fill="none" stroke="var(--muted)" stroke-width="2.5" stroke-dasharray="5 5" />
            <polyline v-for="(l, k) in map.legs" :key="k" :points="l.points" fill="none" :stroke="l.colour" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" />
            <template v-for="(l, k) in map.legs" :key="'b' + k">
              <circle :cx="l.board[0]" :cy="l.board[1]" r="5.5" class="metro-station" :stroke="l.colour" />
              <circle :cx="l.alight[0]" :cy="l.alight[1]" r="5.5" class="metro-station" :stroke="l.colour" />
            </template>
            <circle :cx="map.start[0]" :cy="map.start[1]" r="7" fill="#1E9E4A" stroke="#fff" stroke-width="2" />
            <circle :cx="map.end[0]" :cy="map.end[1]" r="7" fill="#D6322B" stroke="#fff" stroke-width="2" />
          </svg>
        </figure>
      </template>
    </template>

    <p v-if="approx" class="mt-5 rounded-soft border border-line p-3 text-sm text-muted">{{ t('yol.approx') }}</p>
    <p class="mt-6 text-xs leading-relaxed text-muted">{{ t('yol.note') }}</p>
    <p class="mt-3 text-sm"><NuxtLink to="/yonalishlar" class="text-accent hover:underline">{{ t('routes.title') }} ›</NuxtLink></p>
    <p class="mt-3 text-sm"><NuxtLink to="/metro" class="text-accent hover:underline">{{ t('metro.all') }} ›</NuxtLink></p>
  </div>
</template>
