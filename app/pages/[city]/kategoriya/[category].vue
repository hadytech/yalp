<script setup lang="ts">
/** `/<city>/kategoriya/<cat>` — a category in any city but the default one. */
const route = useRoute()
const city = route.params.city as string
const category = route.params.category as string
</script>

<template>
  <CategoryBrowse :city="city" :category="category" />
</template>
