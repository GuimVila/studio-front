<template>
  <div class="container hero-wrap">
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero__text">
        <h1 id="hero-title" class="hero__title">{{ $t("hero.title") }}</h1>
        <p class="hero__lead">{{ $t("hero.subtitle") }}</p>
        <ul class="hero__price" role="list" :aria-label="$t('homePage.hero.priceLabel')">
          <li class="hero__price-main">{{ $t("homePage.hero.price") }}</li>
          <li>{{ $t("homePage.hero.revisions") }}</li>
          <li>{{ $t("homePage.hero.delivery") }}</li>
        </ul>
        <div class="hero__actions">
          <LocaleLink to="/contact" class="button button--primary">{{ $t("hero.ctaPrimary") }}</LocaleLink>
          <LocaleLink to="/services" class="link link--standalone">{{ $t("hero.ctaSecondary") }}</LocaleLink>
        </div>
      </div>
      <HomeListen />
    </section>

    <figure class="studio">
      <NuxtImg
        class="studio__photo"
        src="/images/estudi/sala-gravacio.jpg"
        :alt="$t('homePage.studio.alt')"
        width="1537"
        height="1023"
        format="webp"
        sizes="xs:100vw sm:100vw md:100vw lg:100vw xl:1200px"
        loading="eager"
        fetchpriority="high"
        preload
      />
      <figcaption class="studio__caption">{{ $t("homePage.studio.caption") }}</figcaption>
    </figure>
  </div>
</template>

<script setup>
import HomeListen from "~/components/home/HomeListen.vue";
</script>

<style scoped>
.hero-wrap {
  padding-top: var(--header-height);
}

.hero {
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  gap: clamp(var(--space-400), 5vw, 4.5rem);
  align-items: center;
  padding-block: clamp(var(--space-600), 7vw, 5.5rem) clamp(var(--space-500), 5vw, var(--space-800));
}

.hero__title {
  font-size: var(--font-size-display);
  line-height: 1;
  letter-spacing: var(--tracking-display);
  max-width: 12ch;
}

.hero__lead {
  margin-top: var(--space-250);
  max-width: 52ch;
  font-size: var(--font-size-md);
  color: var(--content-secondary);
}

.hero__price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-075) var(--space-300);
  margin: var(--space-400) 0 0;
  padding: 0;
  list-style: none;
  color: var(--content-secondary);
}

.hero__price-main {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  color: var(--content-primary);
  font-variant-numeric: tabular-nums;
}

.hero__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-200) var(--space-400);
  margin-top: var(--space-400);
}

.studio {
  margin: 0;
}

.studio__photo {
  display: block;
  width: 100%;
  height: clamp(15rem, 36vw, 30rem);
  object-fit: cover;
  object-position: 50% 62%;
  border-radius: var(--radius-lg);
  background: var(--surface-muted);
}

.studio__caption {
  margin-top: var(--space-150);
  font-size: var(--font-size-sm);
  color: var(--content-secondary);
}

@media (max-width: 899px) {
  .hero {
    grid-template-columns: 1fr;
  }

  .studio__photo {
    height: 16rem;
  }
}
</style>
