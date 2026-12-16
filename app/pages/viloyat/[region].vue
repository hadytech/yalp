<script setup lang="ts">
/** One region of Uzbekistan: its facts, its districts on a map, and the districts as a list. */
import { REGION_SLUGS } from '../../../lib/uzregions'
import { allPoints, bounds, fit, pathOf, type BoundaryFeature } from '../../../lib/geomap'
import type { UzItem } from '../../composables/useUzbekistan'

const route = useRoute()
const slug = String(route.params.region)
if (!(REGION_SLUGS as readonly string[]).includes(slug)) throw createError({ statusCode: 404, statusMessage: 'Bunday viloyat yöq', fatal: true })
const { t, locale, ensureExtras } = useI18n()
await ensureExtras()
const { index, boundaries } = useUzbekistan()

const region = ref<UzItem | null>(null)
const districts = ref<UzItem[]>([])
const shapes = ref<{ s: string; d: string }[]>([])
const viewBox = ref('0 0 600 400')
const active = ref('')

onMounted(async () => {
  const i = await index()
  region.value = (i?.items ?? []).find((x) => x.t === 'region' && x.s === slug) ?? null
  districts.value = (i?.items ?? []).filter((x) => x.t === 'district' && x.r === slug).sort((a, b) => a.n.localeCompare(b.n, 'uz'))
  const b = await boundaries()
  const own = (b?.districts.features ?? []).filter((f) => f.properties.r === slug)
  const outline = (b?.regions.features ?? []).filter((f) => f.properties.s === slug)
  const feats = (own.length ? own : outline) as unknown as BoundaryFeature[]
  if (!feats.length) return
  const proj = fit(bounds(allPoints(feats)), 640, 12)
  viewBox.value = proj.viewBox
  shapes.value = (feats as unknown as { properties: { s: string }; geometry: BoundaryFeature['geometry'] }[]).map((f) => ({ s: f.properties.s, d: pathOf({ properties: { slug: f.properties.s }, geometry: f.geometry }, proj) }))
})

const nf = new Intl.NumberFormat('en')
const num = (n: number) => nf.format(Math.round(n)).replace(/,/g, ' ')
const label = (r: UzItem) => (locale.value === 'uz' ? r.n : r.en ?? r.n)
const title = computed(() => (region.value ? label(region.value) : slug))
useHead({ title: () => `${title.value} | yalp.uz`, meta: [{ name: 'description', content: () => (region.value ? `${title.value} — ${t('ouz.area', { n: num(region.value.a) })}` : '') }] })
</script>

<template>
  <div class="px-4 py-4">
    <nav class="mb-2 flex flex-wrap gap-x-1 text-sm text-muted">
      <NuxtLink to="/" class="hover:text-accent">{{ t('nav.home') }}</NuxtLink><span>›</span>
      <NuxtLink to="/viloyatlar" class="hover:text-accent">{{ t('ouz.regions') }}</NuxtLink><span>›</span><span>{{ title }}</span>
    </nav>
    <h1 class="mb-1 text-xl font-bold">{{ title }}</h1>
    <p v-if="region" class="mb-3 text-sm text-muted tabular-nums">
      {{ t('ouz.area', { n: num(region.a) }) }}<template v-if="region.p && region.py"> · {{ t('ouz.pop', { n: num(region.p), year: region.py }) }}</template><template v-if="districts.length"> · {{ t('ouz.districts', { n: districts.length }) }}</template>
    </p>
    <p v-if="region?.alt" class="mb-3 rounded-soft border border-line p-3 text-sm text-muted">{{ t('ouz.altname', { name: region.alt }) }}. {{ t('ouz.turon') }}</p>

    <figure v-if="shapes.length" class="rounded-soft border border-line bg-surface p-2">
      <svg :viewBox="viewBox" class="block h-auto w-full" role="img" :aria-label="title">
        <path v-for="s in shapes" :key="s.s" :d="s.d" fill-rule="evenodd" class="region-shape" :class="active === s.s ? 'region-shape-on' : ''" @mouseenter="active = s.s" @mouseleave="active = ''" />
      </svg>
    </figure>

    <ul class="mt-4 divide-y divide-line rounded-soft border border-line bg-surface">
      <li v-for="d in districts" :key="d.s" class="flex items-baseline gap-3 px-3 py-2.5" :class="active === d.s ? 'bg-raised' : ''" @mouseenter="active = d.s" @mouseleave="active = ''">
        <span class="min-w-0 flex-1 truncate font-medium">{{ label(d) }}</span>
        <span class="shrink-0 text-xs text-muted tabular-nums">{{ t('ouz.area', { n: num(d.a) }) }}</span>
        <span v-if="d.p && d.py" class="shrink-0 text-xs tabular-nums">{{ num(d.p) }} <span class="text-muted">({{ d.py }})</span></span>
      </li>
    </ul>
    <p class="mt-3 text-xs text-muted">{{ t('ouz.source') }}</p>
    <p class="mt-3 text-sm"><NuxtLink :to="{ path: '/xarita', query: region ? { ll: `${region.c[1].toFixed(4)},${region.c[0].toFixed(4)}`, n: title, z: 8 } : {} }" class="text-accent hover:underline">{{ t('loc.openMap') }} ›</NuxtLink></p>
  </div>
</template>

<style>
.region-shape { fill: var(--raised); stroke: var(--line); stroke-width: 1; cursor: default; }
.region-shape-on { fill: var(--accent-soft); stroke: var(--accent); stroke-width: 1.6; }
</style>
