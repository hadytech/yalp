<script setup lang="ts">
/**
 * `/metro` — the Tashkent metro as a diagram: four lines, every station,
 * each tappable. The district outlines sit faintly behind it so you can see
 * where the lines run. Plain SVG, like the district maps (lib/geomap.ts).
 */
import { allPoints, bounds, fit, pathOf, type BoundaryFeature } from '../../lib/geomap'

interface MetroLine {
  ref: string; name: string; short: string; colour: string
  stations: { slug: string; name: string; lat: number; lng: number }[]
}

const { t, ensureExtras } = useI18n()
await ensureExtras()
const asset = useAssetUrl()
const { data } = useFetch<{ lines: MetroLine[] }>(asset('geo/metro.json'), { key: 'metro-data', server: false, lazy: true })
const geo = useDistrictGeo()

const lines = computed(() => data.value?.lines ?? [])
const total = computed(() => new Set(lines.value.flatMap((l) => l.stations.map((s) => s.slug))).size)

const view = computed(() => {
  if (!lines.value.length) return null
  const city = geo.value.filter((f) => f.properties.city === 'toshkent')
  // Fit to the stations, with the city outline clipped to what is near them.
  const pts: [number, number][] = lines.value.flatMap((l) => l.stations.map((s) => [s.lng, s.lat] as [number, number]))
  const [a, b, c, d] = bounds(pts)
  const padX = (c - a) * 0.08, padY = (d - b) * 0.08
  const proj = fit([a - padX, b - padY, c + padX, d + padY], 760, 16)
  return {
    proj,
    outlines: city.map((f: BoundaryFeature) => ({ slug: f.properties.slug, d: pathOf(f, proj) })),
    lines: lines.value.map((l) => ({
      ...l,
      pts: l.stations.map((s) => ({ ...s, at: proj.xy(s.lng, s.lat) })),
    })),
  }
})
void allPoints

useHead({
  title: () => `${t('metro.title')} | yalp.uz`,
  meta: [{ name: 'description', content: () => t('metro.intro', { n: total.value || 50 }) }],
})
</script>

<template>
  <div class="px-4 py-4">
    <nav class="mb-2 flex flex-wrap gap-x-1 text-sm text-muted">
      <NuxtLink to="/" class="hover:text-accent">{{ t('nav.home') }}</NuxtLink>
      <span>›</span>
      <span>{{ t('metro.title') }}</span>
    </nav>
    <h1 class="mb-1 text-xl font-bold">{{ t('metro.title') }}</h1>
    <p class="mb-4 text-sm text-muted">{{ t('metro.intro', { n: total || '…' }) }}</p>

    <!-- Wide enough to read the labels; scrolls sideways on a phone. -->
    <div v-if="view" class="overflow-x-auto rounded-soft border border-line bg-surface p-2">
      <svg :viewBox="view.proj.viewBox" class="block h-auto min-w-[640px] w-full" role="img" :aria-label="t('metro.map')">
        <path v-for="o in view.outlines" :key="o.slug" :d="o.d" fill-rule="evenodd" class="metro-district" />

        <g v-for="l in view.lines" :key="l.ref">
          <polyline
            :points="l.pts.map((p) => p.at.join(',')).join(' ')"
            fill="none" :stroke="l.colour" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"
            opacity="0.92"
          />
        </g>
        <g v-for="l in view.lines" :key="'s' + l.ref">
          <NuxtLink v-for="p in l.pts" :key="p.slug" :to="`/b/${p.slug}`" custom v-slot="{ href, navigate }">
            <a :href="href" :aria-label="p.name" @click="navigate">
              <circle :cx="p.at[0]" :cy="p.at[1]" r="5.5" class="metro-station" :stroke="l.colour" />
              <text :x="p.at[0] + 8" :y="p.at[1] + 3.5" class="metro-label">{{ p.name }}</text>
            </a>
          </NuxtLink>
        </g>
      </svg>
    </div>
    <div v-else class="aspect-[4/3] rounded-soft border border-line bg-raised" />

    <ul class="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      <li v-for="l in lines" :key="l.ref" class="flex items-center gap-2">
        <span class="inline-block h-1.5 w-6 rounded-pill" :style="{ background: l.colour }" aria-hidden="true" />
        {{ l.name }} <span class="text-muted tabular-nums">· {{ t('metro.stations', { n: l.stations.length }) }}</span>
      </li>
    </ul>

    <section v-for="l in lines" :key="'list' + l.ref" class="mt-6">
      <h2 class="mb-2 flex items-center gap-2 font-semibold">
        <span class="inline-block size-3 rounded-full" :style="{ background: l.colour }" aria-hidden="true" />
        {{ l.name }}
      </h2>
      <ol class="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        <li v-for="(s, i) in l.stations" :key="s.slug" class="flex items-baseline gap-2 border-b border-line py-1.5">
          <span class="w-6 text-sm tabular-nums text-muted">{{ i + 1 }}</span>
          <NuxtLink :to="`/b/${s.slug}`" class="hover:text-accent">{{ s.name }}</NuxtLink>
        </li>
      </ol>
    </section>

    <p class="mt-6 text-xs leading-relaxed text-muted">{{ t('metro.note') }}</p>
    <p class="mt-3 text-sm"><NuxtLink to="/yol" class="text-accent hover:underline">{{ t('metro.plan') }} ›</NuxtLink></p>
  </div>
</template>

<style>
.metro-district { fill: var(--raised); stroke: var(--line); stroke-width: 1; }
.metro-station { fill: var(--surface); stroke-width: 3; }
.metro-label { fill: var(--ink); font-size: 10.5px; paint-order: stroke; stroke: var(--surface); stroke-width: 3px; stroke-linejoin: round; }
</style>
