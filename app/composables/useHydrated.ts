/**
 * True once the page is running in the browser.
 *
 * Anything that depends on the visitor's clock or location — the sun,
 * the moon, the weather — cannot be rendered into prerendered HTML: the
 * file was made at build time, for nobody in particular. Those parts wait
 * for this, so the server's HTML and the browser's first render agree and
 * hydration has nothing to complain about.
 */
export function useHydrated() {
  return useState<boolean>('hydrated', () => false)
}
