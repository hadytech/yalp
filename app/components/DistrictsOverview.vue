<script setup lang="ts">
/**
 * Every district of one city: an overview map you can tap, and a list with
 * the facts, most populous first.
 */
import { inCity } from '../../lib/browse'

const props = defineProps<{ city?: string }>()
const { t, ensureExtras, locale } = useI18n()
await ensureExtras()

const { data: facets } = await useFetch('/api/facets')
const cities = computed(() => facets.value?.cities ?? [])
const slug = computed(() => props.city ?? cities.value.find((c) => c.default)?.slug ?? 'toshkent')
const cityInfo = computed(() => cities.value.find((c) => c.slug === slug.value))
if (facets.value && !cityInfo.value) {
  throw createError({ statusCode: 404, statusMessage: 'Sahifa topilmadi', fatal: true })
}

const districts = computed(() => (facets.value?.districts ?? []).filter((d) => d.city === slug.value))
const names = computed(() => Object.fromEntries(districts.value.map((d) => [d.slug, d.name])))
const sorted = computed(() => [...districts.value].sort((a, b) => (b.population ?? 0) - (a.population ?? 0)))

const geo = useDistrictGeo()
const features = computed(() => geo.value.filter((f) => f.properties.city === slug.value))
const dots = computed(() => districts.value
  .filter((d) => d.center && !features.value.some((f) => f.properties.slug === d.slug))
  .map((d) => ({ slug: d.slug, name: d.name, lat: d.center!.lat, lng: d.center!.lng })))

const nf = computed(() => new Intl.NumberFormat(locale.value === 'ar' ? 'ar' : locale.value === 'en' ? 'en' : 'uz'))
const km2 = (n: number) => nf.value.format(n)
const asOf = (iso?: string) => iso ?? ''

useHead({
  title: () => `${t('districts.of', { city: cityInfo.value?.name ?? '' })} | yalp.uz`,
  meta: [{ name: 'description', content: () => `${t('districts.of', { city: cityInfo.value?.name ?? '' })}: ${t('districts.population').toLowerCase()}, ${t('districts.area').toLowerCase()}` }],
})
void inCity
</script>

<template>
  <div class="px-4 py-4">
    <nav class="mb-2 flex flex-wrap gap-x-1 text-sm text-muted">
      <NuxtLink to="/" class="hover:text-accent">Boş sahifa</NuxtLink>
      <span>›</span>
      <span>{{ t('districts.title') }}</span>
    </nav>

    <h1 class="mb-1 text-xl font-bold">{{ t('districts.of', { city: cityInfo?.name ?? '' }) }}</h1>
    <p v-if="cityInfo?.population" class="mb-4 text-sm text-muted">
      {{ t('districts.cityTotal', { city: cityInfo.name }) }}:
      <strong class="tabular-nums text-ink">{{ km2(cityInfo.population) }}</strong>
      ({{ asOf(cityInfo.populationAsOf) }})
    </p>

    <DistrictMap
      :features="features"
      :dots="dots"
      :names="names"
      labels
      :label="t('districts.map', { name: cityInfo?.name ?? '' })"
    />

    <ul class="mt-5 divide-y divide-line border-y border-line">
      <li v-for="d in sorted" :key="d.slug">
        <NuxtLink :to="`/tuman/${d.slug}`" class="flex items-baseline gap-3 py-3 hover:bg-raised/40">
          <span class="font-medium">{{ d.name }}</span>
          <span class="ms-auto text-sm tabular-nums text-muted">
            <template v-if="d.population">{{ km2(d.population) }} <span class="text-xs">({{ d.populationYear }})</span></template>
            <template v-else>—</template>
          </span>
          <span v-if="d.areaKm2" class="w-24 text-end text-sm tabular-nums text-muted">{{ t('districts.km2', { n: km2(d.areaKm2) }) }}</span>
        </NuxtLink>
      </li>
    </ul>

    <p class="mt-4 text-xs leading-relaxed text-muted">{{ t('districts.note') }}</p>
  </div>
</template>
