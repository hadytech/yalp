<script setup lang="ts">
const { indexable, repoUrl } = useRuntimeConfig().public

/**
 * The header's account control.
 *
 * Nothing is rendered until `/api/auth/me` answers, because the three
 * states — signed in, signed out, and no write side at all — look
 * different and guessing wrong means the header visibly changes under the
 * reader a moment after they start looking at it.
 */
const { user, enabled, loaded, refresh } = useAuth()
onMounted(refresh)

/**
 * The sky. `start()` (once, here) keeps the theme following the sun and
 * the weather, and puts the season and day/night on <html>.
 */
const { t } = useI18n()
const scene = useScene()
const clock = useNetworkClock()
const hydrated = useHydrated()
// The falling things are decoration: they wait until the browser is idle.
const particlesReady = ref(false)
onMounted(() => {
  hydrated.value = true
  void scene.start()
  clock.start()
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback
  ;(idle ?? ((cb: () => void) => setTimeout(cb, 600)))(() => { particlesReady.value = true })
})

// robots.txt asks crawlers not to fetch; this tells any that fetched
// anyway not to index. A page already marked noindex stays noindex.
if (!indexable) {
  useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
}
</script>

<template>
  <div class="min-h-dvh text-ink">
    <!-- The sky. The gradient is CSS and sits in the server HTML so there is no
         flash; what moves in it (sun, clouds, rain, snow, stars) loads after. -->
    <div class="scene" aria-hidden="true">
      <div class="scene-sky" />
      <LazySceneLayers v-if="hydrated" />
    </div>
    <LazySceneParticles v-if="hydrated && particlesReady" :scene="scene.scene.value" />

    <!-- Wide screens have no top bar; the clock floats at the top centre. -->
    <div class="pointer-events-none fixed inset-x-0 top-3 z-40 hidden justify-center lg:flex">
      <ClockBadge pill />
    </div>

    <a
      href="#asosiy"
      class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-soft
             focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
    >{{ t('nav.skip') }}</a>

    <!--
      Three columns on a wide screen, one on a phone. The centre column
      is a fixed 600px with a hairline on each side rather than a card
      with a gap: a timeline reads as one continuous surface, and the
      separators between items do the work that card edges would.
    -->
    <div class="mx-auto flex w-full max-w-6xl justify-center gap-0">
      <!-- Left rail. -->
      <div class="veil-rail hidden lg:block w-[248px] shrink-0 px-2">
        <div class="sticky top-0 flex h-dvh flex-col py-3">
          <NuxtLink
            to="/"
            class="mb-3 flex items-center gap-2 rounded-pill px-3.5 py-2 font-extrabold text-lg
                   tracking-tight hover:bg-raised"
          >
            <BrandMark />
            <span>yalp<span class="text-accent">.uz</span></span>
          </NuxtLink>

          <NavRail variant="rail" />

          <div class="mt-auto flex items-center gap-1 pb-2">
            <WeatherBadge />
            <ThemeToggle />
          </div>
        </div>
      </div>

      <!-- The timeline. -->
      <main
        id="asosiy"
        class="veil-main w-full min-w-0 lg:max-w-[600px] lg:border-x border-line pb-20 lg:pb-0"
      >
        <!-- Phones get a slim bar; the rail already names the site on desktop. -->
        <header
          class="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line
                 bg-canvas/85 px-4 backdrop-blur lg:hidden"
        >
          <NuxtLink to="/" class="flex items-center gap-2 font-extrabold tracking-tight">
            <BrandMark />
            <span>yalp<span class="text-accent">.uz</span></span>
          </NuxtLink>
          <!-- Centred on the bar itself, not between the logo and the controls:
               those differ in width, and "between" is not the middle. -->
          <div class="pointer-events-none absolute inset-y-0 left-1/2 flex -translate-x-1/2 items-center">
            <ClockBadge />
          </div>
          <div class="ms-auto flex items-center gap-1">
            <WeatherBadge />
            <!-- Sign-in, as an icon: the bottom bar's last slot belongs to
                 "add a place", which is the thing people come to do. -->
            <NuxtLink
              v-if="loaded && enabled"
              to="/kirish"
              class="grid size-9 place-items-center rounded-pill text-muted hover:bg-raised hover:text-ink"
              :aria-label="user ? user.name : t('nav.signIn')"
              active-class="text-accent"
            >
              <svg viewBox="0 0 24 24" class="size-[18px]" fill="none" stroke="currentColor"
                   stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
            </NuxtLink>
            <ThemeToggle />
          </div>
        </header>

        <NuxtPage />
      </main>

      <!-- Right rail: the things a timeline pushes out of the way. -->
      <aside class="veil-rail hidden xl:block w-[320px] shrink-0 px-5 py-3">
        <div class="sticky top-3 space-y-4">
          <SideSearch />
          <div class="rounded-soft border border-line p-4 text-sm">
            <p class="font-semibold">yalp.uz</p>
            <p class="mt-1 text-muted text-pretty">
              {{ t('site.tagline') }}
            </p>
            <nav class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <NuxtLink to="/qoshish" class="hover:text-ink">{{ t('nav.addPlace') }}</NuxtLink>
              <NuxtLink to="/maxfiylik" class="hover:text-ink">{{ t('nav.privacy') }}</NuxtLink>
              <a :href="repoUrl" rel="noopener" class="hover:text-ink">{{ t('nav.source') }}</a>
            </nav>
          </div>
        </div>
      </aside>
    </div>

    <NavRail variant="bar" class="lg:hidden" />
  </div>
</template>
