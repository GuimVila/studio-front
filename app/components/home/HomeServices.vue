<template>
  <section class="band" aria-labelledby="services-title">
    <div class="container">
      <header class="band__head">
        <h2 id="services-title" class="band__title">{{ $t("whyMe.title") }}</h2>
      </header>

      <ul class="rows" role="list">
        <li v-for="item in items" :key="item.key" class="service">
          <NuxtImg
            class="service__photo"
            :src="item.image"
            alt=""
            width="320"
            height="240"
            format="webp"
            sizes="xs:200px md:320px"
            loading="lazy"
          />
          <h3 class="service__title">
            <LocaleLink :to="item.to" class="link">{{ $t(`whyMe.items.${item.key}.title`) }}</LocaleLink>
          </h3>
          <p class="service__text">{{ $t(`whyMe.items.${item.key}.description`) }}</p>
          <span class="service__price">{{ $t(`homePage.services.${item.price}`) }}</span>
        </li>
      </ul>

      <LocaleLink to="/services" class="link link--standalone service__all">{{ $t("hero.ctaSecondary") }}</LocaleLink>
    </div>
  </section>
</template>

<script setup>
const items = [
  { key: "mixing", to: "/services#mescla", image: "/images/estudi/rack-mescla.jpg", price: "mixingPrice" },
  { key: "recording", to: "/services#gravacio", image: "/images/estudi/microfon-gravacio.jpg", price: "recordingPrice" },
  // Foto: Techivation, Unsplash (llicència Unsplash), color retocat
  { key: "production", to: "/services#produccio", image: "/images/estudi/logic-produccio.jpg", price: "productionPrice" },
];
</script>

<style scoped>
.service {
  display: grid;
  grid-template-columns: 9rem 11rem 1fr auto;
  gap: var(--space-300);
  align-items: center;
  padding-block: var(--space-250);
}

.service__photo {
  display: block;
  width: 9rem;
  height: 6.75rem;
  object-fit: cover;
  border-radius: var(--radius-md);
}

.service__title {
  font-size: var(--font-size-lg);
}

.service__title .link {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
}

.service__text {
  color: var(--content-secondary);
  max-width: 58ch;
}

.service__price {
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.service__all {
  margin-top: var(--space-300);
}

@media (max-width: 899px) {
  .service {
    grid-template-columns: 6rem 1fr auto;
    gap: var(--space-100) var(--space-200);
    align-items: start;
  }

  .service__photo {
    width: 6rem;
    height: 4.5rem;
    grid-row: span 2;
  }

  .service__text {
    grid-column: 2 / -1;
  }
}
</style>
