<template>
  <div>
    <header class="page-header container">
      <h1 class="page-header__title">{{ t("about.title") }}</h1>
      <p class="page-header__lead">{{ t("about.subtitle") }}</p>
    </header>

    <!-- Maqueta aprovada (03-sobre-mi): el retrat fix a l'esquerra i la lectura a la dreta -->
    <div class="container about">
      <!-- Pendent: foto del propietari. Fins aleshores, espai marcat. -->
      <div class="about__portrait placeholder" aria-hidden="true">
        <span>{{ t("about.photoPlaceholder") }}</span>
      </div>

      <div class="about__story">
        <p v-for="(text, index) in paragraphs" :key="index">{{ text }}</p>

        <div class="about__actions">
          <LocaleLink to="/contact" class="button button--primary">
            {{ t("hero.ctaPrimary") }}
          </LocaleLink>
          <LocaleLink to="/services" class="link link--standalone">
            {{ t("hero.ctaSecondary") }}
          </LocaleLink>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
const { t, tm, rt } = useI18n();

const paragraphs = computed(() => (tm("about.paragraphs") || []).map((p) => rt(p)));

useSeoMeta({
  title: () => t("about.seo.title"),
  description: () => t("about.seo.description"),
});
</script>

<style scoped>
.about {
  display: grid;
  grid-template-columns: minmax(16rem, 5fr) 7fr;
  gap: clamp(2.5rem, 6vw, 6rem);
  align-items: start;
  margin-top: clamp(1rem, 2vw, 1.5rem);
}

.about__portrait {
  position: sticky;
  top: calc(var(--header-height) + var(--space-400));
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 5;
  border-radius: var(--radius-md);
  background: var(--surface-highlight);
  color: var(--content-secondary);
}

.about__story {
  max-width: 38rem;
}

.about__story p {
  font-size: 1.125rem;
  line-height: 1.7;
  color: var(--content-secondary);
}

.about__story p + p {
  margin-top: var(--space-300);
}

.about__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-200) var(--space-400);
  margin-top: var(--space-600);
  padding-top: var(--space-400);
  border-top: 1px solid var(--border-default);
}

.about__actions .button {
  min-height: 3rem;
}

@media (max-width: 899px) {
  .about {
    grid-template-columns: 1fr;
  }

  .about__portrait {
    position: static;
    width: min(70%, 16rem);
  }

  .about__story p {
    font-size: 1.05rem;
  }
}
</style>
