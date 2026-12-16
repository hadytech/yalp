import { describe, it, expect } from 'vitest'
import { clockError, isClockTrue, roundTrip, formatClock, TOLERANCE_MS, MAX_RTT_MS, type Sample } from './clock'

/** A request made at `t`, answered `rtt` ms later by a server whose clock reads `serverAt`. */
const sample = (t: number, rtt: number, serverAt: number): Sample => ({ sentAt: t, receivedAt: t + rtt, serverNow: serverAt })

describe('clock error', () => {
  it('a perfect clock reads zero', () => {
    // Sent at 1000, 200ms round trip, so the server answered at the midpoint, 1100.
    expect(clockError(sample(1000, 200, 1100))).toBe(0)
  })
  it('a device ahead of the network is positive', () => {
    expect(clockError(sample(1000, 200, 1100 - 5000))).toBe(5000)
  })
  it('a device behind the network is negative', () => {
    expect(clockError(sample(1000, 200, 1100 + 5000))).toBe(-5000)
  })
  it('measures round trip', () => {
    expect(roundTrip(sample(10, 340, 0))).toBe(340)
  })
  it('half the trip is credited each way, so latency alone does not look like drift', () => {
    // A slow 1.5s trip with a perfectly set clock is still ~zero error.
    expect(Math.abs(clockError(sample(50_000, 1500, 50_000 + 750)))).toBe(0)
  })
})

describe('is the clock true', () => {
  const t = 1_800_000_000_000
  it('exactly right', () => expect(isClockTrue(sample(t, 120, t + 60))).toBe(true))
  it('a few seconds off still counts as equal', () => {
    expect(isClockTrue(sample(t, 120, t + 60 + 4000))).toBe(true)
    expect(isClockTrue(sample(t, 120, t + 60 - 4000))).toBe(true)
  })
  it('right at the tolerance is accepted; just past it is not', () => {
    expect(isClockTrue(sample(t, 0, t + TOLERANCE_MS))).toBe(true)
    expect(isClockTrue(sample(t, 0, t + TOLERANCE_MS + 1))).toBe(false)
    expect(isClockTrue(sample(t, 0, t - TOLERANCE_MS - 1))).toBe(false)
  })
  it('a minute out is not equal, either way', () => {
    expect(isClockTrue(sample(t, 100, t + 50 + 60_000))).toBe(false)
    expect(isClockTrue(sample(t, 100, t + 50 - 60_000))).toBe(false)
  })
  it('an hour out (wrong timezone, dead-battery reset) is far from equal', () => {
    expect(isClockTrue(sample(t, 100, t + 3_600_000))).toBe(false)
    expect(isClockTrue(sample(t, 100, t - 3 * 86_400_000))).toBe(false)
  })
  it('a connection too slow to judge by gives no verdict, so no clock', () => {
    expect(isClockTrue(sample(t, MAX_RTT_MS + 1, t + (MAX_RTT_MS + 1) / 2))).toBe(false)
    expect(isClockTrue(sample(t, MAX_RTT_MS, t + MAX_RTT_MS / 2))).toBe(true)
  })
  it('garbage never counts as true', () => {
    expect(isClockTrue({ sentAt: t, receivedAt: t - 5, serverNow: t })).toBe(false)     // time ran backwards
    expect(isClockTrue({ sentAt: t, receivedAt: t + 10, serverNow: NaN })).toBe(false)
    expect(isClockTrue({ sentAt: NaN, receivedAt: t, serverNow: t })).toBe(false)
  })
  it('the tolerance can be tightened', () => {
    expect(isClockTrue(sample(t, 0, t + 5000), 1000)).toBe(false)
  })
})

describe('formatClock', () => {
  const at = new Date('2026-12-16T02:42:00Z') // 07:42 in Tashkent
  it('writes hours and minutes in the device timezone', () => {
    expect(formatClock(at, 'en-GB', 'Asia/Tashkent')).toBe('07:42')
    expect(formatClock(at, 'en-GB', 'UTC')).toBe('02:42')
  })
  it('keeps the leading zero, so the width does not jump', () => {
    expect(formatClock(new Date('2026-12-16T00:05:00Z'), 'en-GB', 'UTC')).toBe('00:05')
  })
  it('honours a 12-hour device', () => {
    expect(formatClock(at, 'en-US', 'Asia/Tashkent')).toMatch(/^07:42\s?AM$/)
  })
  it('no seconds: the minute is the unit', () => {
    expect(formatClock(at, 'en-GB', 'UTC')).not.toMatch(/:\d\d:\d\d/)
  })
})

import { clockParts } from './clock'

describe('clockParts', () => {
  const at = new Date('2026-12-16T14:05:00Z')
  it('a 24-hour clock has no period', () => {
    expect(clockParts(at, 'en-GB', 'UTC')).toEqual({ time: '14:05', period: '' })
  })
  it('a 12-hour clock splits the marker off', () => {
    const p = clockParts(at, 'en-US', 'UTC')
    expect(p.time).toBe('02:05')
    expect(p.period).toBe('PM')
  })
  it('joined back together it says what formatClock says', () => {
    for (const loc of ['en-GB', 'en-US', 'uz', 'ar']) {
      const p = clockParts(at, loc, 'UTC')
      expect(`${p.time} ${p.period}`.trim().replace(/\s+/g, ' '), loc).toBe(formatClock(at, loc, 'UTC').replace(/\s+/g, ' ').trim())
    }
  })
})
