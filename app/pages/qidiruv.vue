<script setup lang="ts">
import type { IndexedBusiness } from '../../lib/search'
import { distanceMetres, formatDistance, inTashkent, type Point } from '../../lib/geo'
import { ALL_CITIES, byName, filterBrowsable, initialCity } from '../../lib/browse'
import { parseLocation, formatCoords } from '../../lib/geoshare'

const route = useRoute()
const { t, ensureExtras } = useI18n()
await ensureExtras()
const router = useRouter()
const { load } = useSearchIndex()

const q = ref(String(route.query.q ?? ''))
/** The search box also takes coordinates and map links: if what was typed is a place on the map, say so first. */
const pasted = computed(() => { const r = parseLocation(q.value); return r.ok ? r.point : null })
const loading = ref(false)
const ready = ref(false)
const view = ref<'list' | 'map'>('list')

const { data: facets } = await useFetch('/api/facets')

/**
 * "Near me" is strictly opt-in — geolocation is only ever requested on an
 * explicit tap, never on page load. The position stays in memory: it is
 * not stored, not put in the URL and never leaves the browser.
 */
const here = ref<Point | null>(null)
const locating = ref(false)
const locateError = ref('')

function locate() {
  if (!navigator.geolocation) {
    locateError.value = t('find.noGeo')
    return
  }
  locating.value = true
  locateError.value = ''
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      locating.value = false
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }
      // Sorting a Tashkent directory by distance from another city is
      // just a slow alphabetical shuffle — say so instead.
      if (!inTashkent(p)) {
        locateError.value = t('find.outside')
        return
      }
      here.value = p
    },
    (err) => {
      locating.value = false
      locateError.value = err.code === err.PERMISSION_DENIED
        ? t('find.denied')
        : t('find.noFix')
    },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
  )
}
const district = ref(String(route.query.tuman ?? ''))
const category = ref(String(route.query.kat ?? ''))

/**
 * Which city. See initialCity(): an explicit ?shahar= wins; browsing opens
 * on the default city; a search looks everywhere.
 */
const defaultCity = computed(() => facets.value?.cities.find((c) => c.default)?.slug ?? 'toshkent')
const city = ref(initialCity(
  route.query.shahar ? String(route.query.shahar) : undefined,
  Boolean(String(route.query.q ?? '').trim()),
  defaultCity.value,
))

/** The district menu offers the districts of the city being looked at, and only those. */
/** City tabs for the filter row, ending with "everywhere". */
const cityChips = computed(() => [
  ...(facets.value?.cities ?? []).map((x) => ({ slug: x.slug, name: x.name })),
  { slug: ALL_CITIES, name: t('find.allCities') },
])

const districtOptions = computed(() =>
  (facets.value?.districts ?? []).filter((d) => city.value === ALL_CITIES || d.city === city.value))

/** Every match, before filters. Browsing (no term) is every place there is. */
const matches = ref<(IndexedBusiness & { id: string })[]>([])

/**
 * Browsing needs no search term.
 *
 * This page used to be a search box and nothing else: with no term it
 * showed nothing, and the city, district and category filters did not even
 * appear until a search had already returned something. So "show all" led
 * here and found an empty page, and filtering by category or district was
 * impossible unless you could already guess a word to type.
 */
const filtered = computed(() => {
  const list = filterBrowsable(matches.value as never[], {
    city: city.value, district: district.value, category: category.value,
  }) as typeof matches.value
  return q.value.trim() ? list : byName(list)
})

const shown = computed(() => {
  const from = here.value
  if (!from) return filtered.value.map((r) => ({ ...r, metres: null as number | null }))
  // With a position, distance replaces relevance as the sort key — that
  // is the whole point of asking for it.
  return filtered.value
    .map((r) => ({ ...r, metres: distanceMetres(from, { lat: r.lat, lng: r.lng }) }))
    .sort((a, b) => a.metres! - b.metres!)
})

/** Long lists arrive in steps; a whole city is a lot of cards on a phone. */
const PAGE = 60
const limit = ref(PAGE)
const visible = computed(() => shown.value.slice(0, limit.value))

const countText = computed(() => t('find.count', { n: shown.value.length }))
const moreText = computed(() => t('find.more', { n: shown.value.length - visible.value.length }))

const markers = computed(() =>
  shown.value.map((r) => ({ lat: r.lat, lng: r.lng, name: r.name, slug: r.id })))

const hasIntent = computed(() =>
  Boolean(q.value.trim() || route.query.shahar || district.value || category.value))

async function refresh() {
  const term = q.value.trim()
  router.replace({ query: {
    ...(term ? { q: term } : {}),
    ...(city.value ? { shahar: city.value } : {}),
    ...(district.value ? { tuman: district.value } : {}),
    ...(category.value ? { kat: category.value } : {}),
  } })

  loading.value = true
  const index = await load()
  ready.value = true
  // No cap here: filters apply to ALL matches, then the list is paged.
  // Capping at 50 first meant a filter could only narrow the best 50.
  matches.value = (term
    ? index.search(term)
    : index.search((await import('minisearch')).default.wildcard)) as never
  limit.value = PAGE
  loading.value = false
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(q, () => { clearTimeout(timer); timer = setTimeout(refresh, 120) })
// Changing the city invalidates a district that belongs to another one.
watch(city, () => {
  if (district.value && !districtOptions.value.some((d) => d.slug === district.value)) district.value = ''
  refresh()
})
watch([district, category], refresh)
// The index loads on arrival only when the visitor came to browse or with a
// term; a bare /qidiruv waits for the first keystroke, as before.
onMounted(() => { if (hasIntent.value) refresh() })

useHead({
  title: 'Qidiruv — yalp.uz',
  // Search result pages are thin and duplicative; keeping them out of the
  // index concentrates ranking on the business and landing pages.
  meta: [{ name: 'robots', content: 'noindex' }],
})
</script>

<template>
  <div class="px-4 py-4">
    <input
      v-model="q"
      type="search"
      :aria-label="t('find.aria')"
      autofocus
      :placeholder="t('find.placeholder')"
      class="w-full rounded-soft border border-line px-4 py-3 bg-transparent mb-3"
    >

    <!-- A pasted coordinate or map link is answered with the spot itself, ahead of any name match. -->
    <NuxtLink
      v-if="pasted"
      :to="{ path: '/xarita', query: { ll: `${pasted.lat.toFixed(5)},${pasted.lng.toFixed(5)}` } }"
      class="mb-3 flex items-center gap-3 rounded-soft border border-accent bg-accent-soft px-4 py-3 hover:opacity-90"
    >
      <Icon3d name="pin" :size="32" />
      <span class="min-w-0 flex-1">
        <span class="block font-semibold">{{ t('loc.result') }}</span>
        <span class="block tabular-nums text-sm text-muted">{{ formatCoords(pasted) }}</span>
      </span>
      <span class="text-accent">{{ t('loc.openMap') }} ›</span>
    </NuxtLink>

    <!-- Always here. These used to appear only after a search had already
         returned something, so there was no way to browse by city,
         district or category without first guessing a word to type. -->
    <div class="flex flex-wrap gap-2 mb-3" role="group" :aria-label="t('find.cityGroup')">
      <button
        v-for="c in cityChips"
        :key="c.slug"
        type="button"
        class="rounded-pill border px-3.5 py-1.5 text-sm"
        :class="city === c.slug ? 'border-accent text-accent font-medium' : 'border-line text-muted hover:border-accent'"
        :aria-pressed="city === c.slug"
        @click="city = c.slug"
      >{{ c.name }}</button>
    </div>

    <div class="flex flex-wrap gap-2 mb-3 text-sm">
      <select
        v-model="category"
        :aria-label="t('find.typeAria')"
        class="rounded-soft border border-line px-2 py-1 bg-transparent"
      >
        <option value="">{{ t('find.allTypes') }}</option>
        <option v-for="c in facets?.categories" :key="c.slug" :value="c.slug">{{ c.name }}</option>
      </select>

      <select
        v-model="district"
        :aria-label="t('find.districtAria')"
        class="rounded-soft border border-line px-2 py-1 bg-transparent"
      >
        <option value="">{{ t('find.allDistricts') }}</option>
        <option v-for="d in districtOptions" :key="d.slug" :value="d.slug">{{ d.name }}</option>
      </select>

      <button
        type="button"
        class="rounded-soft border px-3 py-1"
        :class="here ? 'border-accent text-accent' : 'border-line opacity-80'"
        :disabled="locating"
        @click="here ? (here = null) : locate()"
      >{{ locating ? t('find.locating') : here ? t('find.nearMeOn') : t('find.nearMe') }}</button>
    </div>

    <p v-if="locateError" class="text-sm text-muted mb-3">{{ locateError }}</p>

    <!-- Nothing asked for yet: offer the obvious next step instead of a blank page. -->
    <div v-if="!hasIntent && !ready && !loading" class="py-6">
      <p class="text-muted text-sm mb-3">{{ t('find.prompt') }}</p>
      <button
        type="button"
        class="rounded-pill bg-accent px-5 py-2.5 font-medium text-accent-ink"
        @click="refresh"
      >{{ t('find.showAll') }}</button>
    </div>

    <p v-else-if="loading && !ready" class="text-muted text-sm">{{ t('find.loading') }}</p>

    <template v-else-if="ready">
      <div class="flex items-center justify-between mb-3">
        <p class="text-sm text-muted" aria-live="polite">{{ countText }}</p>
        <div v-if="shown.length" class="flex gap-1 text-sm">
          <button
            v-for="v in (['list', 'map'] as const)"
            :key="v"
            type="button"
            class="px-3 py-1 rounded-pill border"
            :class="view === v ? 'border-accent text-accent' : 'border-line text-muted'"
            @click="view = v"
          >{{ v === 'list' ? t('find.list') : t('find.map') }}</button>
        </div>
      </div>

      <p v-if="!shown.length" class="text-muted text-sm">
        <template v-if="q.trim() && !matches.length">
          {{ t('find.nothing') }}
        </template>
        <template v-else>
          {{ t('find.noMatch') }}
        </template>
      </p>

      <div v-else-if="view === 'map'" class="relative h-[26rem] overflow-hidden rounded-soft border border-line">
        <ClientOnly>
          <LazyAppMap
            :key="shown.length" plain city="toshkent" mode="city" :zoom="11"
            :bbox="[55.9, 37.1, 73.2, 45.6]" :center="markers[0] ? [markers[0].lng, markers[0].lat] : [69.28, 41.31]" :markers="markers"
          />
          <template #fallback><div class="absolute inset-0 bg-raised" /></template>
        </ClientOnly>
      </div>

      <template v-else>
        <ul class="grid gap-3 sm:grid-cols-2">
          <li v-for="r in visible" :key="r.id">
            <NuxtLink
              :to="`/b/${r.id}`"
              class="card block h-full rounded-soft border border-line bg-surface p-4 hover:border-accent hover:shadow-sm"
            >
              <div class="font-medium">{{ r.name }}</div>
              <div class="text-sm text-muted">
                {{ r.category }} · {{ r.district }}
                <span v-if="r.metres !== null" class="text-accent">
                  · {{ formatDistance(r.metres) }}
                </span>
              </div>
              <div class="text-sm text-muted">{{ r.address }}</div>
            </NuxtLink>
          </li>
        </ul>

        <button
          v-if="shown.length > visible.length"
          type="button"
          class="mt-4 w-full rounded-soft border border-line px-4 py-3 text-accent hover:border-accent"
          @click="limit += PAGE"
        >{{ moreText }}</button>
      </template>
    </template>
  </div>
</template>
