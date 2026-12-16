/**
 * Is this device's clock telling the truth?
 *
 * The top bar shows the time, but only when it is right. A phone with a
 * wrong clock (a dead battery's reset date, a manual timezone hack, a
 * laptop that never synced) would otherwise display a confident, wrong
 * time on a site people trust for opening hours. So the browser asks the
 * server what time it is, compares, and shows the clock only when the two
 * agree.
 *
 * The comparison is the classic NTP-style one: assume the reply spent half
 * the round trip travelling each way, so the server's "now" belongs to the
 * midpoint of the request. Pure arithmetic, no browser, so every case is a
 * test.
 */

/** How far apart the clocks may be and still count as "equal". */
export const TOLERANCE_MS = 20_000

/**
 * A reply that took longer than this tells us too little: the midpoint
 * assumption is only as good as the path is symmetrical, and on a slow
 * or stalled connection it is not.
 */
export const MAX_RTT_MS = 4_000

export interface Sample {
  /** `Date.now()` on the device just before the request. */
  sentAt: number
  /** `Date.now()` on the device when the reply arrived. */
  receivedAt: number
  /** The server's `Date.now()` when it answered. */
  serverNow: number
}

export const roundTrip = (s: Sample) => s.receivedAt - s.sentAt

/**
 * How wrong the device clock is: positive means the device is AHEAD of
 * the network, negative means behind. In milliseconds.
 */
export function clockError(s: Sample): number {
  const deviceAtMidpoint = s.sentAt + roundTrip(s) / 2
  return deviceAtMidpoint - s.serverNow
}

/** True when the device clock agrees with network time, and we can tell. */
export function isClockTrue(s: Sample, tolerance = TOLERANCE_MS): boolean {
  const rtt = roundTrip(s)
  if (!Number.isFinite(rtt) || rtt < 0 || rtt > MAX_RTT_MS) return false
  if (!Number.isFinite(s.serverNow)) return false
  return Math.abs(clockError(s)) <= tolerance
}

/**
 * The time as the device itself would write it: its own timezone and its
 * owner's 12- or 24-hour habit, minutes only. That is "local time (phone
 * or computer)" — the network is consulted to verify, never to decide
 * which timezone the visitor is in.
 */
export function formatClock(at: Date, locale?: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone }).format(at)
}

/**
 * The same time, split so the AM/PM marker can be set small: on a phone
 * with a 12-hour clock "07:21 AM" at full size crowds its neighbours, and
 * the marker is the least important part. `period` is empty on a 24-hour
 * clock.
 */
export function clockParts(at: Date, locale?: string, timeZone?: string): { time: string; period: string } {
  const parts = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone }).formatToParts(at)
  const period = parts.find((p) => p.type === 'dayPeriod')?.value ?? ''
  const time = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim()
  return { time, period }
}
