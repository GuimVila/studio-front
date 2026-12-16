<template>
  <section class="band" aria-labelledby="closing-title">
    <div class="container">
      <h2 id="closing-title" class="band__title closing__title">{{ $t("startToday.title") }}</h2>
      <p class="closing__text">{{ $t("startToday.subtitle") }}</p>
      <div class="closing__actions">
        <LocaleLink to="/contact" class="button button--primary">{{ $t("startToday.cta") }}</LocaleLink>
        <LocaleLink to="/services" class="link link--standalone">{{ $t("startToday.secondaryCta") }}</LocaleLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.closing__title {
  max-width: 22ch;
}

.closing__text {
  margin-top: var(--space-250);
  max-width: 62ch;
  font-size: var(--font-size-md);
  color: var(--content-secondary);
}

.closing__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-200) var(--space-400);
  margin-top: var(--space-400);
}
</style>
