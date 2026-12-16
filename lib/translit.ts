/** Cyrillic → the site's Latin, and the loose "same name?" key used to match places. */
const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ç', ш: 'ş', щ: 'şç', ъ: 'ʼ', ь: '', ы: 'i', э: 'e', ю: 'yu', я: 'ya',
  ў: 'ö', қ: 'q', ғ: 'ğ', ҳ: 'h', ҷ: 'j', ӯ: 'ö',
}
export const translit = (s: string) => s.replace(/[Ѐ-ӿ]/g, (ch) => {
  const low = ch.toLowerCase(), r = CYR[low]
  return r === undefined ? ch : ch === low ? r : r.charAt(0).toUpperCase() + r.slice(1)
}).replace(/\s+/g, ' ').trim()

/** Words that say what kind of place a name is, not which one. */
const GENERIC = new Set([
  'mfy', 'qfy', 'mahallasi', 'mahalla', 'qislogi', 'qisloqi', 'qislagi', 'tumani', 'tuman', 'markazi', 'sahri', 'sahar', 'shahar', 'shahri',
  'avtostansiyasi', 'avtostansiya', 'bosh', 'bekati', 'f', 'u', 'fu', 'massivi', 'sahar', 'sahri', 'sahrcasi', 'saharcasi', 'sahrcasi', 'dasyoq',
])

/**
 * A name reduced to what identifies it: lower case, ASCII, Uzbek digraphs
 * (sh ch o' g') folded onto one letter, the generic words dropped. "Qöshköpir
 * tuman markazi", "Кўшкўпир" and "Qushkupir" all come out as "qoskopir"-ish
 * forms that compare equal.
 */
export function nameKey(raw: string): string {
  let s = translit(raw).toLowerCase()
  s = s.replace(/\([^)]*\)/g, ' ')
  s = s.replace(/[öô]|o[ʻ‘’ʼ'`´]/g, 'o').replace(/[ğ]|g[ʻ‘’ʼ'`´]/g, 'g').replace(/[ʻ‘’ʼ'`´]/g, '')
  s = s.replace(/[ş]|sh/g, 's').replace(/[ç]|ch/g, 'c').replace(/[uü]/g, 'u')
  s = s.replace(/[^a-z0-9\s]/g, ' ')
  const tokens = s.split(/\s+/).filter((t) => t && !GENERIC.has(t))
  // The final vowel of a place name wobbles (Urganch / Urgench); u/o too.
  return tokens.join(' ').replace(/e/g, 'a').replace(/o/g, 'u').replace(/h/g, 'x').replace(/y/g, 'i')
}
