import type { Scene, Weather, Override, SkyWord } from '../../lib/scene'
import { OVERRIDE_KEY } from '../../lib/theme-key'

type Engine = typeof import('../../lib/scene-engine')

const REFRESH_MS = 10 * 60_000
const TICK_MS = 30_000
/** Used only until /api/facets answers: Tashkent. */
const FALLBACK_CENTER = { lat: 41.2995, lng: 69.2401 }

/**
 * What the page looks like before the scene engine has loaded: a calm sky.
 * The season and day/night are already right (the inline script in the
 * head set them), so this only means "no weather effects yet".
 */
const CALM: Scene = {
  id: 'spring-day', season: 'spring', night: false, condition: 'clear',
  rain: 0, snow: 0, clouds: 0, thunder: false, fog: false, dust: false, wind: 'calm', known: false,
}

interface CityInfo { slug: string; name: string; default: boolean; center: { lat: number; lng: number } }

/**
 * The scene engine is a separate chunk (lib/scene-engine.ts), fetched once
 * the page is up. Shared across every component that asks for the scene.
 */
const engine = shallowRef<Engine | null>(null)
let engineLoading: Promise<void> | null = null
function loadEngine(): Promise<void> {
  engineLoading ??= import('../../lib/scene-engine').then((m) => { engine.value = m })
  return engineLoading
}

/**
 * Everything the page knows about the sky: which city it is looking at,
 * what the sun and the weather are doing there, and what that means for
 * the theme.
 *
 * The theme is the season from the calendar and day/night from the sun —
 * set before the first paint by the inline script (lib/boot-theme.ts) and
 * then kept current here — with the weather layered on top once
 * /api/weather answers. Each city has its own scene; the TAB the visitor
 * is on picks which one the page wears, and switching tabs re-themes it.
 *
 * Call `start()` once, from the app shell. Everywhere else just read.
 */
export function useScene() {
  const route = useRoute()
  const { data: facets } = useLazyFetch<{ cities: CityInfo[] }>('/api/facets', {
    key: 'scene-facets',
    default: () => ({ cities: [] }),
  })

  const weather = useState<Record<string, Weather | null>>('scene-weather', () => ({}))
  // 0 until start() runs in the browser: the server's clock is not the visitor's.
  const now = useState<number>('scene-now', () => 0)
  const override = useState<Override | null>('scene-override', () => null)
  /** Set by pages whose city is not in their URL (a business, a district). */
  const pageCity = useState<string | null>('scene-page-city', () => null)
  const preview = useState<Partial<Scene> | null>('scene-preview', () => null)

  const cities = computed(() => facets.value?.cities ?? [])
  const slugs = computed(() => cities.value.map((c) => c.slug))
  const defaultSlug = computed(() => cities.value.find((c) => c.default)?.slug ?? 'toshkent')

  const city = computed(() =>
    pageCity.value
    ?? engine.value?.sceneCityFromRoute(route.path, route.query, slugs.value, defaultSlug.value)
    ?? defaultSlug.value)

  const centerOf = (slug: string) => cities.value.find((c) => c.slug === slug)?.center ?? FALLBACK_CENTER

  const sceneOf = (slug: string): Scene => {
    const e = engine.value
    if (!e) return CALM
    return e.applyPreview(
      e.sceneFor({
        at: new Date(now.value || Date.now()),
        ...centerOf(slug),
        weather: weather.value[slug] ?? null,
        night: override.value ? override.value.t === 'dark' : null,
      }),
      slug === city.value ? preview.value : null,
    )
  }

  /** The scene the page is wearing. */
  const scene = computed(() => sceneOf(city.value))

  /** One entry per city: what the weather is there. */
  const chips = computed(() => {
    const e = engine.value
    if (!e) return []
    return cities.value.map((c) => {
      const s = sceneOf(c.slug)
      const w = weather.value[c.slug]
      return {
        slug: c.slug,
        name: c.name,
        scene: s,
        word: e.describeScene(s) as SkyWord | '',
        icon: e.iconFor(s),
        temp: w ? e.formatTemp(w.temp) : null,
        feels: w?.feels != null ? e.formatTemp(w.feels) : null,
        wind: w ? Math.round(w.wind) : null,
      }
    })
  })

  const current = computed(() => chips.value.find((c) => c.slug === city.value) ?? null)
  const overridden = computed(() => override.value !== null)

  function store(o: Override | null) {
    override.value = o
    try {
      if (o) localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o))
      else localStorage.removeItem(OVERRIDE_KEY)
    } catch { /* a private window cannot store; the choice still holds for this page */ }
  }

  /**
   * The one manual control: day/night.
   *
   * Without a choice in force, this flips to the opposite of what the sun
   * says and holds that until the sun next changes sides — "keep it dark
   * until morning" — then lapses by itself. With one in force, it simply
   * cancels it and the page goes back to following the sun.
   */
  async function toggleNight() {
    if (override.value) { store(null); return }
    await loadEngine()
    const e = engine.value!
    const c = centerOf(city.value)
    const until = e.nextTransition(new Date(now.value || Date.now()), c.lat, c.lng)
    store(e.makeOverride(!scene.value.night, until))
  }

  async function loadWeather(): Promise<boolean> {
    try {
      const r = await $fetch<{ ok: boolean; cities: Record<string, Weather | null> }>('/api/weather')
      if (r.ok) { weather.value = r.cities; return true }
    } catch { /* no weather is a normal state: season and daylight carry on */ }
    return false
  }

  /** Reflect the scene in the page's attributes, which the stylesheet reads. */
  function apply(s: Scene) {
    const el = document.documentElement
    el.setAttribute('data-season', s.season)
    el.setAttribute('data-theme', s.night ? 'dark' : 'light')
    const tint = engine.value?.skyTint(s)
    if (tint) el.setAttribute('data-weather', tint)
    else el.removeAttribute('data-weather')
  }

  let started = false
  async function start() {
    if (started) return
    started = true

    // The saved page state carries the SERVER's clock (or, on a prerendered
    // page, the BUILD's). Replace it with this device's before anything
    // computes a theme from it, or the page wears yesterday's sun.
    now.value = Date.now()

    // The engine is a separate download; until it lands the page keeps the
    // theme the inline script chose, so there is nothing to wait for visually.
    await loadEngine()
    const e = engine.value!

    try { override.value = e.activeOverride(localStorage.getItem(OVERRIDE_KEY), Date.now()) } catch { /* ignore */ }
    const q = route.query.scene
    // A developer's aid, so it is fetched only when someone actually asks for it.
    if (typeof q === 'string') void import('../../lib/scene-preview').then((m) => { preview.value = m.parsePreview(q) })

    let loadedAt = 0
    const refresh = async () => { if (await loadWeather()) loadedAt = Date.now() }
    void refresh()

    const tick = window.setInterval(() => {
      now.value = Date.now()
      // A manual choice lapses when the sun next changes sides.
      if (override.value && override.value.until <= now.value) store(null)
      if (!document.hidden && Date.now() - loadedAt > REFRESH_MS) void refresh()
    }, TICK_MS)

    // Coming back to a tab that sat in the background: catch up at once.
    const onVisible = () => {
      if (document.hidden) return
      now.value = Date.now()
      if (override.value && override.value.until <= now.value) store(null)
      if (Date.now() - loadedAt > REFRESH_MS) void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)

    watchEffect(() => apply(scene.value))

    onBeforeUnmount(() => {
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
    })
  }

  return { scene, city, cities, chips, current, overridden, toggleNight, start }
}

/**
 * For a page whose city is not in its URL — a business, a district —
 * to tell the app which city's sky to wear. Cleared when the page goes.
 */
export function useSceneCity(slug: MaybeRefOrGetter<string | undefined>) {
  const pageCity = useState<string | null>('scene-page-city', () => null)
  onMounted(() => {
    watchEffect(() => { pageCity.value = toValue(slug) ?? null })
  })
  onBeforeUnmount(() => { pageCity.value = null })
}
