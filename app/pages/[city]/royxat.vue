<script setup lang="ts">
/** The list view of one city (not the default one). */
// Composables are called before the first `await`: after it Nuxt no longer knows which page is asking.
const route = useRoute()
const site = useRuntimeConfig().public.siteUrl as string
const { t } = useI18n()
const slug = computed(() => String(route.params.city))
const { data: facets } = await useFetch('/api/facets', { key: 'facets-list' })
const city = computed(() => facets.value?.cities?.find((c) => c.slug === slug.value))
if (!city.value) throw createError({ statusCode: 404, statusMessage: 'Bunday şahar yöq', fatal: true })
if (city.value.default) await navigateTo('/royxat', { redirectCode: 301 })
useHead({
  title: () => `${t('nav.list')} — ${city.value?.name} | yalp.uz`,
  link: [{ rel: 'canonical', href: `${site}/${slug.value}/royxat` }],
})
</script>

<template>
  <CityFeed :city="slug" />
</template>
