<script setup lang="ts">
/**
 * One line under the tabs: what the weather is doing in the city you are
 * looking at, in words. The tab chips carry just the icon and the degrees;
 * this is the sentence.
 *
 * Nothing renders until the weather has arrived, and nothing renders at
 * all if it never does: an empty "—°C" would be worse than silence.
 */
const { current } = useScene()
const { t } = useI18n()
/** "bare": no bottom rule, for when it sits in a header that has its own. */
defineProps<{ bare?: boolean }>()
</script>

<template>
  <p
    v-if="current && current.temp"
    class="flex flex-wrap items-center gap-x-2 px-4 py-3 text-xs text-muted"
    :class="bare ? '' : 'border-b border-line'"
    aria-live="polite"
  >
    <Icon3d :name="current.icon" :size="20" />
    <span class="font-medium text-ink">{{ current.word ? t(`weather.${current.word}`) : '' }}</span>
    <span class="tabular-nums text-ink">{{ current.temp }}</span>
    <span v-if="current.feels && current.feels !== current.temp" class="tabular-nums">· {{ t('weather.feels', { temp: current.feels }) }}</span>
    <span v-if="current.wind !== null" class="tabular-nums">· {{ t('weather.wind', { speed: current.wind }) }}</span>
    <a
      href="https://open-meteo.com/"
      rel="noopener"
      class="ms-auto underline decoration-dotted hover:text-ink"
    >{{ t('weather.credit') }}: Open-Meteo</a>
  </p>
</template>
