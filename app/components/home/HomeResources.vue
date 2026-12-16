<template>
  <section class="band" aria-labelledby="learn-title">
    <div class="container">
      <header class="band__head">
        <h2 id="learn-title" class="band__title">{{ $t("homeResources.title") }}</h2>
        <p class="band__lead">{{ $t("homeResources.subtitle") }}</p>
      </header>

      <ul class="rows" role="list">
        <li v-for="item in items" :key="item.key" class="item">
          <span class="item__discipline">{{ $t(`homeResources.items.${item.key}.label`) }}</span>
          <h3 class="item__title">
            <NuxtLink v-if="item.path" :to="item.path" class="link">{{ $t(`homeResources.items.${item.key}.title`) }}</NuxtLink>
            <template v-else>{{ $t(`homeResources.items.${item.key}.title`) }}</template>
          </h3>
          <span class="item__status" :class="{ 'item__status--done': item.path }">
            {{ item.path ? $t("homePage.learn.published") : $t("homePage.learn.inProgress") }}
          </span>
        </li>
      </ul>

      <div class="progress">
        <div class="progress__bar" aria-hidden="true">
          <span :style="{ width: Math.max(1, (publishedCount / total) * 100) + '%' }" />
        </div>
        <span>{{ $t("homePage.learn.progress", { n: publishedCount, total }) }}</span>
      </div>

      <LocaleLink to="/resources/roadmap" class="link link--standalone learn__all">{{ $t("homeResources.ctaRoadmap") }}</LocaleLink>
    </div>
  </section>
</template>

<script setup>
import roadmap from "../../../data/roadmap.json";

const { locale } = useI18n();
const localePath = useLocalePath();
const total = (roadmap.nodes || []).length;

// Els tres recursos destacats de la Home i el seu número al roadmap
const featured = [
  { key: "start", seq: seqOf("FT-01") },
  { key: "mix", seq: seqOf("ME-01") },
  { key: "sound", seq: seqOf("DS-01") },
];
function seqOf(id) {
  return (roadmap.nodes || []).find((n) => n.id === id)?.seq;
}

// Només compta com a publicat el que té contingut en l'idioma actiu: mai s'enllaça una pàgina buida
const { data: published } = await useAsyncData(
  () => `home-published-${locale.value}`,
  async () => {
    const current = String(locale.value || "ca");
    const rows = await queryCollection("resources").select("path", "seq", "locale", "body").all();
    return (rows || [])
      .filter((row) => (row.locale || "ca") === current)
      .filter((row) => Array.isArray(row?.body?.value) && row.body.value.length > 0)
      .map(({ path, seq }) => ({ path, seq: Number(seq) }));
  },
  { default: () => [] },
);

const publishedCount = computed(() => published.value.length);
const items = computed(() =>
  featured.map((f) => {
    const doc = published.value.find((p) => p.seq === f.seq);
    return { ...f, path: doc ? localePath(doc.path) : null };
  }),
);
</script>

<style scoped>
.item {
  display: grid;
  grid-template-columns: 10rem 1fr auto;
  gap: var(--space-300);
  align-items: center;
  min-height: 3.5rem;
  padding-block: var(--space-100);
}

.item__discipline {
  color: var(--content-secondary);
  font-size: var(--font-size-sm);
}

.item__title {
  font-size: var(--font-size-base);
}

.item__title .link {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
}

.item__status {
  font-size: var(--font-size-sm);
  color: var(--content-secondary);
  white-space: nowrap;
}

.item__status--done {
  color: var(--content-primary);
  font-weight: var(--font-weight-semibold);
}

.progress {
  display: flex;
  align-items: center;
  gap: var(--space-200);
  margin-top: var(--space-300);
  font-size: var(--font-size-sm);
}

.progress__bar {
  flex: 0 1 18rem;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--surface-muted);
  overflow: hidden;
}

.progress__bar span {
  display: block;
  height: 100%;
  min-width: 6px;
  background: var(--content-primary);
}

.learn__all {
  margin-top: var(--space-200);
}

@media (max-width: 899px) {
  .item {
    grid-template-columns: 1fr auto;
    gap: 0 var(--space-200);
  }

  .item__discipline {
    grid-column: 1 / -1;
    order: 3;
    padding-bottom: var(--space-100);
  }
}
</style>
