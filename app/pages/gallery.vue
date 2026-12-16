<template>
  <div>
    <header class="page-header container">
      <h1 class="page-header__title">{{ t("gallery.title") }}</h1>
      <p class="page-header__lead">{{ t("gallery.subtitle") }}</p>
    </header>

    <ul class="container gallery" role="list">
      <li v-for="(img, i) in images" :key="img.src" class="gallery__item">
        <figure class="gallery__figure">
          <NuxtImg
            class="gallery__photo"
            :src="img.src"
            alt=""
            format="webp"
            :sizes="i === 0 ? 'xs:100vw sm:100vw md:100vw lg:58vw xl:58vw' : 'xs:100vw sm:100vw md:100vw lg:42vw xl:42vw'"
            :loading="i < 3 ? 'eager' : 'lazy'"
            :fetchpriority="i === 0 ? 'high' : 'auto'"
          />
          <figcaption class="gallery__caption">{{ img.alt }}</figcaption>
        </figure>
      </li>
    </ul>
  </div>
</template>

<script setup>
const { t } = useI18n();

// La llegenda fa de text alternatiu: la imatge porta alt="" per no repetir-la
const images = computed(() => [
  { src: "/images/services/produccio.png", alt: t("gallery.images.controlRoom") },
  { src: "/images/services/mescla.png", alt: t("gallery.images.analogRack") },
  { src: "/images/foto3_galeria.jpg", alt: t("gallery.images.instruments") },
  { src: "/images/services/gravacio.png", alt: t("gallery.images.gearDetail") },
  { src: "/images/foto7_galeria.jpg", alt: t("gallery.images.acousticTreatment") },
]);

useSeoMeta({
  title: () => t("gallery.seo.title"),
  description: () => t("gallery.seo.description"),
});
</script>

<style scoped>
.gallery {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: var(--space-200);
}

.gallery__item {
  grid-column: span 6;
  min-height: 20rem;
}

.gallery__item:nth-child(1) {
  grid-column: span 7;
  grid-row: span 2;
}

.gallery__item:nth-child(2),
.gallery__item:nth-child(3) {
  grid-column: span 5;
}

.gallery__figure {
  position: relative;
  height: 100%;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--surface-muted);
}

.gallery__photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.gallery__caption {
  position: absolute;
  inset: auto 0 0;
  padding: var(--space-600) var(--space-250) var(--space-200);
  font-weight: var(--font-weight-semibold);
  color: var(--on-photo);
  background: linear-gradient(0deg, var(--scrim-strong), var(--scrim-none));
}

@media (max-width: 759px) {
  .gallery {
    grid-template-columns: 1fr;
  }

  .gallery__item:nth-child(n) {
    grid-column: auto;
    grid-row: auto;
    min-height: 0;
    aspect-ratio: 4 / 3;
  }
}
</style>
