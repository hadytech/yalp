<script setup lang="ts">
/**
 * Choose a place by typing its name — any listing, any metro station.
 * Uses the same prebuilt search index as the search page, loaded on the
 * first keystroke so a visitor who never types never pays for it.
 */
import type { IndexedBusiness } from '../../lib/search'

export interface Picked { id: string; name: string; lat: number; lng: number; city: string }

const props = defineProps<{
  label: string
  modelValue: Picked | null
  /** Offer a "use my location" button (for the start of a trip). */
  locate?: boolean
  /** Also match regions and districts of Uzbekistan, and accept pasted coordinates or map links. */
  country?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [Picked | null] }>()

const { t, ensureExtras } = useI18n()
await ensureExtras()
const { load } = useSearchIndex()
const q = ref('')
interface Row { key: string; id: string; name: string; sub: string; lat: number; lng: number; city: string }
const hits = ref<Row[]>([])
const { index: uzIndex } = useUzbekistan()
const open = ref(false)
const locating = ref(false)
const err = ref('')
const id = useId()

watch(q, async (v) => {
  if (props.modelValue && v === props.modelValue.name) return
  const term = v.trim()
  if (term.length < 2 && !(props.country && /\d/.test(term))) { hits.value = []; return }
  const rows: Row[] = []
  if (props.country) {
    // These are only needed once somebody types here, not when the page loads.
    const [{ parseLocation, formatCoords }, { nameKey }, { CITIES }] = await Promise.all([import('../../lib/geoshare'), import('../../lib/translit'), import('../../lib/eta')])
    // Coordinates or a map link, first: it is an exact answer.
    const loc = parseLocation(term)
    if (loc.ok) rows.push({ key: 'loc', id: '', name: formatCoords(loc.point), sub: t('loc.here'), lat: loc.point.lat, lng: loc.point.lng, city: '' })
    // Regions and districts of the country, by loose name.
    const want = nameKey(term)
    if (want.length >= 2) {
      const idx = await uzIndex()
      const names = new Map((idx?.items ?? []).filter((i) => i.t === 'region').map((r) => [r.s, r.n]))
      for (const i of idx?.items ?? []) {
        if (rows.length >= 4) break
        if (nameKey(i.n).includes(want) || (i.en && nameKey(i.en).includes(want)) || (i.alt && nameKey(i.alt).includes(want))) {
          // A region is reached by its capital, not by the middle of its outline (which can be desert).
          const cap = i.t === 'region' ? CITIES.find((c) => c.id === idx?.capitals[i.s]) : undefined
          rows.push({ key: i.s, id: i.s, name: i.n, sub: i.t === 'district' ? names.get(i.r ?? '') ?? '' : cap?.name ?? '', lat: cap?.lat ?? i.c[1], lng: cap?.lng ?? i.c[0], city: '' })
        }
      }
    }
  }
  if (term.length >= 2) {
    const index = await load()
    for (const h of (index.search(term) as never as (IndexedBusiness & { id: string })[]).slice(0, 7 - rows.length)) {
      rows.push({ key: h.id, id: h.id, name: h.name, sub: h.district, lat: h.lat, lng: h.lng, city: h.city })
    }
  }
  hits.value = rows
  open.value = rows.length > 0
})
watch(() => props.modelValue, (p) => { if (p) q.value = p.name; else if (!locating.value) q.value = '' }, { immediate: true })

function choose(h: Row) {
  emit('update:modelValue', { id: h.id, name: h.name, lat: h.lat, lng: h.lng, city: h.city })
  q.value = h.name
  open.value = false
}

function useMyLocation() {
  if (!navigator.geolocation) { err.value = t('find.noGeo'); return }
  locating.value = true
  err.value = ''
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      locating.value = false
      emit('update:modelValue', { id: '', name: t('yol.myLocation'), lat: pos.coords.latitude, lng: pos.coords.longitude, city: '' })
      q.value = t('yol.myLocation')
    },
    (e) => { locating.value = false; err.value = e.code === e.PERMISSION_DENIED ? t('find.denied') : t('find.noFix') },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
  )
}
</script>

<template>
  <div class="relative">
    <label :for="id" class="mb-1 block text-sm text-muted">{{ label }}</label>
    <div class="flex gap-2">
      <input
        :id="id"
        v-model="q"
        type="search"
        autocomplete="off"
        :placeholder="t('yol.pick')"
        class="w-full rounded-soft border border-line bg-transparent px-3 py-2.5"
        @focus="open = hits.length > 0"
        @input="emit('update:modelValue', null)"
      >
      <button
        v-if="locate"
        type="button"
        class="shrink-0 rounded-soft border border-line px-3 text-sm hover:border-accent disabled:opacity-60"
        :disabled="locating"
        :title="t('yol.useMy')"
        @click="useMyLocation"
      ><template v-if="locating">{{ t('yol.locating') }}</template><Icon3d v-else name="pin" :size="22" /></button>
    </div>
    <p v-if="err" class="mt-1 text-xs text-muted">{{ err }}</p>

    <ul v-if="open && hits.length && !modelValue" class="absolute z-30 mt-1 w-full overflow-hidden rounded-soft border border-line bg-surface shadow-lg">
      <li v-for="h in hits" :key="h.key">
        <button type="button" class="flex w-full items-baseline gap-2 px-3 py-2.5 text-start text-sm hover:bg-raised" @click="choose(h)">
          <span class="font-medium">{{ h.name }}</span>
          <span class="truncate text-xs text-muted">{{ h.sub }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
