<script setup lang="ts">
/** `/viloyatlar` — the 14 regions of Uzbekistan, with area, population and a link into each. */
import type { UzItem } from '../composables/useUzbekistan'
const { t, locale, ensureExtras } = useI18n()
await ensureExtras()
const { index } = useUzbekistan()
const items = ref<UzItem[]>([])
const districts = ref<UzItem[]>([])
onMounted(async () => {
  const i = await index()
  items.value = (i?.items ?? []).filter((x) => x.t === 'region').sort((a, b) => a.n.localeCompare(b.n, 'uz'))
  districts.value = (i?.items ?? []).filter((x) => x.t === 'district')
})
const nf = new Intl.NumberFormat('en')
const num = (n: number) => nf.format(Math.round(n)).replace(/,/g, ' ')
const label = (r: UzItem) => (locale.value === 'uz' ? r.n : r.en ?? r.n)
const count = (slug: string) => districts.value.filter((d) => d.r === slug).length
const total = computed(() => items.value.reduce((s, r) => s + r.a, 0))
useHead({ title: () => `${t('ouz.regions')} | yalp.uz`, meta: [{ name: 'description', content: () => t('ouz.intro') }] })
</script>

<template>
  <div class="px-4 py-4">
    <nav class="mb-2 flex flex-wrap gap-x-1 text-sm text-muted">
      <NuxtLink to="/" class="hover:text-accent">{{ t('nav.home') }}</NuxtLink><span>›</span><span>{{ t('ouz.regions') }}</span>
    </nav>
    <h1 class="mb-1 text-xl font-bold">{{ t('ouz.regions') }}</h1>
    <p class="mb-4 text-sm text-muted">{{ t('ouz.intro') }}</p>
    <NuxtLink to="/ozbekiston" class="mb-4 inline-flex items-center gap-2 rounded-pill border border-line px-3.5 py-2 text-sm hover:border-accent">
      <Icon3d name="map" :size="20" />{{ t('ouz.title') }} ›
    </NuxtLink>

    <ul class="divide-y divide-line rounded-soft border border-line bg-surface">
      <li v-for="r in items" :key="r.s">
        <NuxtLink :to="`/viloyat/${r.s}`" class="flex items-center gap-3 px-3 py-3 hover:bg-raised">
          <Icon3d name="border" :size="28" />
          <span class="min-w-0 flex-1">
            <span class="block font-medium">{{ label(r) }}</span>
            <span class="block text-xs text-muted tabular-nums">
              {{ t('ouz.area', { n: num(r.a) }) }}<template v-if="count(r.s)"> · {{ t('ouz.districts', { n: count(r.s) }) }}</template>
            </span>
          </span>
          <span v-if="r.p && r.py" class="shrink-0 text-end text-sm tabular-nums">{{ num(r.p) }}<span class="block text-xs text-muted">{{ r.py }}</span></span>
        </NuxtLink>
      </li>
    </ul>
    <p v-if="items.length" class="mt-3 text-xs text-muted tabular-nums">{{ t('ouz.area', { n: num(total) }) }}</p>
    <p class="mt-3 rounded-soft border border-line p-3 text-sm text-muted">{{ t('ouz.turon') }}</p>
    <p class="mt-3 text-xs text-muted">{{ t('ouz.source') }}</p>
  </div>
</template>
