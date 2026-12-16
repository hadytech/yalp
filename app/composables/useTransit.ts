import type { Network, Route, Mode } from '../../lib/transit'

interface Raw {
  fetchedAt: string | null
  /** Set when only each route's ends are mapped (Khorezm). */
  walk?: number
  stops: [number, number, string][]
  routes: { m: 's' | 'b' | 'm' | 't'; r: string; f: string; t: string; c?: string; s: number[] }[]
}

const MODE: Record<string, Mode> = { s: 'subway', b: 'bus', m: 'minibus', t: 'trolleybus' }

/** The compact file → the shape lib/transit.ts works on. Pure, and tested. */
export function toNetwork(raw: Raw): Network {
  return {
    ...(raw.walk ? { walk: raw.walk } : {}),
    stops: raw.stops.map(([lat, lng, name]) => ({ lat, lng, name })),
    routes: raw.routes.map((r): Route => ({
      mode: MODE[r.m] ?? 'bus', ref: r.r, from: r.f, to: r.t, colour: r.c, stops: r.s,
    })),
  }
}

const FILES: Record<string, string> = { toshkent: 'geo/transit.json', xorazm: 'geo/xorazm-transit.json' }
const loading = new Map<string, Promise<{ net: Network; fetchedAt: string | null } | null>>()

/** Which city's network a point belongs to: by the city boxes, not by a name. */
export function cityOfPoint(p: { lat: number; lng: number }): 'toshkent' | 'xorazm' {
  return p.lat > 40.9 && p.lat < 42.3 && p.lng < 61.7 ? 'xorazm' : 'toshkent'
}

/**
 * A city's route network, fetched once, in the browser, when something asks
 * for it. It is not in the JavaScript bundle: the pages that never plan a
 * trip never download it.
 */
export function useTransit() {
  const asset = useAssetUrl()
  function load(city = 'toshkent') {
    const file = FILES[city]
    if (!file) return Promise.resolve(null)
    if (!loading.has(city)) {
      loading.set(city, $fetch<Raw>(asset(file)).then((raw) => ({ net: toNetwork(raw), fetchedAt: raw.fetchedAt })).catch(() => null))
    }
    return loading.get(city)!
  }
  return { load }
}
