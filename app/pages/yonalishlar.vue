<script setup lang="ts">
/**
 * `/yonalishlar` — the public-transport routes of Khorezm.
 *
 * What is known is the route number, its type and its two ends, from the
 * regional transport department's published tender notices; only route 1-E
 * has a stop list, and route SHIY-24 a timetable. So this is a list, not a
 * planner: the page says so rather than drawing lines it cannot back up.
 */
interface RouteRow {
  ref: string; type: 'bus' | 'ebus' | 'minibus'; from: string; to: string
  stops?: string[]; returnStops?: string[]
  timetable?: { first: string; last: string; everyMin: number; tripMin: number; buses: number; viaStop: string }
}

const { t, ensureExtras } = useI18n()
await ensureExtras()
const asset = useAssetUrl()
const { data } = await useFetch<{ routes: RouteRow[] }>(asset('geo/xorazm-routes.json'), { key: 'xorazm-routes' })
const routes = computed(() => data.value?.routes ?? [])
const label = (r: RouteRow) => t(`routes.${r.type}`)

useHead({
  title: () => `${t('routes.title')} | yalp.uz`,
  meta: [{ name: 'description', content: () => t('routes.intro') }],
})
</script>

<template>
  <div class="px-4 py-4">
    <nav class="mb-2 flex flex-wrap gap-x-1 text-sm text-muted">
      <NuxtLink to="/" class="hover:text-accent">{{ t('nav.home') }}</NuxtLink>
      <span>›</span>
      <span>{{ t('routes.title') }}</span>
    </nav>
    <h1 class="mb-1 text-xl font-bold">{{ t('routes.title') }}</h1>
    <p class="mb-4 text-sm text-muted">{{ t('routes.intro') }}</p>

    <ul class="divide-y divide-line rounded-soft border border-line bg-surface">
      <li v-for="r in routes" :key="r.ref + r.from" class="px-3 py-3">
        <div class="flex items-baseline gap-2">
          <span class="rounded-pill bg-raised px-2.5 py-0.5 text-sm font-semibold tabular-nums">{{ r.ref }}</span>
          <span class="text-xs text-muted">{{ label(r) }}</span>
        </div>
        <p class="mt-1">{{ r.from }} <span class="text-muted" aria-hidden="true">↔</span> {{ r.to }}</p>
        <p v-if="r.timetable" class="mt-1 text-sm text-muted">
          {{ t('routes.times', { first: r.timetable.first, last: r.timetable.last, n: r.timetable.everyMin, trip: r.timetable.tripMin }) }}
        </p>
        <details v-if="r.stops" class="mt-2 text-sm">
          <summary class="cursor-pointer text-accent">{{ t('routes.stops') }}</summary>
          <p class="mt-1">{{ r.stops.join(' › ') }}</p>
          <p class="mt-1 text-muted">{{ t('routes.back') }}: {{ r.returnStops?.join(' › ') }}</p>
        </details>
      </li>
    </ul>

    <p class="mt-4 text-xs leading-relaxed text-muted">{{ t('routes.note') }}</p>
  </div>
</template>
