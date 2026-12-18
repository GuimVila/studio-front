<template>
  <div>
    <section class="page-header">
      <div class="container">
        <h1 class="page-header__title">{{ t("terms.title") }}</h1>
        <p class="updated">{{ t("terms.updated") }}</p>
        <p>{{ t("terms.intro") }}</p>

        <h2>{{ t("terms.sections.identity.title") }}</h2>
        <p>{{ t("terms.sections.identity.text") }}</p>

        <h2>{{ t("terms.sections.use.title") }}</h2>
        <ul>
          <li>{{ t("terms.sections.use.items.0") }}</li>
          <li>{{ t("terms.sections.use.items.1") }}</li>
        </ul>

        <h2>{{ t("terms.sections.ip.title") }}</h2>
        <p>{{ t("terms.sections.ip.text") }}</p>

        <h2>{{ t("terms.sections.liability.title") }}</h2>
        <p>{{ t("terms.sections.liability.text") }}</p>

        <h2>{{ t("terms.sections.links.title") }}</h2>
        <p>{{ t("terms.sections.links.text") }}</p>

        <h2>{{ t("terms.sections.changes.title") }}</h2>
        <p>{{ t("terms.sections.changes.text") }}</p>

        <h2>{{ t("terms.sections.law.title") }}</h2>
        <p>{{ t("terms.sections.law.text") }}</p>

        <h2>{{ t("terms.sections.contact.title") }}</h2>
        <p>
          {{ t("terms.sections.contact.text") }}
          <a href="mailto:info@guillemvila.com">info@guillemvila.com</a>.
        </p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { useI18n } from "#i18n";
const { t } = useI18n();

useHead(() => ({
  title: t("terms.seo.title"),
  meta: [{ name: "description", content: t("terms.seo.description") }],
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

p,
li {
  color: var(--text-secondary);
  line-height: 1.8;
  margin-bottom: 1rem;
}

ul {
  padding-left: 1.5rem;
  list-style: none;
}

a {
  color: inherit;
  text-decoration: underline;
}
</style>
