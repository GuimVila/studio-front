<template>
  <div class="page-wrapper">
    <div class="content-wrapper">
      <section class="about-hero">
        <h1 class="section-title heading-accent">{{ t("about.title") }}</h1>
      </section>

      <section class="about-story" :aria-label="t('about.title')">
        <div class="about-story-inner">
          <p
            v-for="(text, index) in aboutParagraphs"
            :key="index"
            class="about-copy"
          >
            {{ text }}
          </p>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from "vue-i18n";

const { t, tm, rt } = useI18n();

const aboutParagraphs = computed(() =>
  (tm("about.paragraphs") || []).map((p) => rt(p))
);

useHead(() => ({
  title: t("about.seo.title"),
  meta: [{ name: "description", content: t("about.seo.description") }],
}));
</script>

<style scoped>
.about-hero {
  max-width: 1100px;
  margin: 0 auto;
  padding: clamp(5.5rem, 10vw, 8rem) 2rem clamp(2.5rem, 5vw, 4rem);
  text-align: center;
}

.about-hero .section-title {
  margin-bottom: 0;
}

.about-story {
  max-width: 980px;
  margin: 0 auto;
  padding: 0 2rem clamp(5rem, 8vw, 7rem);
}

.about-story-inner {
  padding: clamp(1.5rem, 3vw, 2.5rem) 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.about-copy {
  max-width: 880px;
  margin: 0 auto;
  color: var(--text-secondary);
  font-size: clamp(1.02rem, 1.4vw, 1.16rem);
  font-weight: 500;
  line-height: 1.9;
  text-align: justify;
  text-align-last: left;
  hyphens: auto;
}

.about-copy + .about-copy {
  margin-top: clamp(1.75rem, 3vw, 2.5rem);
}

@media (max-width: 720px) {
  .about-hero {
    padding-top: 4.5rem;
  }

  .about-story {
    padding-inline: 1.25rem;
  }

  .about-story-inner {
    padding-block: 1.5rem;
  }

  .about-copy {
    text-align: left;
    hyphens: none;
  }
}
</style>
