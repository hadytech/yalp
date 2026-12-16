<script setup lang="ts">
/** `/<city>/tumanlar` — every district of another city, with a map. */
const city = useRoute().params.city as string
</script>

<template>
  <DistrictsOverview :city="city" />
</template>
