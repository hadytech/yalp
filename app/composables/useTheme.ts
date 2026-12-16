/**
 * The day/night switch.
 *
 * The theme follows the sun by itself (see useScene), so this is not a
 * preference to be stored forever: a tap holds the opposite until the sun
 * next changes sides, and a second tap hands control back. There is no
 * other manual control.
 */
export function useTheme() {
  const { scene, toggleNight, overridden } = useScene()
  return { night: computed(() => scene.value.night), toggle: toggleNight, overridden }
}
