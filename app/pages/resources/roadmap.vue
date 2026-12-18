<template>
  <div class="container guide">
    <!-- Approved (proposta Guia d'estudi): not an index; it says what to read now, one article at a time -->
    <PageHeader :title="t('readingProgress.roadmap.eyebrow')">
      <template #aside>
        <ResourcesFormat current="guide" />
      </template>
    </PageHeader>

    <!-- what you want to learn: the topics, on or off -->
    <section class="topics" aria-labelledby="topics-title">
      <h2 id="topics-title" class="topics__title">{{ t("resourcesHub.guide.topicsTitle") }}</h2>
      <div class="topics__list">
        <button
          v-for="d in disciplines"
          :key="d.slug"
          type="button"
          class="topic"
          :aria-pressed="chosen.has(d.slug)"
          @click="toggleTopic(d.slug)"
        >{{ d.label }}</button>
      </div>
    </section>

    <!-- the one article to read now -->
    <section v-if="now" class="now" aria-labelledby="now-title">
      <p class="now__meta">
        <span class="num">{{ now.seq }}</span>{{ labelOf(now) }} · {{ t("readingProgress.roadmap.guide.minutes", { count: now.estMinutes || 20 }) }}
      </p>
      <h2 id="now-title" class="now__title">{{ titleOf(now) }}</h2>
      <div class="now__actions">
        <template v-if="isOpen(now)">
          <NuxtLink class="button button--primary" :to="linkOf(now)">{{ t("readingProgress.roadmap.guide.openArticle") }}</NuxtLink>
          <button type="button" class="now__done" @click="setRead(now.path, true)">{{ t("readingProgress.article.markRead") }}</button>
        </template>
        <span v-else class="soon">{{ t("readingProgress.roadmap.guide.comingSoon") }}</span>
      </div>
    </section>
    <section v-else class="now">
      <h2 class="now__title">{{ t("readingProgress.roadmap.guide.allDoneTitle") }}</h2>
      <p class="now__meta">{{ t("readingProgress.roadmap.guide.allDoneBody") }}</p>
    </section>

    <!-- the next three, and no more -->
    <section v-if="after.length" class="after" aria-labelledby="after-title">
      <h2 id="after-title" class="after__title">{{ t("resourcesHub.guide.after") }}</h2>
      <ol class="after__list" role="list">
        <li v-for="n in after" :key="n.id">
          <span class="num">{{ n.seq }}</span>
          <NuxtLink v-if="isOpen(n)" :to="linkOf(n)">{{ titleOf(n) }}</NuxtLink>
          <span v-else class="soon">{{ titleOf(n) }} ({{ t("readingProgress.roadmap.guide.comingSoon") }})</span>
        </li>
      </ol>
    </section>

    <!-- coming from a video: look a concept up -->
    <section class="search">
      <label class="search__label" for="guide-search">{{ t("readingProgress.roadmap.guide.searchLabel") }}</label>
      <input
        id="guide-search"
        v-model="query"
        type="search"
        autocomplete="off"
        :placeholder="t('readingProgress.roadmap.guide.searchPlaceholder')"
      >
      <ol v-if="query.trim()" class="after__list search__results" role="list" aria-live="polite">
        <li v-for="n in results" :key="n.id">
          <span class="num">{{ n.seq }}</span>
          <NuxtLink v-if="isOpen(n)" :to="linkOf(n)">{{ titleOf(n) }}</NuxtLink>
          <span v-else class="soon">{{ titleOf(n) }} ({{ t("readingProgress.roadmap.guide.comingSoon") }})</span>
        </li>
        <li v-if="!results.length" class="soon">{{ t("readingProgress.roadmap.guide.emptyTitle") }}</li>
      </ol>
    </section>

    <p class="progress">
      {{ t("resourcesHub.hub.countOf", { read: readInPool, total: pool.length }) }}
      <button v-if="readInPool" type="button" @click="reset(pool.map((n) => n.path))">{{ t("readingProgress.roadmap.guide.reset") }}</button>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n, useLocalePath } from "#i18n";
import { resourceCategoryLabel, resourceCategorySlug } from "~/utils/resourceCategories";
import { localizedResourceTitle } from "~/utils/resourceLocales";
import roadmap from "../../../data/roadmap.json";

type Node = {
  id: string; seq: number; title: string; module: string; path: string; category: string;
  categorySlug?: string; estMinutes?: number; objective?: string; tags?: string[] | string;
};

const { locale, t } = useI18n();
const localePath = useLocalePath();

useSeoMeta({
  title: () => t("readingProgress.roadmap.eyebrow"),
  description: () => t("resourcesHub.intro"),
});

const ORDER = ["fonaments", "llenguatge-musical", "harmonia", "produccio", "gravacio", "edicio", "mescla", "disseny-de-so"];
const nodes = ((roadmap as { nodes: Node[] }).nodes || []).slice().sort((a, b) => a.seq - b.seq);
const slugOf = (n: Node) => resourceCategorySlug(n.categorySlug || n.category) || "";
const labelOf = (n: Node) => resourceCategoryLabel(slugOf(n), t);
const titleOf = (n: Node) => localizedResourceTitle(n, locale.value);

const disciplines = computed(() =>
  ORDER.filter((slug) => nodes.some((n) => slugOf(n) === slug)).map((slug) => ({ slug, label: resourceCategoryLabel(slug, t) })),
);

// which articles are published: the ones whose page has a body, in this language or in Catalan
const { data: docs, refresh } = await useAsyncData(
  "resources-guide-docs",
  () => queryCollection("resources").select("path", "canonicalPath", "locale", "body").all(),
  { default: () => [] },
);
onMounted(() => {
  if (!(docs.value || []).length) refresh();
});

const published = computed(() => {
  const map = new Map<string, { path: string; locale: string }[]>();
  for (const d of docs.value || []) {
    const body = (d as { body?: { value?: unknown[] } }).body;
    if (!Array.isArray(body?.value) || !body.value.length) continue;
    const key = String((d as { canonicalPath?: string }).canonicalPath || d.path);
    const list = map.get(key) || [];
    list.push({ path: String(d.path), locale: String((d as { locale?: string }).locale || "ca") });
    map.set(key, list);
  }
  return map;
});
const isOpen = (n: Node) => published.value.has(n.path);
function linkOf(n: Node) {
  const list = published.value.get(n.path) || [];
  const mine = list.find((x) => x.locale === locale.value) || list[0];
  return localePath(mine?.path || n.path);
}

const { isRead, setRead, reset } = useReadingProgress("article");

// the topics you want: remembered; all of them until you choose
const TOPICS_KEY = "guillem-guide-topics";
const chosen = ref(new Set<string>(ORDER));
onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(TOPICS_KEY) || "null");
    if (Array.isArray(saved) && saved.length) chosen.value = new Set(saved);
  } catch {
    /* keep all topics */
  }
});
function toggleTopic(slug: string) {
  const next = new Set(chosen.value);
  if (next.has(slug)) {
    if (next.size === 1) return; // at least one topic stays on
    next.delete(slug);
  } else {
    next.add(slug);
  }
  chosen.value = next;
  localStorage.setItem(TOPICS_KEY, JSON.stringify([...next]));
}

const pool = computed(() => nodes.filter((n) => chosen.value.has(slugOf(n))));
const unread = computed(() => pool.value.filter((n) => !isRead(n.path)));
// now: the first unread article you can open (or, if none is out yet, the next one coming); after: the three that follow it
const now = computed(() => unread.value.find((n) => isOpen(n)) || unread.value[0] || null);
const after = computed(() => {
  const from = now.value ? unread.value.indexOf(now.value) + 1 : 0;
  return unread.value.slice(from, from + 3);
});
const readInPool = computed(() => pool.value.filter((n) => isRead(n.path)).length);

const query = ref("");
const results = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return [];
  return nodes
    .filter((n) =>
      [titleOf(n), n.title, n.module, n.objective, Array.isArray(n.tags) ? n.tags.join(" ") : n.tags, labelOf(n)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    )
    .slice(0, 8);
});
</script>

<style scoped>
.guide {
  padding-bottom: clamp(4rem, 8vw, 6rem);
}

.topics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  margin-top: 0.25rem;
}

.topics__title,
.after__title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0;
  color: var(--content-secondary);
}

.topics__list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.topic {
  min-height: 2.25rem;
  padding: 0 0.85rem;
  border: 1px solid var(--border-default);
  border-radius: 999px;
  background: none;
  color: var(--content-secondary);
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
}

.topic[aria-pressed="true"] {
  border-color: var(--content-primary);
  color: var(--content-primary);
}

/* the article to read now: the one big thing on the page */
.now {
  margin-top: clamp(3rem, 7vw, 5.5rem);
  max-width: 46rem;
}

.now__meta {
  display: flex;
  align-items: baseline;
  margin: 0;
  color: var(--content-secondary);
}

.now__title {
  margin: 0.5rem 0 0;
  font-size: clamp(1.9rem, 4vw, 3rem);
  font-weight: 650;
  line-height: 1.12;
  letter-spacing: -0.02em;
}

.now__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.5rem;
  margin-top: 1.75rem;
}

.now__done,
.progress button {
  padding: 0;
  border: 0;
  background: none;
  color: var(--content-secondary);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.now__done {
  min-height: 2.75rem;
}

.after,
.search {
  margin-top: clamp(3rem, 6vw, 4.5rem);
  max-width: 46rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-default);
}

.after__list {
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}

.after__list li {
  display: flex;
  gap: 0.9rem;
  align-items: baseline;
  padding: 0.45rem 0;
}

.after__list a {
  color: var(--content-primary);
  text-underline-offset: 3px;
}

.num {
  flex: none;
  min-width: 2.2rem;
  color: var(--content-secondary);
  font-variant-numeric: tabular-nums;
}

.soon {
  color: var(--content-secondary);
}

.search__label {
  display: block;
  margin-bottom: 0.6rem;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--content-secondary);
}

.search input {
  width: 100%;
  min-height: 3rem;
  background: var(--surface-page);
}

.progress {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin-top: 2.5rem;
  color: var(--content-secondary);
  font-size: 0.9rem;
}
</style>
