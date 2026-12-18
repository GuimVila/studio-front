<template>
  <div class="container">
    <PageHeader :title="t('subscribeError.title')" />
    <header class="form-column">
      <p class="page-header__lead">{{ t("subscribeError.message") }}</p>
      <div class="button-row error-actions">
        <LocaleLink to="/subscribe" class="button button--primary">
          {{ t("subscribeError.actions.resubscribe") }}
        </LocaleLink>
        <LocaleLink to="/" class="button button--tertiary">
          {{ t("subscribeError.actions.backHome") }}
        </LocaleLink>
      </div>
    </header>
  </div>
</template>

<script setup>
import { useI18n } from "#i18n";

const { t } = useI18n();

useSeoMeta({
  title: () => t("subscribeError.seo.title"),
  description: () => t("subscribeError.seo.description"),
  robots: "noindex, follow",
});
</script>

<style scoped>
.error-actions {
  margin-top: var(--space-400);
}
</style>
