import type { BoundaryFeature } from '../../lib/geomap'

/**
 * The district boundaries (public/geo/districts.json, ~53 KB).
 *
 * Fetched in the browser, only by pages that draw a map: it is not in the
 * JavaScript bundle, so the other hundred pages do not pay for it, and a
 * reader who never scrolls to a map never downloads it.
 */
export function useDistrictGeo() {
  const asset = useAssetUrl()
  const { data } = useFetch<{ features: BoundaryFeature[] }>(asset('geo/districts.json'), {
    key: 'geo-districts',
    server: false,
    lazy: true,
    default: () => ({ features: [] }),
  })
  return computed(() => data.value?.features ?? [])
}
