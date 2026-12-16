<script setup lang="ts">
/**
 * A district, or all of a city's districts, as an SVG map.
 *
 * No tiles and no map library — see lib/geomap.ts. Every district is a
 * link, so the overview doubles as navigation; the highlighted one is
 * filled. A district with no boundary of its own (Khiva city) is a dot.
 */
import { allPoints, bounds, fit, pathOf, type BoundaryFeature } from '../../lib/geomap'

const props = defineProps<{
  /** The boundaries of the city being drawn. */
  features: BoundaryFeature[]
  /** Slug to highlight, if any. */
  current?: string
  /** Districts with no boundary, drawn as dots. */
  dots?: { slug: string; name: string; lat: number; lng: number }[]
  /** slug → display name, for labels. */
  names: Record<string, string>
  /** Label every district (the overview) or only the highlighted one. */
  labels?: boolean
  label: string
}>()

const { t, ensureExtras } = useI18n()
await ensureExtras()

const view = computed(() => {
  const pts = allPoints(props.features)
  for (const d of props.dots ?? []) pts.push([d.lng, d.lat])
  if (!pts.length) return null
  const proj = fit(bounds(pts), 600, 14)
  return {
    proj,
    shapes: props.features.map((f) => ({
      slug: f.properties.slug,
      d: pathOf(f, proj),
      at: proj.xy(...(f.properties.center as [number, number])),
    })),
    dots: (props.dots ?? []).map((d) => ({ ...d, at: proj.xy(d.lng, d.lat) })),
  }
})

const href = (slug: string) => `/tuman/${slug}`
</script>

<template>
  <figure v-if="view" class="rounded-soft border border-line bg-surface p-2">
    <svg
      :viewBox="view.proj.viewBox"
      class="block h-auto w-full"
      role="img"
      :aria-label="label"
    >
      <!-- Back to front: the others first, the highlighted district on top. -->
      <NuxtLink
        v-for="s in [...view.shapes].sort((a, b) => Number(a.slug === current) - Number(b.slug === current))"
        :key="s.slug"
        :to="href(s.slug)"
        custom
        v-slot="{ href: h, navigate }"
      >
        <a :href="h" :aria-label="names[s.slug]" @click="navigate">
          <path
            :d="s.d"
            fill-rule="evenodd"
            stroke-linejoin="round"
            :class="s.slug === current ? 'district-on' : 'district'"
          />
        </a>
      </NuxtLink>

      <g v-for="d in view.dots" :key="d.slug">
        <a :href="href(d.slug)" :aria-label="names[d.slug]">
          <circle :cx="d.at[0]" :cy="d.at[1]" r="7" :class="d.slug === current ? 'district-on' : 'district'" />
        </a>
      </g>

      <!-- Labels: all of them on the overview, only the current one on a district page. -->
      <template v-for="s in view.shapes" :key="'l' + s.slug">
        <text
          v-if="labels || s.slug === current"
          :x="s.at[0]" :y="s.at[1]"
          text-anchor="middle"
          class="district-label"
          :class="s.slug === current ? 'font-semibold' : ''"
        >{{ names[s.slug] }}</text>
      </template>
      <template v-for="d in view.dots" :key="'ld' + d.slug">
        <text
          v-if="labels || d.slug === current"
          :x="d.at[0]" :y="d.at[1] - 11"
          text-anchor="middle"
          class="district-label"
        >{{ names[d.slug] }}</text>
      </template>
    </svg>
    <figcaption class="sr-only">{{ label }}</figcaption>
  </figure>
  <!-- Reserve the space while the boundaries load, so nothing jumps. -->
  <div v-else class="aspect-[4/3] rounded-soft border border-line bg-raised" :aria-label="t('districts.onMap')" />
</template>

<style>
.district { fill: var(--accent-soft); stroke: var(--line); stroke-width: 1.2; }
.district:hover { fill: color-mix(in srgb, var(--accent) 22%, var(--accent-soft)); stroke: var(--accent); }
.district-on { fill: color-mix(in srgb, var(--accent) 38%, var(--accent-soft)); stroke: var(--accent); stroke-width: 2; }
.district-label { fill: var(--ink); font-size: 13px; paint-order: stroke; stroke: var(--surface); stroke-width: 3px; pointer-events: none; }
</style>
