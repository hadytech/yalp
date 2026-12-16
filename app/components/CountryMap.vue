<script setup lang="ts">
/** The whole country on one map, under the same city tabs as the city maps. */
const { t, name } = useI18n()
const { data } = await useFetch('/api/facets', { key: 'facets-country' })
useHead({ link: [{ rel: 'preconnect', href: 'https://server.arcgisonline.com', crossorigin: 'anonymous' }] })

const cities = computed(() => data.value?.cities ?? [])
const defaultSlug = computed(() => cities.value.find((c) => c.default)?.slug ?? 'toshkent')
const tabs = computed(() => [...cities.value.map((c) => ({ slug: c.slug, name: c.name })), { slug: 'ozbekiston', name: 'Özbekiston' }])
const hrefFor = (slug: string) => (slug === 'ozbekiston' ? '/ozbekiston' : slug === defaultSlug.value ? '/' : `/${slug}`)
const ctx = useState<string>('city-ctx', () => '')
watchEffect(() => { ctx.value = defaultSlug.value })
</script>

<template>
  <div class="map-page flex flex-col">
    <CityTabs :current="'ozbekiston'" :cities="tabs" :href-for="hrefFor" />
    <h1 class="sr-only">{{ t('ouz.title') }} — {{ name('city', 'ozbekiston', 'Özbekiston') }}</h1>
    <div class="relative min-h-0 flex-1">
      <ClientOnly>
        <AppMap city="toshkent" mode="country" :bbox="[55.9, 37.1, 73.2, 45.6]" :center="[64.5, 41.4]" :zoom="4.7" />
        <template #fallback><div class="absolute inset-0 bg-raised" /></template>
      </ClientOnly>
      <NuxtLink to="/viloyatlar" class="absolute bottom-12 end-3 z-10 inline-flex items-center gap-1.5 rounded-pill bg-black/55 px-3.5 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur">
        <Icon3d name="list" :size="18" />{{ t('ouz.regions') }} ›
      </NuxtLink>
    </div>
  </div>
</template>
