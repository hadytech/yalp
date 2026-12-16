<script setup lang="ts">
/**
 * The time, at the centre of the top bar — shown only while the device
 * clock agrees with network time (see useNetworkClock). Renders nothing
 * otherwise and takes no space, so the bar never reserves room for a
 * clock that is not there.
 *
 * `pill` is the wide-screen version, which has no bar to sit in and so
 * floats on a soft backing of its own.
 */
defineProps<{ pill?: boolean }>()
const { trusted, text, period, iso } = useNetworkClock()
const { t } = useI18n()
</script>

<template>
  <time
    v-if="trusted && text"
    :datetime="iso"
    :title="t('clock.verified')"
    dir="ltr"
    class="text-sm font-semibold tabular-nums text-ink max-[379px]:text-xs max-[339px]:hidden"
    :class="pill ? 'pointer-events-auto rounded-pill bg-canvas/80 px-3 py-1 backdrop-blur' : ''"
  >{{ text }} <span v-if="period" class="text-[10px] font-medium text-muted max-[379px]:hidden">{{ period }}</span></time>
</template>
