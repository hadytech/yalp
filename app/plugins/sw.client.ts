/**
 * Registers the tile cache (public/sw.js) once the page is idle, and only
 * where a map can appear. Failing to register is harmless: the map simply
 * fetches its tiles from the network as before.
 */
export default defineNuxtPlugin((nuxtApp) => {
  if (!('serviceWorker' in navigator)) return
  nuxtApp.hook('app:mounted', () => {
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback
    ;(idle ?? ((cb: () => void) => setTimeout(cb, 1500)))(() => {
      navigator.serviceWorker.register(`${useRuntimeConfig().app.baseURL}sw.js`.replace(/\/+/g, '/')).catch(() => {})
    })
  })
})
