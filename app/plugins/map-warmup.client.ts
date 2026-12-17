/**
 * Start the map library downloading the moment the page begins to run.
 *
 * Without this the 270 KB map library is only requested after the page has
 * hydrated and the map component has mounted, so on a slow connection the
 * download starts a second or more later than it could, and everything the
 * map shows waits behind it. Importing it here, on the pages that open on a
 * map, lets it download in parallel with the rest of the page's JavaScript.
 * The import is the same one the map component makes, so it is fetched once.
 *
 * Only on the map pages: anywhere else it would be 270 KB nobody asked for.
 * Saving-data mode is respected.
 */
const MAP_PAGES = /^\/(xorazm|ozbekiston|xarita|toshkent)?\/?$/

export default defineNuxtPlugin(() => {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (conn?.saveData) return
  if (!MAP_PAGES.test(location.pathname)) return
  void loadMaplibre()

  // Open the connection to the satellite server now, not when the first tile is wanted.
  const tile = new Image()
  // Same mode as the map's own requests (CORS, no credentials), or the browser would open a second, separate connection.
  tile.crossOrigin = 'anonymous'
  tile.referrerPolicy = 'no-referrer'
  tile.src = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/0/0/0'
})
