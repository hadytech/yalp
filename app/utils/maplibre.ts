/**
 * The map library, loaded once.
 *
 * Two things want it: the warm-up plugin (so the download starts as the page
 * does) and the map component (which needs it to draw). Each calling
 * `import()` itself fetched the 240 KB file twice on a slow connection; one
 * memoized promise means one download, whoever asks first.
 */
let loading: Promise<typeof import('maplibre-gl')> | null = null

export function loadMaplibre() {
  return (loading ??= Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]).then(([m]) => m))
}
