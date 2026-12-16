<script setup lang="ts">
/**
 * The navigation, in both of its shapes.
 *
 * A rail down the left on a wide screen and a bar across the bottom on
 * a phone — one list of destinations, rendered twice, because keeping
 * two copies in sync by hand is how a link ends up in one and not the
 * other.
 */
defineProps<{ variant: 'rail' | 'bar' }>()

const { user, enabled, loaded } = useAuth()
const { t } = useI18n()

/**
 * Paths stay ASCII even though the labels do not: a slug is a URL, and
 * the alphabet rule applies to what people read, not to what they type
 * into an address bar.
 */
const ctx = useState<string>('city-ctx', () => '')
const home = computed(() => (!ctx.value || ctx.value === 'toshkent' ? '' : `/${ctx.value}`))
const LINKS = computed(() => [
  { to: home.value || '/', label: 'nav.map', icon: 'map' },
  { to: `${home.value}/royxat`, label: 'nav.list', icon: 'list' },
  { to: '/qidiruv', label: 'nav.find', icon: 'search' },
  { to: '/qoshish', label: 'nav.add', icon: 'plus' },
])
</script>

<template>
  <!-- Wide screens: a sticky rail. -->
  <nav v-if="variant === 'rail'" class="flex flex-col gap-1" :aria-label="t('nav.main')">
    <NuxtLink
      v-for="l in LINKS"
      :key="l.to"
      :to="l.to"
      class="group flex items-center gap-4 rounded-pill px-3.5 py-2.5 text-lg
             hover:bg-raised"
      active-class="font-bold"
    >
      <Icon3d :name="l.icon" :size="28" />
      <span>{{ t(l.label) }}</span>
    </NuxtLink>

    <NuxtLink
      v-if="loaded && enabled"
      to="/kirish"
      class="flex items-center gap-4 rounded-pill px-3.5 py-2.5 text-lg hover:bg-raised"
      active-class="font-bold"
    >
      <Icon3d name="user" :size="28" />
      <span class="truncate">{{ user ? user.name : t('nav.signIn') }}</span>
    </NuxtLink>

    <NuxtLink
      to="/qoshish"
      class="mt-3 rounded-pill bg-accent px-4 py-3 text-center font-bold text-accent-ink
             hover:opacity-90"
    >{{ t('nav.addPlace') }}</NuxtLink>
  </nav>

  <!--
    Phones: a bar along the bottom — three tabs. Account is not one of them:
    it is a small icon in the header (app.vue), so "add a place" is the one
    action down here. It sits at 0 and adds the safe-area
    inset to its own padding, so it clears the home indicator instead of
    floating above it.
  -->
  <nav
    v-else
    class="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-canvas/95 backdrop-blur"
    style="padding-bottom: env(safe-area-inset-bottom, 0px)"
    :aria-label="t('nav.main')"
  >
    <NuxtLink
      v-for="l in LINKS"
      :key="l.to"
      :to="l.to"
      class="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-muted"
      active-class="text-accent font-semibold"
    >
      <Icon3d :name="l.icon" :size="30" />
      {{ t(l.label) }}
    </NuxtLink>
  </nav>
</template>
