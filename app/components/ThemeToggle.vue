<script setup lang="ts">
const { toggle, night, overridden } = useTheme()
const { t } = useI18n()
const hydrated = useHydrated()
</script>

<template>
  <!--
    Both icons are always in the DOM and CSS decides which one shows.

    The alternative — picking the icon in JavaScript — cannot work here:
    the page is prerendered with no knowledge of the visitor's theme, so
    the server would guess, and hydration would flip it. Letting CSS
    resolve it means the correct icon is right in the very first frame,
    with no JavaScript involved at all.
  -->
  <button
    type="button"
    class="theme-toggle grid size-9 place-items-center rounded-pill text-muted
           hover:bg-raised hover:text-ink"
    :aria-pressed="overridden"
    :title="hydrated ? t('theme.toggleNow', { mode: night ? t('theme.night') : t('theme.day') }) : undefined"
    @click="toggle"
  >
    <span class="sr-only">{{ t('theme.toggle') }}</span>

    <Icon3d class="icon-moon" name="moon" :size="22" />

    <Icon3d class="icon-sun" name="sun" :size="22" />
  </button>
</template>

<style>
/* Light is the default, so offer the moon. */
.theme-toggle .icon-sun { display: none; }
.theme-toggle .icon-moon { display: block; }

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .theme-toggle .icon-sun { display: block; }
  :root:not([data-theme="light"]) .theme-toggle .icon-moon { display: none; }
}

:root[data-theme="dark"] .theme-toggle .icon-sun { display: block; }
:root[data-theme="dark"] .theme-toggle .icon-moon { display: none; }

:root[data-theme="light"] .theme-toggle .icon-sun { display: none; }
:root[data-theme="light"] .theme-toggle .icon-moon { display: block; }
</style>
