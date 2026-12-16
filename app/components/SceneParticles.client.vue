<script setup lang="ts">
/**
 * Paints the weather that moves: rain, snow, dust, wind-blown leaves,
 * petals and seeds, wind lines, and stars. The motion itself is
 * lib/particles.ts; this only owns a <canvas> and draws what it is given.
 *
 * Cheap on purpose:
 *   - one requestAnimationFrame loop, capped at 30fps on a phone
 *   - device pixel ratio capped at 1.5
 *   - at most 320 particles (lib/particles.ts), however big the screen
 *   - stops entirely while the tab is hidden
 *   - nothing animates under prefers-reduced-motion or Save-Data: a single
 *     still frame is drawn instead, so the sky is not blank
 */
import { populate, step, twinkle, type Particle } from '../../lib/particles'
import type { Scene } from '../../lib/scene'

const props = defineProps<{ scene: Scene }>()
const canvas = ref<HTMLCanvasElement | null>(null)

let ctx: CanvasRenderingContext2D | null = null
let ps: Particle[] = []
let w = 0
let h = 0
let raf = 0
let last = 0
let clock = 0
let still = false

const LEAF = ['#C2571A', '#D98E04', '#8F2D2D', '#A9741B']
const PETAL = ['#F7C6D9', '#FFFFFF', '#F3A8C2']

/** What changes the particle plan. Cloud cover only matters at its threshold. */
const signature = computed(() => {
  const s = props.scene
  return [s.id, s.rain, s.snow, s.wind, s.dust, s.fog, s.clouds < 0.55, s.night, s.known].join('|')
})

function rebuild() {
  ps = populate(props.scene, w, h, Math.random)
  if (still) paint()
}

function resize() {
  const c = canvas.value
  if (!c) return
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  w = window.innerWidth
  h = window.innerHeight
  c.width = Math.round(w * dpr)
  c.height = Math.round(h * dpr)
  c.style.width = `${w}px`
  c.style.height = `${h}px`
  ctx = c.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  rebuild()
}

function paint() {
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)
  const night = props.scene.night
  for (const p of ps) {
    switch (p.kind) {
    case 'rain': {
      const len = Math.hypot(p.vx, p.vy) || 1
      ctx.strokeStyle = night ? `rgba(190,215,255,${p.alpha})` : `rgba(40,80,140,${p.alpha})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(p.x - (p.vx / len) * p.r, p.y - (p.vy / len) * p.r)
      ctx.stroke()
      break
    }
    case 'snow':
      // On a light sky a pure white flake vanishes, so day flakes get a
      // faint blue halo behind them.
      if (!night) {
        ctx.fillStyle = `rgba(110,140,185,${p.alpha * 0.3})`
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 1.3, 0, 6.283); ctx.fill()
      }
      ctx.fillStyle = `rgba(255,255,255,${p.alpha})`
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill()
      break
    case 'dust':
      ctx.fillStyle = night ? `rgba(196,164,112,${p.alpha})` : `rgba(150,112,58,${p.alpha})`
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill()
      break
    case 'leaf':
    case 'petal': {
      const palette = p.kind === 'leaf' ? LEAF : PETAL
      ctx.fillStyle = palette[Math.floor(p.rot * 10) % palette.length]!
      ctx.globalAlpha = p.alpha
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.55, p.rot, 0, 6.283)
      ctx.fill()
      ctx.globalAlpha = 1
      break
    }
    case 'seed':
      ctx.fillStyle = night ? `rgba(235,225,175,${p.alpha})` : `rgba(190,170,100,${p.alpha})`
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill()
      break
    case 'streak':
      ctx.strokeStyle = night ? `rgba(200,215,235,${p.alpha})` : `rgba(60,80,100,${p.alpha})`
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.r, p.y); ctx.stroke()
      break
    case 'star':
      ctx.fillStyle = `rgba(255,255,255,${twinkle(p, clock)})`
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill()
      break
    }
  }
}

function frame(now: number) {
  raf = requestAnimationFrame(frame)
  // A phone does not need 60 fps of falling snow.
  if (w < 700 && now - last < 32) return
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
  last = now
  clock += dt
  step(ps, dt, w, h, clock, Math.random)
  paint()
}

const start = () => { if (!raf && !still) { last = performance.now(); raf = requestAnimationFrame(frame) } }
const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0 } }
const onVisibility = () => (document.hidden ? stop() : start())

onMounted(() => {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || nav.connection?.saveData === true
  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', onVisibility)
  if (still) paint()
  else start()
})

onBeforeUnmount(() => {
  stop()
  window.removeEventListener('resize', resize)
  document.removeEventListener('visibilitychange', onVisibility)
})

watch(signature, () => { if (ctx) rebuild() })
</script>

<template>
  <canvas ref="canvas" class="scene-particles" aria-hidden="true" />
</template>
