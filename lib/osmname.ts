/**
 * The name a listing shows, from an OpenStreetMap place's tags.
 *
 * One rule, used by the importer (scripts/import-osm.ts) and by the refresher
 * (scripts/refresh-osm-names.ts), so a place imported today and re-read next
 * year cannot come out under two different names:
 *
 *   1. A Latin name if the map has one — name:uz, then name:en, then name;
 *   2. otherwise the Cyrillic one, converted (lib/translit.ts);
 *   3. Uzbek Latin is folded into the site's alphabet (o' → ö, g' → ğ,
 *      sh → ş, ch → ç) — except in a name that is evidently English or a
 *      converted one, where "School" must not become "Sçool".
 */
import { translit } from './translit'

const CYR = /[Ѐ-ӿ]/
/** English words that contain sh/ch: a name with one of them is not Uzbek spelling. */
export const ENG = /\b(school|club|center|centre|shop|shopping|coffee|cafe|institute|international|innovation|language|education|academy|college|university|business|english|fashion|chicken|chef|chips|beach|champion|chess|cheese|wash|washing|fish|studio|choice|chocolate|chain|check|touch|shine|fresh|dish|lunch|branch|french|search|research|teach|coach|match|watch|kitchen|shoes|shirts|sharp|share|ship|show|brush|flash|cash)\b/i

export const fold = (s: string) => s
  .replace(/([oOgG])['’ʻʼ‘`´]/g, (_, c: string) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' } as Record<string, string>)[c]!)
  .replace(/sh/g, 'ş').replace(/Sh/g, 'Ş').replace(/ch/g, 'ç').replace(/Ch/g, 'Ç')
  .replace(/['’ʻʼ‘`´]/g, 'ʼ')

export interface Named { name: string; converted: boolean }

/** The name for these tags, or null when the place has no usable name. */
export function nameFromTags(t: Record<string, string>): Named | null {
  const latin = [t['name:uz'], t['name:en'], t.name].find((n) => n && !CYR.test(n))
  const raw = latin ?? translit(t['name:uz'] ?? t.name ?? '')
  if (!raw || raw.length < 2) return null
  const converted = !latin
  return { name: converted || ENG.test(raw) ? raw : fold(raw), converted }
}
