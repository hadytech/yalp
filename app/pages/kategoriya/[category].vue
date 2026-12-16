<script setup lang="ts">
/**
 * `/kategoriya/<cat>` — a category in the default city.
 *
 * Old links carried the city as `?shahar=xorazm`. A prerendered file cannot
 * read a query string, so those pages showed the default city's content;
 * send them to the real per-city URL instead.
 */
const route = useRoute()
const category = route.params.category as string
const shahar = String(route.query.shahar ?? '')
if (shahar) await navigateTo(`/${shahar}/kategoriya/${category}`, { redirectCode: 301 })
</script>

<template>
  <CategoryBrowse :category="category" />
</template>
