<script setup lang="ts">
/**
 * The temperature of the city you are looking at, in °C, with its icon —
 * sitting immediately before the day/night switch.
 *
 * It follows the tab: on Xorazm it is Urgench's weather, on Toshkent
 * Tashkent's. Nothing renders until the weather has arrived, and nothing
 * at all if it never does, so the switch is never pushed around by a
 * placeholder.
 */
const { current } = useScene()
const { t } = useI18n()
</script>

<template>
  <span
    v-if="current && current.temp"
    class="inline-flex items-center gap-1 rounded-pill px-1.5 py-1 text-sm sm:px-2.5 font-medium tabular-nums text-ink"
    :title="current.word ? t(`weather.${current.word}`) : undefined"
  >
    <!-- The icon needs room the phone bar does not have; the caption under the
         tabs shows the conditions in words, and the sky behind the page shows them. -->
    <span class="hidden sm:inline" aria-hidden="true">{{ current.icon }}</span>
    <span dir="ltr">{{ current.temp }}</span>
  </span>
</template>
