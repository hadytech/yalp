<script setup lang="ts">
/**
 * The front page of a city: its map, under the city tabs.
 *
 * `city` is undefined on `/` (the default city), exactly as for the list
 * (CityFeed). The tabs, the sky and the bottom bar are the same as ever;
 * what changed is what the first screen is — a map, not a timeline. The
 * timeline lives at /royxat.
 */
const props = defineProps<{ city?: string }>()
// The satellite tiles come from far away: open that connection while the map library downloads.
useHead({ link: [{ rel: 'preconnect', href: 'https://server.arcgisonline.com', crossorigin: 'anonymous' }, { rel: 'dns-prefetch', href: 'https://server.arcgisonline.com' }] })
const { t, name } = useI18n()
const { data } = await useFetch('/api/facets', { key: 'facets-map' })

const cities = computed(() => data.value?.cities ?? [])
const current = computed(() => cities.value.find((c) => (props.city ? c.slug === props.city : c.default)) ?? cities.value[0])
const defaultSlug = computed(() => cities.value.find((c) => c.default)?.slug ?? 'toshkent')
const hrefFor = (slug: string) => (slug === 'ozbekiston' ? '/ozbekiston' : slug === defaultSlug.value ? '/' : `/${slug}`)
const listHref = computed(() => (current.value?.slug === defaultSlug.value ? '/royxat' : `/${current.value?.slug}/royxat`))

// So the bottom bar's "Xarita" and "Röyxat" stay in the city being viewed.
const ctx = useState<string>('city-ctx', () => '')
watchEffect(() => { if (current.value) ctx.value = current.value.slug })

const view = computed(() => {
  const c = current.value
  if (!c) return null
  return {
    bbox: [c.bbox.lngMin, c.bbox.latMin, c.bbox.lngMax, c.bbox.latMax] as [number, number, number, number],
    center: [c.center.lng, c.center.lat] as [number, number],
    // About one city across a phone; the other region is wide and mostly empty.
    zoom: c.slug === 'toshkent' ? 11.1 : 9.3,
  }
})
</script>

<template>
  <div class="map-page flex flex-col">
    <CityTabs v-if="cities.length > 0" :current="current?.slug ?? ''" :cities="[...cities.map((c) => ({ slug: c.slug, name: c.name })), { slug: 'ozbekiston', name: 'Özbekiston' }]" :href-for="hrefFor" />

    <h1 class="sr-only">{{ t('feed.title') }} — {{ name('city', current?.slug, current?.name ?? '') }}</h1>

    <div class="relative min-h-0 flex-1">
      <ClientOnly>
        <AppMap v-if="view && current" :key="current.slug" :city="current.slug" :bbox="view.bbox" :center="view.center" :zoom="view.zoom" />
        <template #fallback><div class="absolute inset-0 bg-raised" /></template>
      </ClientOnly>
      <NuxtLink :to="listHref" class="sr-only">{{ t('nav.list') }}</NuxtLink>
    </div>
  </div>
</template>

<style>
/* The map fills what the header, tabs and bottom bar leave of the screen. */
.map-page { height: calc(100dvh - 3.5rem - 4.25rem); }
@media (min-width: 1024px) { .map-page { height: 100dvh; } }
</style>
