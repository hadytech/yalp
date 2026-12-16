/**
 * The server's clock, for the browser to check its own against.
 *
 * Servers are NTP-synchronised; phones and laptops often are not. The top
 * bar's clock is shown only when the device agrees with this (lib/clock.ts).
 *
 * Never cached: a cached time is a wrong time. Not prerendered either, so
 * on a static host this simply does not exist and the clock stays hidden —
 * a time that could not be verified is not shown.
 */
export default defineEventHandler((event) => {
  setHeader(event, 'cache-control', 'no-store')
  return { now: Date.now() }
})
