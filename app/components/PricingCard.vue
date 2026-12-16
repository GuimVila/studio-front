<template>
  <li class="rate">
    <h3 class="rate__title">
      {{ title }}
      <span v-if="badge" class="tag tag--accent">{{ badge }}</span>
    </h3>

    <ul class="rate__features">
      <li v-for="(feature, i) in features" :key="i">{{ feature }}</li>
    </ul>

    <div class="rate__price">
      <p class="rate__amount">
        {{ price }}<span v-if="unit" class="rate__unit"> {{ unit }}</span>
      </p>
      <NuxtLink
        :to="link"
        class="button"
        :class="featured ? 'button--primary' : 'button--secondary'"
      >
        {{ button }}<span class="visually-hidden">: {{ title }}</span>
      </NuxtLink>
    </div>
  </li>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  price: { type: [String, Number], required: true },
  unit: { type: String, default: "" },
  features: { type: Array, default: () => [] },
  link: { type: String, default: "/contact" },
  button: { type: String, default: "Contactar" },
  badge: { type: String, default: "" },
  featured: { type: Boolean, default: false },
});
</script>

<style scoped>
.rate {
  display: grid;
  grid-template-columns: minmax(14rem, 4fr) 6fr minmax(11rem, auto);
  gap: var(--space-400);
  padding-block: var(--space-400);
  border-bottom: 1px solid var(--border-default);
}

.rate__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-content: start;
  gap: var(--space-100);
}

.rate__features {
  columns: 2;
  column-gap: var(--space-400);
  padding-left: var(--space-250);
  font-size: var(--font-size-sm);
  color: var(--content-secondary);
}

.rate__features li {
  break-inside: avoid;
  margin-bottom: var(--space-075);
}

.rate__features li::marker {
  color: var(--accent-text);
}

.rate__price {
  display: grid;
  justify-items: end;
  align-content: start;
  gap: var(--space-150);
  text-align: right;
}

.rate__amount {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  letter-spacing: var(--tracking-title);
  font-variant-numeric: tabular-nums;
}

.rate__unit {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-regular);
  color: var(--content-secondary);
}

@media (max-width: 899px) {
  .rate {
    grid-template-columns: 1fr;
    gap: var(--space-200);
  }

  .rate__features {
    columns: 1;
  }

  .rate__price {
    grid-auto-flow: column;
    justify-content: space-between;
    align-items: center;
    justify-items: start;
    text-align: left;
  }
}
</style>
