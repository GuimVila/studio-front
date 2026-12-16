<template>
  <header class="page-header container">
    <h1 class="page-header__title">{{ t(`${ns}.title`) }}</h1>
    <p class="page-header__lead">{{ t(`${ns}.lead`) }}</p>

    <section class="empty" :aria-labelledby="`${ns}-empty-title`">
      <h2 :id="`${ns}-empty-title`" class="empty__title">{{ t(`${ns}.emptyTitle`) }}</h2>
      <p class="empty__text">{{ t(`${ns}.emptyText`) }}</p>
      <div class="button-row empty__actions">
        <LocaleLink to="/contact" class="button button--primary">
          {{ t(`${ns}.contact`) }}
        </LocaleLink>
        <a
          class="button button--secondary"
          href="https://youtube.com/@guillemvila"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ t(`${ns}.listen`) }}
        </a>
      </div>
    </section>
  </header>
</template>

<script setup>
// Pàgina sense contingut encara: no s'indexa fins que en tingui.
const props = defineProps({ ns: { type: String, required: true } });
const { t } = useI18n();

useSeoMeta({
  title: () => t(`${props.ns}.title`),
  description: () => t(`${props.ns}.seoDescription`),
  robots: "noindex, follow",
});
</script>

<style scoped>
.empty {
  max-width: 46rem;
  margin-top: var(--space-600);
  padding: var(--space-500);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-lg);
}

.empty__title {
  font-size: var(--font-size-xl);
}

.empty__text {
  margin-top: var(--space-100);
  color: var(--content-secondary);
}

.empty__actions {
  margin-top: var(--space-300);
}

@media (max-width: 599px) {
  .empty {
    padding: var(--space-300);
  }
}
</style>
