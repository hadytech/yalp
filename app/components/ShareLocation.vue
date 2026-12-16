<script setup lang="ts">
/**
 * The "share this spot" panel: where it is, how to send it, and what is near.
 *
 * Everything is derived from the point itself — the link carries the
 * coordinates, nothing is stored on a server — so a shared spot is exactly
 * as private as the message it travels in.
 */
import { formatCoords, shareLinks, inUzbekistan, type Point } from '../../lib/geoshare'
import { whereIs, type Where } from '../../lib/geolookup'
import { km } from '../../lib/eta'
import type { PlacePoint } from '../../lib/mapgroups'

const props = defineProps<{ point: Point; label?: string }>()
const { t, ensureExtras, name, locale } = useI18n()
await ensureExtras()
const asset = useAssetUrl()
const { boundaries } = useUzbekistan()
const origin = useRuntimeConfig().public.siteUrl as string

const links = computed(() => shareLinks(props.point, { origin, label: props.label }))
const coords = computed(() => formatCoords(props.point))
const copied = ref('')
const canShare = ref(false)
onMounted(() => { canShare.value = typeof navigator !== 'undefined' && 'share' in navigator })

async function copy(text: string, what: string) {
  try { await navigator.clipboard.writeText(text) } catch {
    // Old browsers and insecure contexts: fall back to a hidden textarea.
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove()
  }
  copied.value = what
  setTimeout(() => { if (copied.value === what) copied.value = '' }, 1800)
}
async function share() {
  try { await navigator.share({ title: props.label ?? t('loc.here'), text: `${props.label ?? coords.value} — yalp.uz`, url: links.value.yalp }) } catch { /* cancelled */ }
}

// Where in the country it is (the boundaries load on demand), and what is listed nearby.
const where = ref<Where>({})
const near = ref<{ s: string; n: string; d: number }[]>([])
const outside = computed(() => !inUzbekistan(props.point))
/** Whether the nearby search has run: before that, say nothing rather than "nothing near". */
const settled = ref(false)
watchEffect(async () => {
  const p = props.point
  if (!import.meta.client) return
  const b = await boundaries()
  where.value = b ? whereIs(p, b.regions, b.districts) : {}
  const city = p.lat > 40.9 && p.lat < 42.3 && p.lng < 61.7 ? 'xorazm' : 'toshkent'
  const pts = await $fetch<PlacePoint[]>(asset(`geo/places-${city}.json`)).catch(() => [] as PlacePoint[])
  settled.value = true
  near.value = pts.map((x) => ({ s: x.s, n: x.n, d: km(p, { lat: x.la, lng: x.lo }) })).filter((x) => x.d <= 1.5).sort((a, b2) => a.d - b2.d).slice(0, 5)
})
const place = computed(() => {
  const w = where.value
  const pick = (x?: { n: string; en?: string }) => (x ? (locale.value === 'uz' ? x.n : x.en ?? x.n) : '')
  return [pick(w.district), pick(w.region)].filter(Boolean).join(', ')
})
const dist = (d: number) => (d < 1 ? `${Math.round(d * 10) * 100} m` : `${d.toFixed(1)} km`)
void name
</script>

<template>
  <section class="rounded-soft border border-line bg-surface p-3 text-sm shadow-lg">
    <div class="flex items-start gap-2">
      <Icon3d name="pin" :size="30" />
      <div class="min-w-0 flex-1">
        <p class="font-semibold">{{ label || t('loc.here') }}</p>
        <p class="tabular-nums text-muted">{{ coords }}</p>
        <!-- The line is always there, so the answer arriving does not move what is below. -->
        <p class="mt-0.5 min-h-6" :class="outside ? 'text-muted' : ''">{{ outside ? t('loc.outside') : place }}</p>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap gap-2">
      <button v-if="canShare" type="button" class="inline-flex items-center gap-1.5 rounded-pill bg-accent px-3.5 py-2 font-semibold text-accent-ink" @click="share">
        <Icon3d name="share" :size="18" />{{ t('loc.share') }}
      </button>
      <button type="button" class="inline-flex items-center gap-1.5 rounded-pill border border-line px-3.5 py-2 hover:border-accent" @click="copy(links.yalp, 'link')">
        <Icon3d name="link" :size="18" />{{ copied === 'link' ? t('loc.copied') : t('loc.copyLink') }}
      </button>
      <button type="button" class="rounded-pill border border-line px-3.5 py-2 hover:border-accent" @click="copy(coords, 'coords')">
        {{ copied === 'coords' ? t('loc.copied') : t('loc.copyCoords') }}
      </button>
    </div>

    <p class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
      <span>{{ t('loc.openIn') }}:</span>
      <a :href="links.google" target="_blank" rel="noopener" class="text-accent hover:underline">Google</a>
      <a :href="links.yandex" target="_blank" rel="noopener" class="text-accent hover:underline">Yandex</a>
      <a :href="links.osm" target="_blank" rel="noopener" class="text-accent hover:underline">OpenStreetMap</a>
      <a :href="links.geo" class="text-accent hover:underline">geo:</a>
    </p>

    <NuxtLink :to="{ path: '/masofa', query: { to: `${props.point.lat.toFixed(5)},${props.point.lng.toFixed(5)}` } }" class="mt-3 inline-flex items-center gap-1.5 text-accent hover:underline">
      <Icon3d name="car" :size="18" />{{ t('loc.directions') }} ›
    </NuxtLink>

    <!-- Room for five rows from the start: the list fills in after the page has loaded, and must not push the page down. -->
    <div class="mt-3 min-h-[9.5rem] border-t border-line pt-2">
      <p class="font-medium">{{ t('loc.near') }}</p>
      <ul v-if="near.length" class="mt-1 space-y-0.5">
        <li v-for="x in near" :key="x.s" class="flex justify-between gap-3">
          <NuxtLink :to="`/b/${x.s}`" class="truncate hover:text-accent">{{ x.n }}</NuxtLink>
          <span class="shrink-0 tabular-nums text-muted">{{ dist(x.d) }}</span>
        </li>
      </ul>
      <p v-else-if="settled" class="text-muted">{{ t('loc.noneNear') }}</p>
    </div>
  </section>
</template>
