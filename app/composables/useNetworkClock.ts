import type { Sample } from '../../lib/clock'

// The arithmetic is a separate chunk: it is needed a moment after the page
// is up, never for the first paint, so it should not weigh on the first load.
type ClockLib = typeof import('../../lib/clock')
let lib: ClockLib | null = null
const loadLib = async () => (lib ??= await import('../../lib/clock'))

const RECHECK_MS = 10 * 60_000

/**
 * The time for the top bar — but only a verified one.
 *
 * Asks `/api/time` how far the device clock is from the server's and
 * exposes the time ONLY while the two agree (lib/clock.ts). If the check
 * has not finished, failed, or found a wrong clock, `text` is empty and
 * nothing is shown: an unverified time is worse than none. Re-checked every
 * ten minutes and whenever the tab comes back, because a clock can be
 * corrected — or knocked out — while the page is open.
 *
 * Call `start()` once, from the app shell.
 */
export function useNetworkClock() {
  const trusted = useState<boolean>('clock-trusted', () => false)
  const text = useState<string>('clock-text', () => '')
  const period = useState<string>('clock-period', () => '')
  const iso = useState<string>('clock-iso', () => '')

  async function verify() {
    try {
      const sentAt = Date.now()
      const r = await $fetch<{ now: number }>('/api/time', { cache: 'no-store' })
      const sample: Sample = { sentAt, receivedAt: Date.now(), serverNow: r.now }
      trusted.value = (await loadLib()).isClockTrue(sample)
    } catch {
      // No network, or a static host with no /api/time: unverifiable, so hidden.
      trusted.value = false
    }
    if (!trusted.value) { text.value = ''; period.value = ''; iso.value = '' } else tick()
  }

  function tick() {
    if (!trusted.value || !lib) return
    const now = new Date()
    const next = lib!.clockParts(now)
    if (next.time !== text.value || next.period !== period.value) {
      text.value = next.time
      period.value = next.period
      iso.value = now.toISOString()
    }
  }

  let started = false
  function start() {
    if (started) return
    started = true
    void verify()
    const check = window.setInterval(() => { if (!document.hidden) void verify() }, RECHECK_MS)
    // The minute changes once a minute, but the device decides when; a
    // one-second look is cheap and never more than a second late.
    const clock = window.setInterval(tick, 1000)
    const onVisible = () => { if (!document.hidden) void verify() }
    document.addEventListener('visibilitychange', onVisible)
    onBeforeUnmount(() => {
      window.clearInterval(check)
      window.clearInterval(clock)
      document.removeEventListener('visibilitychange', onVisible)
    })
  }

  return { trusted, text, period, iso, start }
}
