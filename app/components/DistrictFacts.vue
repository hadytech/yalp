<script setup lang="ts">
/**
 * What is known about a district: how many people live there, and how big
 * it is — each with its source year, or an honest "no figure" where no
 * source has one. Nothing here is estimated or carried forward.
 */
const props = defineProps<{
  district: { name: string; population?: number; populationYear?: number; areaKm2?: number }
}>()
const { t, ensureExtras, locale } = useI18n()
await ensureExtras()

const nf = computed(() => new Intl.NumberFormat(locale.value === 'ar' ? 'ar' : locale.value === 'en' ? 'en' : 'uz'))
const km2 = computed(() => props.district.areaKm2 !== undefined
  ? t('districts.km2', { n: nf.value.format(props.district.areaKm2) }) : null)
</script>

<template>
  <dl class="grid grid-cols-2 gap-3 text-sm">
    <div class="rounded-soft border border-line bg-surface p-3">
      <dt class="text-muted">{{ t('districts.population') }}</dt>
      <dd v-if="district.population" class="mt-0.5 text-lg font-semibold tabular-nums">
        {{ nf.format(district.population) }}
        <span class="block text-xs font-normal text-muted">{{ t('districts.asOf', { year: district.populationYear! }) }}</span>
      </dd>
      <dd v-else class="mt-0.5 text-muted">{{ t('districts.noPopulation') }}</dd>
    </div>
    <div class="rounded-soft border border-line bg-surface p-3">
      <dt class="text-muted">{{ t('districts.area') }}</dt>
      <dd v-if="km2" class="mt-0.5 text-lg font-semibold tabular-nums">{{ km2 }}</dd>
      <dd v-else class="mt-0.5 text-muted">—</dd>
    </div>
  </dl>
</template>
