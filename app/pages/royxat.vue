<script setup lang="ts">
/** The list view of the default city: what the home page used to be. */
const { t } = useI18n()
useHead({
  title: () => `${t('nav.list')} — yalp.uz`,
  link: [{ rel: 'canonical', href: `${useRuntimeConfig().public.siteUrl}/royxat` }],
})
</script>

<template>
  <CityFeed />
</template>
