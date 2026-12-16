<script setup lang="ts">
/**
 * "How to get here", on a place's page: the nearest metro station and the
 * buses that stop within a short walk, and a button into the planner.
 *
 * The route file is only fetched when this section scrolls into view, and
 * only for places in a city that has route data, so the great majority of
 * page views never download it.
 */
import type { around as Around } from '../../lib/transit'

const props = defineProps<{ slug: string; lat: number; lng: number; city: string }>()
const { t, ensureExtras } = useI18n()
await ensureExtras()
const { load } = useTransit()
const root = ref<HTMLElement | null>(null)
const result = ref<ReturnType<typeof Around> | null>(null)
const order = ref<(a: string, b: string) => number>(() => 0)
const checked = ref(false)
/** The planner link carries this place only in the browser: a build that crawls links would otherwise visit /yol once per place. */
const hydrated = useHydrated()
const approx = ref(false)

onMounted(() => {
  if (props.city !== 'toshkent' && props.city !== 'xorazm') { checked.value = true; return }
  const io = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return
    io.disconnect()
    const [loaded, engine] = await Promise.all([load(props.city), import('../../lib/transit')])
    if (loaded) { approx.value = Boolean(loaded.net.walk); order.value = engine.byRef; result.value = engine.around(loaded.net, { lat: props.lat, lng: props.lng }) }
    checked.value = true
  }, { rootMargin: '200px' })
  if (root.value) io.observe(root.value)
  onBeforeUnmount(() => io.disconnect())
})

const buses = computed(() => (result.value?.buses ?? []).slice().sort((a, b) => order.value(a.ref, b.ref)))
</script>

<template>
  <section ref="root" class="mt-6">
    <h2 class="mb-2 font-semibold">{{ t('yol.near') }}</h2>

    <template v-if="result">
      <p v-if="result.metro" class="text-sm">
        <Icon3d name="subway" :size="20" /> {{ t('yol.nearMetro', { name: result.metro.stop.name, m: Math.round(result.metro.dist / 10) * 10 }) }}
      </p>
      <div v-if="buses.length" class="mt-2">
        <p class="text-sm text-muted">{{ t('yol.nearBuses') }}</p>
        <p class="mt-1 flex flex-wrap gap-1.5">
          <span v-for="b in buses.slice(0, 24)" :key="b.ref" class="rounded-pill border border-line px-2.5 py-0.5 text-sm tabular-nums" :title="b.stop.name"><Icon3d :name="b.mode" :size="16" /> {{ b.ref }}</span>
        </p>
      </div>
      <p v-if="!result.metro && !buses.length" class="text-sm text-muted">{{ t('yol.nearNone') }}</p>
    </template>
    <p v-if="result && approx" class="mt-2 text-xs text-muted">{{ t('yol.approx') }}</p>
    <p v-else-if="checked" class="text-sm text-muted">{{ t('yol.noData') }}</p>

    <p class="mt-3 text-sm">
      <NuxtLink :to="hydrated ? { path: '/yol', query: { to: slug } } : '/yol'" class="text-accent hover:underline">{{ t('yol.planFrom') }} ›</NuxtLink>
    </p>
  </section>
</template>
