import { translate, loadLocale, loadExtras, messages, DIRECTION, LANG_TAG, type Locale, type Params } from '../../lib/i18n'

/**
 * The page's language.
 *
 * Prerendered HTML is Uzbek and the first client render matches it, so
 * hydration never disagrees; the visitor's language (chosen by where they
 * are — see plugins/locale.client.ts) is applied right after, and every
 * `t()` call re-renders. There is deliberately no way to choose it by hand.
 *
 * English and Arabic are fetched the first time they are needed; until
 * they arrive, `t()` answers in Uzbek, never with a blank.
 */
export function useI18n() {
  const locale = useState<Locale>('locale', () => 'uz')
  /** Which languages' text is in memory. Reading it makes `t()` re-run when one arrives. */
  const loaded = useState<Locale[]>('i18n-loaded', () => ['uz'])

  async function ensure(l: Locale) {
    if (loaded.value.includes(l)) return
    await loadLocale(l)
    loaded.value = [...loaded.value, l]
  }

  /** For pages that use the less common Uzbek text (trip planner, metro map). */
  async function ensureExtras() {
    await loadExtras()
    loaded.value = [...loaded.value]
  }

  const t = (key: string, params?: Params) => {
    void loaded.value
    return translate(locale.value, key, params)
  }
  const dir = computed(() => DIRECTION[locale.value])

  /**
   * The name of a category, district or city in the visitor's language.
   * Uzbek is the data itself, so it is returned as is; for the others the
   * dictionary is consulted and the data's own name is the fallback, never
   * a blank.
   */
  const name = (kind: 'cat' | 'district' | 'city', slug: string | undefined, fallback: string) => {
    void loaded.value
    if (!slug || locale.value === 'uz') return fallback
    return messages[locale.value]?.[`name.${kind}.${slug}`] ?? fallback
  }

  return { locale, t, name, ensure, ensureExtras, dir, lang: computed(() => LANG_TAG[locale.value]) }
}
