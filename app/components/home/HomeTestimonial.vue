<template>
  <section class="band" aria-labelledby="testimonial-title">
    <div class="container">
      <h2 id="testimonial-title" class="visually-hidden">{{ $t("homePage.testimonial.title") }}</h2>
      <blockquote class="quote placeholder">
        <p class="quote__text">“{{ $t("homePage.testimonial.quote") }}”</p>
        <footer class="quote__author">{{ $t("homePage.testimonial.author") }}</footer>
      </blockquote>
    </div>
  </section>
</template>

<style scoped>
.quote {
  margin: 0;
}

.quote__text {
  max-width: 34ch;
  font-size: var(--font-size-2xl);
  line-height: 1.3;
  font-weight: var(--font-weight-medium);
  letter-spacing: -0.01em;
  color: var(--content-primary);
}

.quote__author {
  margin-top: var(--space-200);
  color: var(--content-secondary);
}
</style>
