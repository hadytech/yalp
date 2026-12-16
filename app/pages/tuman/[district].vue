<script setup lang="ts">
/**
 * District index — every listing in one tuman, grouped by category.
 *
 * Sits between the home page and the category x district landing pages,
 * so each business page has a parent worth linking to and the browse
 * surface is a real hierarchy rather than a flat list of leaves.
 */
const route = useRoute()
const config = useRuntimeConfig()
import { inCity, inDistrict } from '../../../lib/browse'

const district = route.params.district as string

// No `city` here on purpose: the endpoint reads it from the district,
// which belongs to exactly one.
const { data } = await useFetch('/api/list', { query: { district }, key: `tuman-${district}` })

// A district belongs to one city, and the sky should be that city's.
useSceneCity(() => data.value?.city)

/** The district's own city, for the category links below. */
const cityOf = computed(() => data.value?.city ?? '')

const districtName = computed(() =>
  data.value?.districts.find((d) => d.slug === district)?.name ?? district)

/** Category groups in the order they appear in data/categories.yaml. */
const groups = computed(() =>
  (data.value?.categories ?? [])
    .map((c) => ({
      ...c,
      items: (data.value?.items ?? []).filter((b) => b.categoryTop === c.slug),
    }))
    .filter((g) => g.items.length))

const total = computed(() => data.value?.items.length ?? 0)
const pageUrl = `${config.public.siteUrl}/tuman/${district}`
const cityName = computed(() => data.value?.cityName ?? '')
const homeHref = computed(() => (data.value?.city === data.value?.defaultCity ? '/' : `/${data.value?.city}`))
const title = computed(() => `${inDistrict(districtName.value)} joylar — ${cityName.value}`)

const structured = computed(() => [
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'yalp.uz', item: config.public.siteUrl },
      { name: districtName.value, item: pageUrl },
    ].map((e, i) => ({ '@type': 'ListItem', position: i + 1, name: e.name, item: e.item })),
  },
  {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: title.value,
    numberOfItems: total.value,
    itemListElement: (data.value?.items ?? []).map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${config.public.siteUrl}/b/${b.slug}`,
      name: b.name,
    })),
  },
])

useHead({
  title: () => `${title.value} | yalp.uz`,
  meta: [{
    name: 'description',
    content: () => `${districtName.value}, ${inCity(cityName.value)} joylar — manzil, telefon va iş vaqti, tur böyiça.`,
  }],
  link: [{ rel: 'canonical', href: pageUrl }],
  script: () => structured.value.map((o) => ({
    type: 'application/ld+json',
    innerHTML: JSON.stringify(o),
  })),
})
</script>

<template>
  <div class="px-4 py-4">
    <nav class="text-sm text-muted mb-2">
      <NuxtLink to="/" class="hover:opacity-100">Boş sahifa</NuxtLink>
      <span class="mx-1">›</span>
      <NuxtLink :to="homeHref" class="hover:opacity-100">{{ cityName }}</NuxtLink>
      <span class="mx-1">›</span>
      <span>{{ districtName }}</span>
    </nav>

    <h1 class="text-xl font-bold mb-1">{{ title }}</h1>
    <p class="text-muted text-sm mb-6">{{ total }} ta joy</p>

    <section v-for="g in groups" :key="g.slug" class="mb-8">
      <div class="flex items-baseline justify-between mb-2">
        <h2 class="font-semibold">{{ g.icon }} {{ g.name }}</h2>
        <NuxtLink
          :to="`/${cityOf}/${district}/${g.slug}`"
          class="text-sm text-accent"
        >Hammasi ({{ g.items.length }})</NuxtLink>
      </div>
      <div class="-mx-4">
        <FeedRow v-for="b in g.items.slice(0, 5)" :key="b.slug" :business="b" />
        </div>
    </section>

    <p v-if="!groups.length" class="text-muted text-sm">
      Bu tumanda hali joy qöşilmagan.
      <NuxtLink to="/qoshish" class="text-accent">Birinçi bölib qöşing</NuxtLink>.
    </p>
  </div>
</template>
