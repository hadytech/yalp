/**
 * The things that fall, drift and blow across the page.
 *
 * This is only the simulation — counts, positions, motion. It knows
 * nothing about canvases, so every rule here can be tested. The component
 * that owns the <canvas> asks for a plan, steps the particles each frame
 * and paints them.
 *
 *   rain    straight-ish streaks, slanted by wind
 *   snow    small flakes that sway as they fall
 *   dust    tan specks carried sideways
 *   leaf    autumn  ┐
 *   petal   spring  ├ what a windy day carries, by season
 *   seed    summer  ┘
 *   streak  thin horizontal wind lines
 *   star    fixed points that twinkle, on clear nights
 */
import type { Scene } from './scene'

export type Kind = 'rain' | 'snow' | 'dust' | 'leaf' | 'petal' | 'seed' | 'streak' | 'star'

export interface Particle {
  kind: Kind
  x: number
  y: number
  vx: number
  vy: number
  /** Radius, or half-length for a streak. */
  r: number
  /** 0–1 */
  alpha: number
  phase: number
  rot: number
  vr: number
}

export type Rand = () => number

/** Wind as pixels per second pushing things to the right. */
export const WIND_PX = { calm: 0, breezy: 38, windy: 110 } as const

/** Hard ceiling. A page that animates 2,000 specks is a heater, not a weather report. */
export const MAX_PARTICLES = 320

/** Bigger screens get more, but not proportionally: density, not a flood. */
const sizeFactor = (w: number, h: number) => Math.min(1, (w * h) / (1280 * 800))

/** How many of each kind this weather wants on a screen this size. */
/** How much of a real snowfall a clear winter sky gets as mood. */
export const WINTER_MOOD = 0.3

export function planCounts(scene: Scene, w: number, h: number): Partial<Record<Kind, number>> {
  const k = sizeFactor(w, h)
  const plan: Partial<Record<Kind, number>> = {}
  const calmSky = scene.rain === 0 && scene.snow === 0 && !scene.fog

  if (scene.rain > 0) plan.rain = Math.round(scene.rain * (80 + 160 * k))
  if (scene.snow > 0) plan.snow = Math.round(scene.snow * (60 + 140 * k))
  if (scene.dust) plan.dust = Math.round(40 + 70 * k)

  // Winter mood: even a clear winter sky has a light, slow snowfall, so the season is felt and not only read.
  // Real precipitation (above) replaces it; fog and rain keep their own look.
  if (scene.season === 'winter' && calmSky) plan.snow = Math.round(WINTER_MOOD * (60 + 140 * k))

  if (scene.wind === 'windy') plan.streak = Math.round(14 + 14 * k)
  if (scene.wind !== 'calm' && calmSky) {
    const n = Math.round((scene.wind === 'windy' ? 30 : 10) + (scene.wind === 'windy' ? 30 : 14) * k)
    if (scene.season === 'autumn') plan.leaf = n
    else if (scene.season === 'spring') plan.petal = n
    else if (scene.season === 'summer') plan.seed = n
  }

  // Stars need a clear, calm, dark sky.
  if (scene.night && scene.clouds < 0.55 && calmSky && !scene.dust) plan.star = Math.round(50 + 70 * k)

  // Respect the ceiling by scaling everything down together.
  const total = Object.values(plan).reduce((a, b) => a + (b ?? 0), 0)
  if (total > MAX_PARTICLES) {
    for (const key of Object.keys(plan) as Kind[]) plan[key] = Math.floor(plan[key]! * MAX_PARTICLES / total)
  }
  return plan
}

export function spawn(kind: Kind, w: number, h: number, scene: Scene, rand: Rand, anywhere = true): Particle {
  const wind = WIND_PX[scene.wind]
  const x = rand() * w
  const y = anywhere ? rand() * h : -10 - rand() * 40
  const base: Particle = { kind, x, y, vx: 0, vy: 0, r: 1, alpha: 1, phase: rand() * Math.PI * 2, rot: rand() * Math.PI * 2, vr: 0 }

  switch (kind) {
  case 'rain':
    return { ...base, vy: 620 + rand() * 300, vx: wind * 0.55, r: 6 + rand() * 9 + scene.rain * 4, alpha: 0.25 + rand() * 0.25 }
  case 'snow':
    return { ...base, vy: 28 + rand() * 42, vx: wind * 0.45, r: 1 + rand() * 2.2, alpha: 0.55 + rand() * 0.4 }
  case 'dust':
    return { ...base, vy: -4 + rand() * 12, vx: 26 + wind * 0.9 + rand() * 30, r: 0.8 + rand() * 1.8, alpha: 0.2 + rand() * 0.3 }
  case 'leaf':
  case 'petal':
  case 'seed':
    return {
      ...base, vy: 16 + rand() * 34, vx: wind * (1 + rand() * 0.7),
      r: kind === 'seed' ? 1.2 + rand() * 1.2 : 3 + rand() * 3, alpha: 0.7 + rand() * 0.3, vr: (rand() - 0.5) * 3,
    }
  case 'streak':
    return { ...base, y: rand() * h, vx: 360 + rand() * 280, r: 18 + rand() * 34, alpha: 0.08 + rand() * 0.1 }
  case 'star':
    // Stars sit in the upper two thirds and never move.
    return { ...base, y: rand() * h * 0.66, r: 0.5 + rand() * 1.1, alpha: 0.4 + rand() * 0.6 }
  }
}

/** A fresh set of particles for this weather. */
export function populate(scene: Scene, w: number, h: number, rand: Rand): Particle[] {
  const out: Particle[] = []
  for (const [kind, n] of Object.entries(planCounts(scene, w, h)) as [Kind, number][]) {
    for (let i = 0; i < n; i++) out.push(spawn(kind, w, h, scene, rand))
  }
  return out
}

/**
 * Move everything on by `dt` seconds. Particles that leave the screen
 * come back in at the opposite edge rather than being destroyed and
 * recreated, so the count is constant and nothing allocates per frame.
 */
export function step(ps: Particle[], dt: number, w: number, h: number, t: number, rand: Rand): void {
  for (const p of ps) {
    if (p.kind === 'star') continue
    p.phase += dt * (p.kind === 'snow' ? 1.4 : 2)
    p.rot += p.vr * dt

    let vx = p.vx
    // Snow, petals and leaves do not fall straight.
    if (p.kind === 'snow') vx += Math.sin(p.phase) * 16
    else if (p.kind === 'leaf' || p.kind === 'petal' || p.kind === 'seed') vx += Math.sin(p.phase) * 30
    const vy = p.kind === 'leaf' || p.kind === 'petal' ? p.vy + Math.cos(p.phase) * 18 : p.vy

    p.x += vx * dt
    p.y += vy * dt

    const pad = p.kind === 'streak' ? p.r : 24
    if (p.y > h + pad) { p.y = -pad; p.x = rand() * w }
    else if (p.y < -pad - 40) { p.y = h + pad }
    if (p.x > w + pad) { p.x = -pad; if (p.kind === 'streak') p.y = rand() * h }
    else if (p.x < -pad) p.x = w + pad
  }
  void t
}

/** A star's brightness at time `t` seconds: a slow, uneven twinkle. */
export function twinkle(p: Particle, t: number): number {
  return Math.max(0.15, p.alpha * (0.65 + 0.35 * Math.sin(t * 1.6 + p.phase * 3)))
}
