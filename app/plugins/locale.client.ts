import { isLocale, DIRECTION, LANG_TAG, type Locale } from '../../lib/i18n'
import { LANG_KEY, LANG_TTL_MS } from '../../lib/locale'

/**
 * Picks the page's language by where the visitor is, once the page is up.
 *
 * Prerendered HTML is Uzbek and the first client render matches it, so
 * hydration is never asked to reconcile two languages; the visitor's
 * language is applied right after. The answer is cached in localStorage for
 * a day (not a cookie: nothing is sent with every request), and there is no
 * control for choosing a language — by design.
 *
 * Failing is safe: if the lookup cannot run, the page stays in Uzbek.
 */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:mounted', async () => {
    const { locale, ensure } = useI18n()

    const apply = async (l: Locale) => {
      await ensure(l)
      locale.value = l
      const el = document.documentElement
      el.setAttribute('lang', LANG_TAG[l])
      el.setAttribute('dir', DIRECTION[l])
    }

    let cached: { l: Locale; at: number } | null = null
    try { cached = JSON.parse(localStorage.getItem(LANG_KEY) ?? 'null') } catch { /* ignore */ }
    if (cached && isLocale(cached.l) && Date.now() - cached.at < LANG_TTL_MS) {
      await apply(cached.l)
      return
    }

    try {
      const r = await $fetch<{ locale: Locale }>('/api/locale', { cache: 'no-store' })
      if (isLocale(r.locale)) {
        await apply(r.locale)
        try { localStorage.setItem(LANG_KEY, JSON.stringify({ l: r.locale, at: Date.now() })) } catch { /* ignore */ }
      }
    } catch { /* no /api (static host) or offline: stay in Uzbek */ }
  })
})
