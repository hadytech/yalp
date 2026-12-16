<script setup lang="ts">
/**
 * One category, one city — every restaurant in Toşkent, or every
 * university in Xorazm, grouped by district.
 *
 * Shared by `/kategoriya/<cat>` (the default city) and
 * `/<city>/kategoriya/<cat>` (every other), so the two cannot drift. The
 * city is a PROP that comes from the URL path, not from a query string:
 * these pages are prerendered to files, and a file cannot see `?shahar=`.
 * The query-string version served Tashkent's HTML for Xorazm's URL —
 * wrong title, wrong list, wrong canonical — and only the browser fixed
 * it up after load.
 *
 *   /kategoriya/<cat>              one category, default city
 *   /<city>/kategoriya/<cat>       one category, another city
 *   /tuman/<district>              one district, all categories
 *   /<city>/<district>/<cat>       the intersection
 */
import { inCity, categoryPath } from '../../lib/browse'

const props = defineProps<{ category: string; city?: string }>()
const config = useRuntimeConfig()

const { data } = await useFetch('/api/list', {
  query: { category: props.category, ...(props.city ? { city: props.city } : {}) },
  key: `kategoriya-${props.category}-${props.city ?? 'default'}`,
})

/**
 * Validated, not trusted. Without this `/anything/kategoriya/talim`
 * would render a real, empty page under a city that does not exist, and
 * every such URL would be a duplicate of a real one.
 */
if (data.value) {
  const known = data.value.cities.some((c) => c.slug === (props.city ?? data.value!.defaultCity))
  const knownCategory = data.value.categories.some((c) => c.slug === props.category)
  if (!known || !knownCategory) {
    throw createError({ statusCode: 404, statusMessage: 'Sahifa topilmadi', fatal: true })
  }
  // The default city has one URL. /toshkent/kategoriya/x is a synonym for
  // /kategoriya/x, and two addresses for one page split what search engines
  // know about it.
  if (props.city && props.city === data.value.defaultCity) {
    await navigateTo(categoryPath(undefined, data.value.defaultCity, props.category), { redirectCode: 301 })
  }
}

const { t, ensureExtras, name, locale } = useI18n()
await ensureExtras()
const cityName = computed(() => name('city', data.value?.city, data.value?.cityName ?? ''))
const cityId = computed(() => data.value?.city ?? props.city ?? '')
const defaultCity = computed(() => data.value?.defaultCity ?? 'toshkent')

const categoryName = computed(() =>
  name('cat', props.category, data.value?.categories.find((c) => c.slug === props.category)?.name ?? props.category))

/** Grouped by district, in catalogue order. */
const groups = computed(() =>
  (data.value?.districts ?? [])
    .map((d) => ({ ...d, items: (data.value?.items ?? []).filter((b) => b.districtName === d.name) }))
    .filter((g) => g.items.length))

const total = computed(() => data.value?.items.length ?? 0)
const path = computed(() => categoryPath(cityId.value, defaultCity.value, props.category))
const pageUrl = computed(() => `${config.public.siteUrl}${path.value}`)
const homeHref = computed(() => (cityId.value === defaultCity.value ? '/' : `/${cityId.value}`))
/** Uzbek needs its case suffix (Toşkentdagi); the others are a template. */
const title = computed(() => locale.value === 'uz'
  ? `${inCity(cityName.value)} ${categoryName.value.toLowerCase()}`
  : t('page.catTitle', { city: cityName.value, category: categoryName.value }))

const structured = computed(() => [
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'yalp.uz', item: config.public.siteUrl },
      { name: cityName.value, item: `${config.public.siteUrl}${homeHref.value === '/' ? '' : homeHref.value}` },
      { name: categoryName.value, item: pageUrl.value },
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
    content: () => locale.value === 'uz'
      ? `${inCity(cityName.value)} ${categoryName.value.toLowerCase()} — manzil, telefon va iş vaqti, tuman böyiça.`
      : t('page.catDesc', { city: cityName.value, category: categoryName.value }),
  }],
  link: [{ rel: 'canonical', href: pageUrl.value }],
  script: () => structured.value.map((o) => ({
    type: 'application/ld+json',
    innerHTML: JSON.stringify(o),
  })),
})
</script>

<template>
  <div class="px-4 py-4">
    <nav class="text-sm text-muted mb-2 flex flex-wrap gap-x-1">
      <NuxtLink to="/" class="hover:text-accent">{{ t('nav.home') }}</NuxtLink>
      <span>›</span>
      <NuxtLink :to="homeHref" class="hover:text-accent">{{ cityName }}</NuxtLink>
      <span>›</span>
      <span>{{ categoryName }}</span>
    </nav>

    <h1 class="text-xl font-bold mb-1">{{ title }}</h1>
    <p class="text-muted text-sm mb-6">{{ t('districts.places', { n: total }) }}</p>

    <section v-for="g in groups" :key="g.slug" class="mb-8">
      <div class="flex items-baseline justify-between mb-2">
        <h2 class="font-semibold">{{ name('district', g.slug, g.name) }}</h2>
        <!-- Always offered, even for a short group: it is the way to the
             district's own page for this category, and the count says how
             many are there. -->
        <NuxtLink
          :to="`/${g.city}/${g.slug}/${category}`"
          class="text-sm text-accent"
        >{{ t('page.all', { n: g.items.length }) }}</NuxtLink>
      </div>
      <div class="-mx-4">
        <FeedRow v-for="b in g.items.slice(0, 4)" :key="b.slug" :business="b" />
      </div>
    </section>

    <p v-if="!groups.length" class="text-muted text-sm">
      {{ t('page.emptyCat') }}
      <NuxtLink to="/qoshish" class="text-accent">{{ t('page.beFirst') }}</NuxtLink>.
    </p>
  </div>
</template>
