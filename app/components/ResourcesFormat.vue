<template>
  <nav class="format" :aria-label="t('resourcesHub.hub.formatLabel')">
    <!-- Three ways to use the same resources: the list (an index), the guide (what to read now) and the game -->
    <NuxtLink :to="{ path: localePath('/resources'), query: { format: 'list' } }" :aria-current="current === 'list' ? 'page' : undefined">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
      {{ t("resourcesHub.hub.formatList") }}
    </NuxtLink>
    <NuxtLink :to="localePath('/resources/roadmap')" :aria-current="current === 'guide' ? 'page' : undefined">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h12M13 6l6 6-6 6" /></svg>
      {{ t("resourcesHub.hub.formatGuide") }}
    </NuxtLink>
    <NuxtLink :to="{ path: localePath('/resources'), query: { format: 'game' } }" :aria-current="current === 'game' ? 'page' : undefined">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="7" width="19" height="11" rx="5" /><path d="M7.5 11v3M6 12.5h3M15.5 12h.01M18 13.5h.01" /></svg>
      {{ t("resourcesHub.hub.formatGame") }}
    </NuxtLink>
  </nav>
</template>

<script setup lang="ts">
defineProps<{ current: "list" | "guide" | "game" }>();
const { t } = useI18n();
const localePath = useLocalePath();
</script>

<style scoped>
/* the format switch: joined options, the current one filled */
.format {
  display: inline-flex;
  padding: 0.25rem;
  border-radius: 0.65rem;
  background: var(--surface-highlight);
}

.format a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding-inline: 1rem;
  border-radius: 0.45rem;
  color: var(--content-secondary);
  font-weight: 600;
  text-decoration: none;
}

.format a:hover {
  color: var(--content-primary);
}

.format a[aria-current="page"] {
  background: var(--surface-page);
  color: var(--content-primary);
  box-shadow: 0 0 0 1px var(--border-default);
}

.format svg {
  width: 18px;
  height: 18px;
}

@media (max-width: 420px) {
  .format a {
    padding-inline: 0.7rem;
  }
}
</style>
