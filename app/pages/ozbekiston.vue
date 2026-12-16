<script setup lang="ts">
definePageMeta({ wide: true })
const { t, ensureExtras } = useI18n()
await ensureExtras()
useHead({ title: () => `${t('ouz.title')} | yalp.uz`, meta: [{ name: 'description', content: () => t('ouz.intro') }] })
</script>

<template>
  <CountryMap />
</template>
