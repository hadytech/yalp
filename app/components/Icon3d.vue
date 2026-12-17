<script setup lang="ts">
/**
 * A 3D icon, from public/icons3d (scripts/vendor-icons.ts).
 *
 * Takes either one of our icon keys ("bus", "mosque") or the emoji the data
 * and the weather code already use, and shows the 3D picture for it. An
 * emoji with no 3D counterpart is shown as the emoji, so nothing goes blank.
 */
const props = withDefaults(defineProps<{ name: string; size?: number }>(), { size: 24 })
const asset = useAssetUrl()

const EMOJI: Record<string, string> = {
  '🍽': 'food', '💇': 'beauty', '🩺': 'health', '🎓': 'university', '🛒': 'market', '🕌': 'sights', '🚇': 'subway', '🏦': 'bank',
  '🚗': 'car', '🏨': 'hotel', '🏢': 'office', '⚽': 'sport', '📍': 'pin', '🚌': 'bus', '🚶': 'walk', '🔁': 'swap',
  '☀': 'sun', '🌙': 'moon', '⛈': 'storm', '❄': 'snow', '🌧': 'rain', '🌪': 'tornado', '🌫': 'fog', '💨': 'wind', '☁': 'cloud', '🌤': 'partly',
}
const KEYS = new Set(Object.values(EMOJI).concat(['minibus', 'trolleybus', 'ebus', 'train', 'plane', 'mosque', 'school', 'kindergarten', 'college', 'chain', 'coffee', 'library', 'bookshop', 'transport', 'shop', 'fuel', 'other', 'layers', 'map', 'list', 'search', 'plus', 'user', 'mountain', 'water', 'border', 'link', 'satellite', 'bike', 'hill', 'falls', 'lake', 'river', 'share', 'car', 'bus', 'train', 'plane', 'walk']))
const key = computed(() => {
  const n = props.name.replace(/️/g, '')
  return EMOJI[n] ?? (KEYS.has(n) ? n : null)
})
</script>

<template>
  <img
    v-if="key"
    :src="asset(`icons3d/${key}.webp`)"
    alt=""
    :width="size"
    :height="size"
    loading="lazy"
    decoding="async"
    fetchpriority="low"
    class="inline-block shrink-0 align-[-0.25em] drop-shadow-sm"
    :style="{ width: size + 'px', height: size + 'px' }"
  >
  <span v-else aria-hidden="true">{{ name }}</span>
</template>
