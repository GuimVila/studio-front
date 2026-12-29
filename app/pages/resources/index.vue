<template>
  <div class="container hub">
    <!-- Approved (maqueta 39): the home's line, the format switch where the home has its sound switch -->
    <PageHeader :title="t('resourcesHub.title')">
      <template #aside>
        <ResourcesFormat :current="format" />
      </template>
    </PageHeader>

    <!-- ===== List: the published articles, the newest first ===== -->
    <div v-show="format === 'list'">
      <!-- Approved (22-12-2026): what there is and what came out last, not the whole plan. The plan lives in the Guide -->
      <div class="live">
        <div>
          <section v-if="newest" class="week" :class="{ 'week--alone': !older.length }" aria-labelledby="week-title">
            <h2 id="week-title" class="live__label">{{ t(isThisWeek ? "resourcesHub.hub.thisWeek" : "resourcesHub.hub.latest") }}</h2>
            <NuxtLink class="week__title" :to="newest.to">{{ newest.title }}</NuxtLink>
            <p v-if="newest.excerpt" class="week__excerpt">{{ newest.excerpt }}</p>
            <p class="week__meta">
              {{ newest.topic }}<template v-if="newest.minutes"> · {{ t("resourcesHub.hub.minutes", { count: newest.minutes }) }}</template><template v-if="newest.date"> · <time :datetime="newest.date">{{ dateOf(newest.date) }}</time></template>
            </p>
          </section>

          <section v-if="older.length" class="out" aria-labelledby="out-title">
            <h2 id="out-title" class="live__label">{{ t("resourcesHub.hub.published") }}</h2>
            <ol class="out__list" role="list">
              <li v-for="a in older" :key="a.key">
                <time v-if="a.date" :datetime="a.date">{{ dateOf(a.date) }}</time><span v-else />
                <NuxtLink :to="a.to">{{ a.title }}</NuxtLink>
                <span class="out__topic">
                  {{ a.topic }}
                  <svg v-if="a.read" class="out__read" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" :aria-label="t('resourcesHub.hub.readLabel')" role="img"><path d="M5 13l4 4L19 7" /></svg>
                </span>
              </li>
            </ol>
          </section>

          <section class="row" aria-labelledby="collab-title">
            <h2 id="collab-title" class="row__title">{{ t("resourcesHub.collaboration.title") }}</h2>
            <div>
              <p class="row__text">{{ t("resourcesHub.collaboration.body") }}</p>
              <NuxtLink class="button button--outline row__cta" :to="collaborationContactLink">{{ t("resourcesHub.collaboration.cta") }}</NuxtLink>
            </div>
          </section>

          <p v-if="readCount" class="reset">
            <button type="button" @click="resetProgress">{{ t("resourcesHub.hub.reset") }}</button>
          </p>
        </div>

        <aside class="side">
          <section>
            <p>{{ t("resourcesHub.hub.weekly") }}</p>
          </section>
          <section v-if="topics.length > 1 || articles.length > 1" aria-labelledby="topics-title">
            <h2 id="topics-title" class="live__label">{{ t("resourcesHub.hub.topicsLabel") }}</h2>
            <ul role="list">
              <li v-for="d in topics" :key="d.slug"><span>{{ d.label }}</span><span>{{ d.count }}</span></li>
            </ul>
          </section>
          <section>
            <NuxtLink :to="localePath('/resources/roadmap')">{{ t("resourcesHub.hub.planLink") }}</NuxtLink>
          </section>
        </aside>
      </div>
    </div>

    <!-- ===== Game ===== -->
    <div v-show="format === 'game'" class="game-view">
      <section class="game" aria-labelledby="game-title">
        <figure class="game__image">
          <img src="/images/resources/game-farmhouse.webp" :alt="t('resourcesHub.hub.gameImageAlt')" width="1600" height="900" loading="lazy" />
        </figure>
        <div>
          <h2 id="game-title" class="game__title">{{ t("resourcesHub.hub.gameTitle") }}</h2>
          <p class="game__text">{{ t("resourcesHub.hub.gameText") }}</p>
          <NuxtLink class="button button--primary game__cta" :to="localePath('/resources/joc')">{{ t("resourcesHub.hub.gameCta") }}</NuxtLink>
        </div>
      </section>
      <i18n-t keypath="resourcesHub.hub.gameShared" tag="p" class="game__shared" scope="global">
        <template #count><strong>{{ readCount }}</strong></template>
      </i18n-t>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n, useLocalePath } from "#i18n";
import { resourceCategoryLabel, resourceCategorySlug } from "~/utils/resourceCategories";
import { localizedResourceTitle } from "~/utils/resourceLocales";
import roadmap from "../../../data/roadmap.json";

type Node = { id: string; seq: number; title: string; module: string; path: string; category: string; categorySlug?: string; estMinutes?: number };

const { locale, t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

useSeoMeta({
  title: () => t("resourcesHub.title"),
  description: () => t("resourcesHub.intro"),
});

const collaborationContactLink = computed(() => ({ path: localePath("/contact"), query: { service: "collaboracio" } }));

const ORDER = ["fonaments", "llenguatge-musical", "harmonia", "produccio", "gravacio", "edicio", "mescla", "disseny-de-so"];
const nodes = ((roadmap as { nodes: Node[] }).nodes || []).slice().sort((a, b) => a.seq - b.seq);

// which articles are published: the ones whose page has a body, in this language or in Catalan
const { data: docs, refresh } = await useAsyncData(
  "resources-hub-docs",
  () => queryCollection("resources").select("path", "canonicalPath", "locale", "body", "title", "summary", "estMinutes", "publishedAt").all(),
  { default: () => [] },
);
onMounted(() => {
  if (!(docs.value || []).length) refresh();
});

const published = computed(() => {
  const map = new Map<string, { path: string; locale: string; title?: string; excerpt?: string; minutes: number; date: string }[]>();
  for (const d of docs.value || []) {
    const body = (d as { body?: { value?: unknown[] } }).body;
    if (!Array.isArray(body?.value) || !body.value.length) continue;
    const key = String((d as { canonicalPath?: string }).canonicalPath || d.path);
    const list = map.get(key) || [];
    const x = d as { locale?: string; title?: string; summary?: string; estMinutes?: number | null; publishedAt?: string };
    list.push({ path: String(d.path), locale: String(x.locale || "ca"), title: x.title, excerpt: x.summary, minutes: x.estMinutes || 0, date: x.publishedAt || "" });
    map.set(key, list);
  }
  return map;
});

const { isRead, reset } = useReadingProgress("article");
function resetProgress() {
  reset(nodes.map((n) => n.path));
}

const titleOf = (n: Node) => localizedResourceTitle(n, locale.value);
const slugOf = (n: Node) => resourceCategorySlug(n.categorySlug || n.category) || "";
const disciplineLabel = (n: Node) => resourceCategoryLabel(slugOf(n), t);

const readCount = computed(() => nodes.filter((n) => isRead(n.path)).length);

// the published articles, the newest first: what the list shows
const articles = computed(() =>
  nodes
    .filter((n) => published.value.has(n.path))
    .map((n) => {
      const list = published.value.get(n.path) || [];
      const mine = list.find((x) => x.locale === locale.value) || list[0]!;
      return {
        key: n.id,
        seq: n.seq,
        slug: slugOf(n),
        to: localePath(mine.path),
        title: mine.locale === locale.value && mine.title ? mine.title : titleOf(n),
        excerpt: mine.excerpt || "",
        minutes: mine.minutes || n.estMinutes || 0,
        date: list.map((x) => x.date).find(Boolean) || "",
        topic: disciplineLabel(n),
        read: isRead(n.path),
      };
    })
    .sort((a, b) => (a.date === b.date ? b.seq - a.seq : a.date < b.date ? 1 : -1)),
);
const newest = computed(() => articles.value[0] || null);
const older = computed(() => articles.value.slice(1));
// "this week" only while it is true: up to seven days after it came out
const isThisWeek = computed(() => {
  const d = newest.value?.date;
  return !!d && Date.now() - new Date(d + "T00:00:00").getTime() < 7 * 864e5;
});
const dateOf = (d: string) => new Intl.DateTimeFormat(locale.value, { day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T00:00:00"));

// the topics that already have articles, in the guide's order
const topics = computed(() =>
  ORDER.map((slug) => ({ slug, label: resourceCategoryLabel(slug, t), count: articles.value.filter((a) => a.slug === slug).length })).filter((d) => d.count),
);

// list or game: remembered, and reachable straight from a link (?format=game)
const FORMAT_KEY = "guillem-resources-format";
const format = ref<"list" | "game">(route.query.format === "game" ? "game" : "list");
onMounted(() => {
  if (route.query.format === "game" || route.query.format === "list") return;
  if (localStorage.getItem(FORMAT_KEY) === "game") format.value = "game";
});
// the switch links here with ?format=list or ?format=game: follow it and remember it
watch(
  () => route.query.format,
  (f) => {
    if (f !== "list" && f !== "game") return;
    format.value = f;
    if (import.meta.client) localStorage.setItem(FORMAT_KEY, f);
  },
  { immediate: true },
);
</script>

<style scoped>
.hub {
  padding-bottom: clamp(3rem, 6vw, 5rem);
}

/* ---------- What there is: this week's article, the ones already out, and a quiet side column ---------- */
.live {
  margin-top: var(--space-300); /* the same gap below the page line as Services */
  display: grid;
  grid-template-columns: minmax(0, 1fr) 17rem;
  gap: clamp(2rem, 5vw, 4.5rem);
  align-items: start;
}

.live__label {
  margin: 0 0 0.9rem;
  color: var(--content-secondary);
  font-size: 0.95rem;
  font-weight: 600;
}

.week {
  margin-bottom: 2rem;
  padding-bottom: 2.2rem;
  border-bottom: 1px solid var(--border-default);
}

/* with nothing below it but the collaboration row, that row's own rule is enough */
.week--alone {
  padding-bottom: 0;
  border-bottom: 0;
}

.week__title {
  display: block;
  max-width: 22ch;
  color: var(--content-primary);
  font-size: clamp(1.7rem, 3.2vw, 2.5rem);
  font-weight: 650;
  line-height: 1.15;
  letter-spacing: -0.01em;
  text-decoration: none;
}

.week__title:hover {
  text-decoration: underline;
  text-underline-offset: 5px;
  text-decoration-thickness: 2px;
}

.week__excerpt {
  max-width: 52ch;
  margin: 0.9rem 0 0;
  font-size: 1.1rem;
  line-height: 1.5;
}

.week__meta {
  margin: 0.8rem 0 0;
  color: var(--content-secondary);
  font-size: 0.95rem;
}

.out {
  margin-bottom: clamp(2rem, 4vw, 3rem);
}

.out__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.out__list li {
  display: grid;
  grid-template-columns: 9.5rem minmax(0, 1fr) auto;
  gap: 1rem;
  align-items: baseline;
  padding: 0.6rem 0;
  border-top: 1px solid var(--border-default);
}

.out__list li:first-child {
  border-top: 0;
}

.out__list time {
  white-space: nowrap;
}

.out__list time,
.out__topic {
  color: var(--content-secondary);
  font-size: 0.92rem;
  font-variant-numeric: tabular-nums;
}

.out__list a {
  color: var(--content-primary);
  text-underline-offset: 3px;
}

.out__read {
  width: 0.9rem;
  height: 0.9rem;
  margin-left: 0.3rem;
  vertical-align: -0.1rem;
}

.side section {
  padding: 1.1rem 0;
  border-top: 1px solid var(--border-default);
}

.side section:first-child {
  padding-top: 0;
  border-top: 0;
}

.side p {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.5;
}

.side ul {
  display: grid;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  font-size: 0.95rem;
  list-style: none;
}

.side li {
  display: flex;
  justify-content: space-between;
  font-variant-numeric: tabular-nums;
}

.side a {
  color: var(--content-primary);
  font-size: 0.95rem;
  text-underline-offset: 3px;
}

@media (max-width: 760px) {
  .live {
    grid-template-columns: 1fr;
  }

  /* the title first, then one line with the date and the topic */
  .out__list li {
    grid-template-columns: auto 1fr;
    gap: 0.15rem 0.6rem;
  }

  .out__list a {
    grid-column: 1 / -1;
    order: 1;
  }

  .out__list time {
    order: 2;
  }

  .out__topic {
    order: 3;
  }
}

.reset {
  margin-top: 2rem;
}

.reset button {
  padding: 0;
  border: 0;
  background: none;
  color: var(--content-secondary);
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}

/* ---------- Rows: the same 2px line and 12rem column as Services ---------- */
.row {
  display: grid;
  grid-template-columns: 12rem minmax(0, 1fr);
  gap: 1rem clamp(1.5rem, 4vw, 3.5rem);
  margin-top: 2.5rem;
  padding-top: 1.25rem;
  border-top: 2px solid var(--content-primary);
}

.row__title {
  font-size: 1.6rem;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.row__count {
  margin-top: 0.4rem;
  color: var(--content-secondary);
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
}

.row__text {
  max-width: 60ch;
  color: var(--content-secondary);
  font-size: 1.05rem;
}

.row__cta {
  margin-top: 1rem;
}

.game {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 4fr);
  gap: clamp(1.5rem, 4vw, 3.5rem);
  align-items: center;
}

.game__image {
  margin: 0;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--surface-highlight);
}

.game__image img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.game__title {
  font-size: clamp(1.6rem, 3vw, 2.2rem);
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.game__text {
  max-width: 40ch;
  margin-top: 1rem;
  color: var(--content-secondary);
  line-height: 1.6;
}

.game__text {
  font-size: 1.1rem;
}

.game__cta {
  margin-top: 1.75rem;
}

.game__shared {
  margin-top: 2rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--border-default);
  color: var(--content-secondary);
}

.game__shared strong {
  color: var(--content-primary);
}

@media (max-width: 899px) {
  .row,
  .game {
    grid-template-columns: 1fr;
  }
}

</style>
