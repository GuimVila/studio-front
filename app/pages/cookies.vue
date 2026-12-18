<template>
  <div>
    <section class="page-header">
      <div class="container">
        <h1 class="page-header__title">{{ t("cookies.title") }}</h1>
        <p class="updated">{{ t("cookies.updated") }}</p>

        <p>{{ t("cookies.intro") }}</p>

        <h2>{{ t("cookies.whatTitle") }}</h2>
        <p>{{ t("cookies.whatText") }}</p>

        <h2>{{ t("cookies.usedTitle") }}</h2>

        <h3>{{ t("cookies.essentialTitle") }}</h3>
        <p>{{ t("cookies.essentialText") }}</p>

        <h3>{{ t("cookies.analyticsTitle") }}</h3>
        <p>{{ t("cookies.analyticsText") }}</p>

        <h2>{{ t("cookies.manageTitle") }}</h2>
        <p>{{ t("cookies.manageText1") }}</p>
        <p>{{ t("cookies.manageText2") }}</p>

        <div class="cookie-preferences">
          <p>
            <strong>{{ t("cookies.preferences.currentLabel") }}</strong>
            {{ currentConsentLabel }}
          </p>
          <div class="cookie-preferences-actions">
            <button type="button" class="btn-secondary" @click="reject">
              {{ t("cookies.preferences.reject") }}
            </button>
            <button type="button" class="btn-primary" @click="accept">
              {{ t("cookies.preferences.accept") }}
            </button>
            <button type="button" class="btn-secondary" @click="reset">
              {{ t("cookies.preferences.reset") }}
            </button>
          </div>
        </div>

        <h2>{{ t("cookies.changesTitle") }}</h2>
        <p>{{ t("cookies.changesText") }}</p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "#i18n";
import { useCookieConsent } from "~/composables/useCookieConsent";

const { t } = useI18n();
const { consent, accept, reject, reset } = useCookieConsent();

const currentConsentLabel = computed(() => {
  if (consent.value === "accepted") return t("cookies.preferences.accepted");
  if (consent.value === "rejected") return t("cookies.preferences.rejected");
  return t("cookies.preferences.unset");
});

useHead(() => ({
  title: t("cookies.seo.title"),
  meta: [{ name: "description", content: t("cookies.seo.description") }],
}));
</script>

<style scoped>
h2 {
  margin-top: 2rem;
  margin-bottom: 1rem;
}

.updated {
  margin-top: var(--space-250);
  margin-bottom: 2rem;
  color: var(--text-secondary);
  font-size: 0.95rem;
}

h3 {
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
}

p {
  color: var(--text-secondary);
  line-height: 1.8;
  margin-bottom: 1rem;
}

.cookie-preferences {
  margin: 1.5rem 0 2rem;
  padding: 1.25rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
}

.cookie-preferences p {
  margin-top: 0;
}

.cookie-preferences-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.btn-primary,
.btn-secondary {
  min-height: 42px;
  padding: 0.65rem 1rem;
  border-radius: 999px;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.btn-primary {
  border: 1px solid transparent;
  background: var(--accent);
  color: #111;
}

.btn-secondary {
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
}
</style>
