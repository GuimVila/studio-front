<template>
  <section
    v-if="isUnset"
    class="cookie-banner"
    :aria-label="t('cookieBanner.label')"
  >
    <p class="cookie-text">
      {{ t("cookieBanner.text") }}
      <NuxtLink class="link" :to="localePath('/cookies')">{{
        t("cookieBanner.links.cookies")
      }}</NuxtLink>
    </p>

    <div class="button-row cookie-actions">
      <button class="button button--secondary" type="button" @click="reject">
        {{ t("cookieBanner.reject") }}
      </button>
      <button class="button button--primary" type="button" @click="accept">
        {{ t("cookieBanner.accept") }}
      </button>
    </div>
  </section>
</template>

<script setup>
import { useI18n, useLocalePath } from "#i18n";
import { useCookieConsent } from "~/composables/useCookieConsent";

const { t } = useI18n();
const localePath = useLocalePath();

const { isUnset, accept, reject } = useCookieConsent();
</script>

<style scoped>
.cookie-banner {
  position: fixed;
  right: var(--space-200);
  bottom: var(--space-200);
  z-index: var(--layer-banner);
  width: min(26rem, calc(100% - 2 * var(--space-200)));
  display: grid;
  gap: var(--space-200);
  padding: var(--space-250);
  background: var(--surface-raised);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.cookie-text {
  font-size: var(--font-size-sm);
  color: var(--content-secondary);
}

.cookie-actions .button {
  flex: 1;
}

:global(html.nav-open .cookie-banner) {
  display: none;
}
</style>
