<script setup lang="ts">
/**
 * The sun or moon, clouds, fog, haze and lightning — all CSS, all behind
 * the page (the sky gradient itself is in app.vue, in the server HTML).
 *
 * Purely decorative, so it is hidden from assistive technology and takes
 * no pointer events.
 */
const { scene } = useScene()


/** Sun and moon only show through a sky that lets them through. */
const open = computed(() =>
  scene.value.clouds < 0.7 && scene.value.rain === 0 && scene.value.snow === 0
  && !scene.value.fog && !scene.value.dust)

const bodyOpacity = computed(() => Math.max(0, 1 - scene.value.clouds * 1.1))

/**
 * Cloud positions are fixed per slot, not random, so server and client
 * agree and nothing jumps when the count changes. Each cloud has its own
 * height, size, speed and head start.
 */
const SLOTS = [
  { top: 8, scale: 1.0, speed: 120, delay: -10 },
  { top: 20, scale: 1.4, speed: 170, delay: -90 },
  { top: 4, scale: 0.8, speed: 100, delay: -55 },
  { top: 30, scale: 1.2, speed: 150, delay: -30 },
  { top: 14, scale: 1.7, speed: 210, delay: -140 },
  { top: 38, scale: 0.9, speed: 130, delay: -75 },
]
const clouds = computed(() => {
  const n = Math.round(scene.value.clouds * SLOTS.length + (scene.value.clouds > 0.05 ? 0.4 : 0))
  const heavy = scene.value.rain > 0 || scene.value.snow > 0 || scene.value.thunder
  return SLOTS.slice(0, Math.min(SLOTS.length, n)).map((s, i) => ({
    key: i,
    style: {
      top: `${s.top}vh`,
      transform: `scale(${s.scale})`,
      animationDuration: `${s.speed}s`,
      animationDelay: `${s.delay}s`,
      opacity: heavy ? 0.95 : 0.55 + scene.value.clouds * 0.4,
      '--rest': `${10 + i * 14}vw`,
    },
  }))
})
</script>

<template>
  <!-- Rendered inside the page's own `.scene` container (app.vue), which
       also holds the sky gradient: that part is pure CSS and is in the
       server HTML, so only this part has to wait. -->
  <div v-if="open && !scene.night" class="scene-sun" :style="{ opacity: bodyOpacity }" />
  <div v-if="open && scene.night" class="scene-moon" :style="{ opacity: bodyOpacity }" />
  <div v-for="c in clouds" :key="c.key" class="scene-cloud" :style="c.style" />
  <div v-if="scene.fog" class="scene-fog" />
  <div v-if="scene.dust" class="scene-haze" />
  <div v-if="scene.thunder" class="scene-flash" />
</template>
