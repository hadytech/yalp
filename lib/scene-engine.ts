/**
 * Everything useScene needs from the scene libraries, as ONE module the
 * browser loads after the page is interactive.
 *
 * The first paint needs none of this: the season and day/night are already
 * on <html> from the inline script in the page head. The sun maths, the
 * weather interpretation and the preview are enhancement, so they live in
 * a separate chunk rather than in the download every page pays for.
 */
export {
  sceneFor, sceneCityFromRoute, activeOverride, makeOverride, applyPreview,
  skyTint, describeScene, iconFor, formatTemp,
} from './scene'
export { nextTransition } from './sun'
