/**
 * The localStorage key for the manual day/night choice. Its own tiny file
 * so the app can import the name without also bundling lib/boot-theme.ts,
 * whose inline script is a string the browser already has in the page head.
 */
export const OVERRIDE_KEY = 'yalp-theme'
