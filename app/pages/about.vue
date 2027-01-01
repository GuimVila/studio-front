<template>
  <div>
    <div class="container"><PageHeader :title="t('about.title')" /></div>

    <!-- Maqueta aprovada (03-sobre-mi): el retrat fix a l'esquerra i la lectura a la dreta -->
    <div class="container about">
      <img
        class="about__portrait"
        src="/images/about/portrait.webp"
        :alt="t('about.photoAlt')"
        width="1037"
        height="1367"
        decoding="async"
        fetchpriority="high"
      />

      <div class="about__story">
        <p v-for="(text, index) in paragraphs" :key="index">{{ text }}</p>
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
  display: block;
  width: 100%;
  /* the file is 1037 px wide: never show it larger than half of that, so it stays sharp on dense screens */
  max-width: 32.4rem;
  height: auto;
  border-radius: var(--radius-md);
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

/* between phone and desktop the two columns stay, with a narrower portrait */
@media (max-width: 899px) {
  .about {
    grid-template-columns: minmax(12rem, 2fr) 3fr;
    gap: clamp(1.5rem, 5vw, 2.5rem);
  }

  .about__story p {
    font-size: 1.05rem;
  }
}

/* phone: one column, the portrait takes the full width */
@media (max-width: 639px) {
  .about {
    grid-template-columns: 1fr;
  }

  .about__portrait {
    position: static;
  }
}

/* a portrait taller than the window must scroll with the page, not stick half hidden */
@media (max-height: 760px) {
  .about__portrait {
    position: static;
  }
}
</style>
