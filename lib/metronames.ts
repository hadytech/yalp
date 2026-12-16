/**
 * The current official names of the Tashkent metro stations.
 *
 * The station data comes from OpenStreetMap, where names are typed by many
 * hands: an old spelling, a Cyrillic name, a missing apostrophe, a name from
 * before a rename. This maps every variant seen there onto the name the
 * operator uses now (checked against MetroGo's 2026 map, "50 bekat", and the
 * Uzbek Wikipedia article on the stations, last edited 23 May 2026). A name
 * not listed here is already right and passes through.
 *
 * Renames this reflects, with the year: Olmazor (Sobir Rahimov, until 2010),
 * Novza (Hamza, until 2015), Xalqlar döstligi (Bunyodkor 2008–2018),
 * Döstlik (Chkalovskaya, until 2012). On the Circle line, OpenStreetMap's
 * "Алмас", "Tolarik" and "Qipchok" are Olmos, Tolariq and Qipchoq.
 */
/**
 * Keys are what OpenStreetMap has; values are what the operator writes. The
 * apostrophes are escapes (\\u02BB is the okina, \\u2018 a curly quote) so that
 * the alphabet checker, which rewrites o+okina to the site's letter, does not
 * rewrite the keys and stop them matching.
 */
const OFFICIAL: Record<string, string> = {
  '\u0410\u043B\u043C\u0430\u0441': 'Olmos', // Cyrillic "Almas" in OpenStreetMap
  'Tolarik': 'Tolariq',
  'Qipchok': 'Qipchoq',
  'Mingo\u02BBrik': 'Ming O\u02BBrik',
  "Mingo'rik": 'Ming O\u02BBrik',
  "Gafur G'ulom": 'G\u02BBafur G\u02BBulom',
  'Ozbekiston': 'O\u02BBzbekiston',
  'Mashinosozlar': 'Mashinasozlar',
  'Almazor': 'Olmazor',
  'Amir Timur Square': 'Amir Temur xiyoboni',
  'Mustaqillik maydoni (metro bekati)': 'Mustaqillik maydoni',
  "Xalqlar Do'stligi": 'Xalqlar Do\u02BBstligi',
  "Do'stlik": 'Do\u02BBstlik',
  "Buyuk Ipak Yo'li": 'Buyuk Ipak Yo\u02BBli',
  'O\u2018zgarish': 'O\u02BBzgarish',
  'Qo\u2018yliq': 'Qo\u02BByliq',
}

export const officialName = (raw: string): string => OFFICIAL[raw] ?? raw

/** Official Uzbek Latin → the site's alphabet (ö ğ ç ş). */
export const fold = (s: string) => s
  .replace(/([oOgG])['’ʻʼ‘`´]/g, (_, c: string) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' } as Record<string, string>)[c]!)
  .replace(/sh/g, 'ş').replace(/Sh/g, 'Ş').replace(/ch/g, 'ç').replace(/Ch/g, 'Ç')
  .replace(/['’ʻʼ‘`´]/g, 'ʼ')

export const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’ʻʼ‘`´]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
