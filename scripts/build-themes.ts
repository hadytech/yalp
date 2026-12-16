/**
 * Writes app/assets/css/themes.css from lib/brand.ts.  `npm run themes`
 *
 * One definition, one generated stylesheet: the same discipline as
 * `npm run brand`. Runs as part of `prep`, and lib/brand.test.ts fails if
 * the committed file is stale.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { themesCss } from '../lib/brand'

const file = join(process.cwd(), 'app', 'assets', 'css', 'themes.css')
writeFileSync(file, themesCss())
console.log(`themes.css — ${themesCss().split('\n').length} qator`)
