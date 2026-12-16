/**
 * The eight layers on the map, and which listing belongs to which.
 *
 * A listing is in at most one layer. The mapping is by category (and, for
 * "food chains", by name) so that adding a place needs no change here.
 */
export type GroupKey = 'transport' | 'university' | 'school' | 'kindergarten' | 'market' | 'chain' | 'coffee' | 'mosque'

export interface Group { key: GroupKey; icon: string; label: string; on: boolean }

/** `label` is an i18n key. Order is the order of the buttons. */
export const GROUPS: Group[] = [
  { key: 'transport', icon: 'bus', label: 'map.transport', on: true },
  { key: 'university', icon: 'university', label: 'map.university', on: true },
  { key: 'school', icon: 'school', label: 'map.school', on: false },
  { key: 'kindergarten', icon: 'kindergarten', label: 'map.kindergarten', on: false },
  { key: 'market', icon: 'market', label: 'map.market', on: true },
  { key: 'chain', icon: 'chain', label: 'map.chain', on: false },
  { key: 'coffee', icon: 'coffee', label: 'map.coffee', on: false },
  { key: 'mosque', icon: 'mosque', label: 'map.mosque', on: true },
]

/** The chains the directory recognises by name. */
export const CHAIN_RE = /korzinka|makro|havas|carrefour|magnit|baraka|evos|oqtepa|\bkfc\b|les ailes|max ?way|bellissimo|chopar|papa john|dodo|black star|safia|bon!/i

export function groupOf(category: string, name = ''): GroupKey | null {
  if (category.startsWith('transport/')) return 'transport'
  switch (category) {
    case 'talim/universitet':
    case 'talim/kollej': return 'university'
    case 'talim/maktab': return 'school'
    case 'talim/bogcha': return 'kindergarten'
    case 'savdo/bozor':
    case 'savdo/supermarket':
    case 'savdo/savdo-markazi': return 'market'
    case 'ovqatlanish/qahvaxona': return 'coffee'
    case 'diqqatga-sazovor/masjid': return 'mosque'
  }
  if (category.startsWith('ovqatlanish/') && CHAIN_RE.test(name)) return 'chain'
  return null
}

/** A map point: the short keys keep the file small. */
export interface PlacePoint { s: string; n: string; la: number; lo: number; g: GroupKey; c: string; l?: string }
