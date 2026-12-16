<template>
  <section class="band" aria-labelledby="process-title">
    <div class="container">
      <header class="band__head">
        <h2 id="process-title" class="band__title">{{ $t("homePage.process.title") }}</h2>
        <p class="band__lead">{{ $t("homePage.process.lead") }}</p>
      </header>

      <ol class="steps" role="list">
        <li v-for="(step, i) in steps" :key="i" class="step">
          <span class="step__n" aria-hidden="true">{{ i + 1 }}</span>
          <h3 class="step__title">{{ step.title }}</h3>
          <p class="step__text">{{ step.text }}</p>
        </li>
      </ol>

      <ul class="terms" role="list" :aria-label="$t('homePage.process.conditionsLabel')">
        <li>{{ $t("homePage.process.revisions") }}</li>
        <li>{{ $t("homePage.process.delivery") }}</li>
        <li>{{ $t("homePage.process.response") }}</li>
      </ul>
    </div>
  </section>
</template>

<script setup>
const { tm, rt } = useI18n();
const steps = computed(() => (tm("homePage.process.steps") || []).map((s) => ({ title: rt(s.title), text: rt(s.text) })));
</script>

<style scoped>
.steps {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--space-400);
  margin: 0;
  padding: 0;
  list-style: none;
}

.step {
  border-top: 2px solid var(--content-primary);
  padding-top: var(--space-200);
}

.step__n {
  display: block;
  margin-bottom: var(--space-100);
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
}

.step__title {
  font-size: var(--font-size-md);
}

.step__text {
  margin-top: var(--space-075);
  color: var(--content-secondary);
}

.terms {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-100) var(--space-500);
  margin: var(--space-500) 0 0;
  padding: var(--space-250) 0 0;
  list-style: none;
  border-top: 1px solid var(--border-default);
  font-weight: var(--font-weight-semibold);
}

@media (max-width: 899px) {
  .steps {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 560px) {
  .steps {
    grid-template-columns: 1fr;
  }
}
</style>
