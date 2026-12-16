import type { Network, Route, Mode } from '../../lib/transit'

interface Raw {
  fetchedAt: string | null
  stops: [number, number, string][]
  routes: { m: 's' | 'b'; r: string; f: string; t: string; c?: string; s: number[] }[]
}

/** The compact file → the shape lib/transit.ts works on. Pure, and tested. */
export function toNetwork(raw: Raw): Network {
  return {
    stops: raw.stops.map(([lat, lng, name]) => ({ lat, lng, name })),
    routes: raw.routes.map((r): Route => ({
      mode: (r.m === 's' ? 'subway' : 'bus') as Mode, ref: r.r, from: r.f, to: r.t, colour: r.c, stops: r.s,
    })),
  }
}

let loading: Promise<{ net: Network; fetchedAt: string | null } | null> | null = null

/**
 * The route network, fetched once, in the browser, when something asks for
 * it. It is not in the JavaScript bundle: the pages that never plan a trip
 * never download it.
 */
export function useTransit() {
  const asset = useAssetUrl()
  function load() {
    loading ??= $fetch<Raw>(asset('geo/transit.json'))
      .then((raw) => ({ net: toNetwork(raw), fetchedAt: raw.fetchedAt }))
      .catch(() => null)
    return loading
  }
  return { load }
}
