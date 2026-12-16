import { dailyKey, ipSecret, tashkentDayStart } from '../../lib/privacy'

export { tashkentDayStart }

/**
 * The caller's address, as far as it can be known behind a proxy.
 *
 * `x-forwarded-for` is a list the proxy appends to, so the leftmost entry
 * is the client — and is also the only part a client can forge. That is
 * acceptable for throttling; it would not be acceptable as an
 * authorisation signal, and it is not used as one.
 *
 * This value never leaves this module. It goes straight into `ipKey` and
 * is not logged, returned or stored.
 */
function clientAddress(event: Parameters<typeof getRequestHeader>[0]): string {
  const forwarded = getRequestHeader(event, 'x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]!.trim()
  return getRequestHeader(event, 'x-real-ip')
    || event.node?.req?.socket?.remoteAddress
    || 'unknown'
}

/**
 * A pseudonym for the caller's network, good for one day.
 *
 * This is the only form in which a request's origin is ever written down.
 * See lib/privacy.ts for why it rotates and what a stolen database dump
 * gets out of it.
 */
export function ipKey(
  event: Parameters<typeof getRequestHeader>[0],
  now: Date = new Date(),
): string {
  return dailyKey(ipSecret(), clientAddress(event), now)
}

/**
 * Who to count a request against, or null when nobody can be told apart.
 *
 * Null for a request with no address at all (the build's own internal
 * requests while prerendering) and for a genuine loopback connection with no
 * proxy header (a developer's machine, the CI browser tests): counting those
 * would put every such request in one bucket. A forged `x-forwarded-for` of
 * 127.0.0.1 does not get this exemption — it is only given when there is no
 * forwarding header at all, which behind the real proxy never happens.
 */
export function limiterKey(event: Parameters<typeof getRequestHeader>[0]): string | null {
  const forwarded = getRequestHeader(event, 'x-forwarded-for') || getRequestHeader(event, 'x-real-ip')
  const direct = event.node?.req?.socket?.remoteAddress
  if (!forwarded) {
    if (!direct) return null
    if (/^(127\.|::1$|::ffff:127\.)/.test(direct)) return null
  }
  return ipKey(event)
}
