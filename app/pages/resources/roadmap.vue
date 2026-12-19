<template>
  <div class="container guide">
    <!-- Approved (maqueta 53, seven stages since 18-12-2026): blocs by module, each bloc in four moments -->
    <PageHeader :title="t('readingProgress.roadmap.eyebrow')">
      <template #aside>
        <ResourcesFormat current="guide" />
      </template>
    </PageHeader>

    <template v-if="current">
      <section class="bloc" aria-labelledby="bloc-title">
        <!-- approved (maqueta 56): one line of context, the title, and the contents as a subtitle -->
        <p class="bloc__meta">{{ current.bloc.area }} · {{ g("stage", { n: current.stage + 1 }) }}</p>
        <h2 id="bloc-title" class="bloc__title">{{ current.bloc.name }}</h2>
        <p v-if="BLOC_CONTENTS[current.bloc.name]" class="bloc__contents">{{ BLOC_CONTENTS[current.bloc.name] }}</p>

        <ol class="moments" role="list">
          <li>
            <h3><span class="step">1</span>{{ g("know") }}</h3>
            <div>
              <p><span class="pending">[{{ g("knowPending") }}]</span></p>
              <p class="row">
                <button type="button" class="text-button" disabled>{{ g("check") }}</button>
                <span class="note">{{ g("skipNote") }}</span>
              </p>
            </div>
          </li>
          <li>
            <h3><span class="step">2</span>{{ g("learn") }}</h3>
            <ol class="articles" role="list">
              <li
                v-for="(n, i) in current.bloc.learn"
                :key="n.id"
                :class="{ 'is-read': isRead(n.path), 'is-now': n === current.article }"
              >
                <span class="num">{{ i + 1 }}</span>
                <div>
                  <NuxtLink v-if="isOpen(n)" :to="linkOf(n)">{{ titleOf(n) }}</NuxtLink>
                  <span v-else class="soon">{{ titleOf(n) }} ({{ t("readingProgress.roadmap.guide.comingSoon") }})</span>
                  <p class="why">{{ whyOf(n) }}</p>
                  <p v-if="n === current.article && isOpen(n)" class="actions">
                    <NuxtLink class="button button--primary" :to="linkOf(n)">{{ t("readingProgress.roadmap.guide.openArticle") }}</NuxtLink>
                    <button type="button" class="text-button" @click="setRead(n.path, true)">{{ t("readingProgress.article.markRead") }}</button>
                  </p>
                </div>
                <span v-if="isRead(n.path)" class="mark" :aria-label="g('read')">✓</span>
                <span v-else-if="n === current.article && !isOpen(n)" class="here">{{ g("now") }}</span>
              </li>
            </ol>
          </li>
          <li>
            <h3><span class="step">3</span>{{ g("learned") }}</h3>
            <div v-if="current.bloc.summary" :class="{ 'is-now': current.bloc.summary === current.article }">
              <NuxtLink v-if="isOpen(current.bloc.summary)" :to="linkOf(current.bloc.summary)">{{ titleOf(current.bloc.summary) }}</NuxtLink>
              <span v-else class="soon">{{ titleOf(current.bloc.summary) }} ({{ t("readingProgress.roadmap.guide.comingSoon") }})</span>
              <span v-if="isRead(current.bloc.summary.path)" class="mark" :aria-label="g('read')"> ✓</span>
              <p class="why">{{ whyOf(current.bloc.summary) }}</p>
              <p v-if="current.bloc.summary === current.article && isOpen(current.bloc.summary)" class="actions">
                <NuxtLink class="button button--primary" :to="linkOf(current.bloc.summary)">{{ t("readingProgress.roadmap.guide.openArticle") }}</NuxtLink>
                <button type="button" class="text-button" @click="setRead(current.bloc.summary.path, true)">{{ t("readingProgress.article.markRead") }}</button>
              </p>
            </div>
          </li>
          <li>
            <h3><span class="step">4</span>{{ g("apply") }}</h3>
            <div>
              <p><span class="pending">[{{ g("applyTask") }}]</span></p>
              <p><span class="pending">[{{ g("applyRubric") }}]</span></p>
            </div>
          </li>
        </ol>
      </section>

      <!-- every stage the same: a line that folds open to show its blocs; the current stage starts open -->
      <section class="stages">
        <details v-for="(st, si) in stages" :key="si" class="stages__item" :open="si === current.stage">
          <summary>
            <span class="num">{{ si + 1 }}</span>
            <span>{{ g("stage", { n: si + 1 }) }} · {{ stageName(si) }}</span>
            <span class="stages__count">{{ g("blocs", { count: st.length }) }}</span>
          </summary>
          <ol class="blocs" role="list">
            <li v-for="(b, i) in st" :key="b.name" :class="{ 'is-read': blocDone(b), 'is-now': b === current.bloc }">
              <span class="num">{{ i + 1 }}</span>
              <span class="blocs__name">{{ b.name }}</span>
              <span class="blocs__area">{{ b.area }}</span>
              <span v-if="blocDone(b)" class="mark" :aria-label="g('done')">✓</span>
              <span v-else-if="b === current.bloc" class="here">{{ g("now") }}</span>
            </li>
          </ol>
        </details>
      </section>
    </template>

    <section v-else class="bloc">
      <h2 class="bloc__title">{{ t("readingProgress.roadmap.guide.allDoneTitle") }}</h2>
      <p class="bloc__meta">{{ t("readingProgress.roadmap.guide.allDoneBody") }}</p>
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
      <ol v-if="query.trim()" class="results" role="list" aria-live="polite">
        <li v-for="n in results" :key="n.id">
          <NuxtLink v-if="isOpen(n)" :to="linkOf(n)">{{ titleOf(n) }}</NuxtLink>
          <span v-else class="soon">{{ titleOf(n) }} ({{ t("readingProgress.roadmap.guide.comingSoon") }})</span>
        </li>
        <li v-if="!results.length" class="soon">{{ t("readingProgress.roadmap.guide.emptyTitle") }}</li>
      </ol>
    </section>

    <p class="progress">
      {{ t("resourcesHub.hub.countOf", { read: readInPool, total: pool.length }) }}
      <button v-if="readInPool" type="button" class="text-button" @click="reset(pool.map((n) => n.path))">{{ t("readingProgress.roadmap.guide.reset") }}</button>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n, useLocalePath } from "#i18n";
import { resourceCategoryLabel, resourceCategorySlug } from "~/utils/resourceCategories";
import { localizedResourceSummary, localizedResourceTitle } from "~/utils/resourceLocales";
import { BLOC_CONTENTS, GUIDE_STAGES, isPackTitle, isSummaryTitle } from "~/utils/guideStages";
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

const nodes = ((roadmap as { nodes: Node[] }).nodes || []).slice().sort((a, b) => a.seq - b.seq);
const slugOf = (n: Node) => resourceCategorySlug(n.categorySlug || n.category) || "";
const labelOf = (n: Node) => resourceCategoryLabel(slugOf(n), t);
const titleOf = (n: Node) => localizedResourceTitle(n, locale.value);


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

const g = (key: string, params?: Record<string, unknown>) => t(`resourcesHub.guide.${key}`, params || {});
const stageName = (i: number) => t(`resourcesHub.guide.stageNames.${i}`);
const whyOf = (n: Node) => localizedResourceSummary(n, locale.value);

// the stages: each bloc is a roadmap module, its articles in order, its summary apart, no premium pack
type Bloc = { name: string; area: string; learn: Node[]; summary: Node | null; count: number };
const stages: Bloc[][] = GUIDE_STAGES.map((names) =>
  names
    .map((name) => {
      const all = nodes.filter((n) => n.module === name);
      const learn = all.filter((n) => !isSummaryTitle(n.title) && !isPackTitle(n.title));
      const summary = all.find((n) => isSummaryTitle(n.title)) || null;
      return { name, area: all[0] ? labelOf(all[0]) : "", learn, summary, count: learn.length + (summary ? 1 : 0) };
    })
    .filter((b) => b.learn.length),
);
const blocArticles = (b: Bloc) => (b.summary ? [...b.learn, b.summary] : b.learn);
const blocDone = (b: Bloc) => blocArticles(b).every((n) => isRead(n.path));

// where you are: the first unread article you can open, in guide order (or, if none is out yet, the first unread one)
const current = computed(() => {
  let waiting: { stage: number; index: number; bloc: Bloc; article: Node } | null = null;
  for (const [stage, blocs] of stages.entries()) {
    for (const [index, bloc] of blocs.entries()) {
      for (const article of blocArticles(bloc)) {
        if (isRead(article.path)) continue;
        if (isOpen(article)) return { stage, index, bloc, article };
        waiting ||= { stage, index, bloc, article };
      }
    }
  }
  return waiting;
});

const pool = stages.flat().flatMap(blocArticles);
const readInPool = computed(() => pool.filter((n) => isRead(n.path)).length);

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

.guide p {
  margin: 0;
}

/* content still to be written: a visible placeholder */
.pending {
  display: inline-block;
  padding: 0.1rem 0.45rem;
  border: 1px dashed var(--border-default);
  border-radius: 0.2rem;
  color: var(--content-secondary);
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--content-primary) 7%, transparent) 0 10px,
    color-mix(in srgb, var(--content-primary) 3%, transparent) 10px 20px
  );
  font-size: 0.92em;
}

.text-button {
  min-height: 2.75rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--content-primary);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.text-button:disabled {
  cursor: default;
}

/* full container width, on the same 12rem label column as Services */
.bloc {
  margin-top: clamp(2rem, 4vw, 3rem);
}

.bloc__meta {
  color: var(--content-secondary);
}

.guide .bloc__contents {
  margin-top: 0.75rem;
  color: var(--content-secondary);
  font-size: 1.15rem;
  line-height: 1.55;
}

.guide .bloc__title {
  margin: 0.5rem 0 0;
  font-size: clamp(1.9rem, 4vw, 3rem);
  font-weight: 600;
  line-height: 1.12;
  letter-spacing: -0.01em;
}

.moments {
  margin: 2rem 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--border-default);
}

.moments > li {
  display: grid;
  grid-template-columns: 12rem minmax(0, 1fr);
  gap: 0.5rem 2.5rem;
  padding: 1.75rem 0;
  border-bottom: 1px solid var(--border-default);
}

.moments h3 {
  display: flex;
  gap: 0.6rem;
  align-items: baseline;
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.guide .moments > li > div > p + p {
  margin-top: 0.6rem;
}

.step,
.num {
  color: var(--content-secondary);
  font-variant-numeric: tabular-nums;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 1.25rem;
}

.note,
.guide .why {
  color: var(--content-secondary);
  font-size: 0.9rem;
}

.guide .why {
  margin-top: 0.15rem;
}

.articles,
.blocs,
.results {
  margin: 0;
  padding: 0;
  list-style: none;
}

.articles li {
  display: grid;
  grid-template-columns: 1.6rem minmax(0, 1fr);
  grid-auto-columns: auto;
  gap: 0.6rem;
  align-items: baseline;
  padding: 0.45rem 0;
}

.moments a:not(.button),
.results a {
  color: var(--content-primary);
  text-underline-offset: 3px;
}

.articles li.is-read a {
  color: var(--content-secondary);
}

.articles li.is-now a,
.is-now > a {
  font-weight: 600;
}

.mark {
  color: var(--content-secondary);
}

.here {
  font-size: 0.85rem;
  font-weight: 600;
}

.guide .actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 1.5rem;
  margin: 0.9rem 0 0.4rem;
}

.soon {
  color: var(--content-secondary);
}

.small-title,
.search__label {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0;
  color: var(--content-secondary);
}

.blocs {
  margin-top: 0.5rem;
  columns: 2;
  column-gap: 2.5rem;
}

.blocs li {
  display: grid;
  grid-template-columns: 1.6rem 1fr auto;
  column-gap: 0.6rem;
  padding: 0.4rem 0;
  break-inside: avoid;
}

.blocs__area {
  grid-column: 2;
  color: var(--content-secondary);
  font-size: 0.85rem;
}

.blocs .mark,
.blocs .here {
  grid-column: 3;
  grid-row: 1;
}

.blocs li.is-now .blocs__name {
  font-weight: 600;
}

.stages {
  margin-top: clamp(3rem, 6vw, 4.5rem);
  color: var(--content-secondary);
}

.stages__item summary {
  display: grid;
  grid-template-columns: 1.6rem minmax(0, 1fr) auto auto;
  align-items: baseline;
  gap: 0.6rem;
  padding: 0.5rem 0.2rem 0.5rem 0;
  list-style: none;
  cursor: pointer;
}

.stages__item summary::-webkit-details-marker {
  display: none;
}

.stages__item summary:hover {
  color: var(--content-primary);
}

/* a chevron that turns when the stage is open */
.stages__item summary::after {
  content: "";
  width: 0.45rem;
  height: 0.45rem;
  margin-left: 0.2rem;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: translateY(-0.15rem) rotate(45deg);
}

.stages__item[open] summary::after {
  transform: translateY(0.05rem) rotate(-135deg);
}

.stages__item .blocs {
  margin: 0.25rem 0 1rem 2.2rem;
  color: var(--content-primary);
}

.stages__count {
  font-size: 0.85rem;
}

.search {
  margin-top: clamp(3rem, 6vw, 4.5rem);
  padding-top: 1rem;
  border-top: 1px solid var(--border-default);
}

.search__label {
  display: block;
  margin-bottom: 0.6rem;
}

.search input {
  width: 100%;
  min-height: 3rem;
  background: var(--surface-page);
}

.results li {
  padding: 0.45rem 0;
}

.results {
  margin-top: 0.5rem;
}

.guide .progress {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
  margin-top: 2.5rem;
  color: var(--content-secondary);
  font-size: 0.9rem;
}

.progress .text-button {
  color: var(--content-secondary);
}

@media (min-width: 900px) {
  /* title and objective on the left, the actions on the same row at the right */
  .articles li > div,
  .moments > li > div.is-now {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 2rem;
    align-items: center;
  }

  .articles li {
    padding: 0.7rem 0;
  }

  .articles li:first-child {
    padding-top: 0;
  }

  .guide .why {
    grid-column: 1;
  }

  .guide .actions {
    grid-column: 2;
    grid-row: 1 / span 2;
    flex-wrap: nowrap;
    margin: 0;
    white-space: nowrap;
  }

  .search {
    display: grid;
    grid-template-columns: 12rem minmax(0, 1fr);
    column-gap: 2.5rem;
    align-items: center;
    padding-top: 1.75rem;
  }

  .search__label {
    margin: 0;
  }

  .results {
    grid-column: 2;
  }
}

@media (min-width: 1100px) {
  .blocs {
    columns: 3;
  }
}

@media (max-width: 899px) {
  .moments > li {
    grid-template-columns: 1fr;
  }

  .blocs {
    columns: 1;
  }
}
</style>
