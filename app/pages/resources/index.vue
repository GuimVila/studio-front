<template>
  <div class="container hub">
    <!-- Approved (maqueta 39): the home's line, the format switch where the home has its sound switch -->
    <PageHeader :title="t('resourcesHub.title')">
      <template #aside>
        <div class="format" role="group" :aria-label="t('resourcesHub.hub.formatLabel')">
          <button type="button" :aria-pressed="format === 'list'" @click="setFormat('list')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
            {{ t("resourcesHub.hub.formatList") }}
          </button>
          <button type="button" :aria-pressed="format === 'game'" @click="setFormat('game')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="7" width="19" height="11" rx="5" /><path d="M7.5 11v3M6 12.5h3M15.5 12h.01M18 13.5h.01" /></svg>
            {{ t("resourcesHub.hub.formatGame") }}
          </button>
        </div>
      </template>
    </PageHeader>

    <!-- ===== List: the study guide is the list itself, in its order ===== -->
    <div v-show="format === 'list'">
      <p v-if="next" class="start">
        {{ readCount ? t("resourcesHub.hub.continueLine") : t("resourcesHub.hub.startLine") }}:
        <NuxtLink :to="linkOf(next)">{{ titleOf(next) }}</NuxtLink>
      </p>

      <div class="guide">
        <nav class="guide__index" :aria-label="t('resourcesHub.hub.topicsLabel')">
          <a
            v-for="d in disciplines"
            :key="d.slug"
            :href="`#d-${d.slug}`"
            :aria-current="next && slugOf(next) === d.slug ? 'true' : undefined"
          >{{ d.label }}</a>
        </nav>

        <div>
          <section
            v-for="(d, i) in disciplines"
            :id="`d-${d.slug}`"
            :key="d.slug"
            class="chapter"
            :aria-labelledby="`h-${d.slug}`"
          >
            <h2 :id="`h-${d.slug}`" class="chapter__title">
              <span class="num">{{ i + 1 }}</span>{{ d.label }}
              <span class="chapter__count">{{ t("resourcesHub.hub.countOf", { read: d.read, total: d.total }) }}</span>
            </h2>
            <ol class="chapter__list" role="list">
              <li v-for="n in d.nodes.slice(0, SHOWN)" :key="n.id" :class="`is-${state(n)}`">
                <span class="num">{{ n.seq }}</span>
                <NuxtLink v-if="state(n) !== 'soon'" :to="linkOf(n)">{{ titleOf(n) }}</NuxtLink>
                <span v-else>{{ titleOf(n) }}</span>
                <svg v-if="state(n) === 'read'" class="chapter__read" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" :aria-label="t('resourcesHub.hub.readLabel')" role="img"><path d="m5 12 5 5 9-10" /></svg>
              </li>
            </ol>
            <details v-if="d.nodes.length > SHOWN" class="chapter__more">
              <summary>{{ t("resourcesHub.hub.more", { count: d.nodes.length - SHOWN }) }}</summary>
              <ol class="chapter__list" role="list">
                <li v-for="n in d.nodes.slice(SHOWN)" :key="n.id" :class="`is-${state(n)}`">
                  <span class="num">{{ n.seq }}</span>
                  <NuxtLink v-if="state(n) !== 'soon'" :to="linkOf(n)">{{ titleOf(n) }}</NuxtLink>
                  <span v-else>{{ titleOf(n) }}</span>
                  <svg v-if="state(n) === 'read'" class="chapter__read" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" :aria-label="t('resourcesHub.hub.readLabel')" role="img"><path d="m5 12 5 5 9-10" /></svg>
                </li>
              </ol>
            </details>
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
      </div>
    </div>

    <!-- ===== Game ===== -->
    <div v-show="format === 'game'" class="game-view">
      <section class="game" aria-labelledby="game-title">
        <figure class="game__image">
          <img src="/images/resources/game-waterfall.jpg" :alt="t('resourcesHub.hub.gameImageAlt')" width="800" height="450" loading="lazy" />
        </figure>
        <div>
          <h2 id="game-title" class="game__title">{{ t("resourcesHub.hub.gameTitle") }}</h2>
          <p class="game__text">{{ t("resourcesHub.hub.gameText") }}</p>
          <NuxtLink class="button button--primary game__cta" :to="localePath('/resources/joc')">{{ t("resourcesHub.hub.gameCta") }}</NuxtLink>
          <p class="game__controls">{{ t("resourcesHub.hub.gameControls") }}</p>
        </div>
      </section>
      <i18n-t keypath="resourcesHub.hub.gameShared" tag="p" class="game__shared" scope="global">
        <template #count><strong>{{ readCount }}</strong></template>
      </i18n-t>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n, useLocalePath } from "#i18n";
import { resourceCategoryLabel, resourceCategorySlug } from "~/utils/resourceCategories";
import { localizedResourceTitle } from "~/utils/resourceLocales";
import roadmap from "../../../data/roadmap.json";

type Node = { id: string; seq: number; title: string; module: string; path: string; category: string; categorySlug?: string; estMinutes?: number };

const { locale, t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();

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

const { isRead, reset } = useReadingProgress("article");
const SHOWN = 4; // articles shown per chapter before "and N more"
function resetProgress() {
  reset(nodes.map((n) => n.path));
}

function state(n: Node): "read" | "open" | "soon" {
  if (isRead(n.path)) return "read";
  return published.value.has(n.path) ? "open" : "soon";
}

function linkOf(n: Node) {
  const list = published.value.get(n.path) || [];
  const mine = list.find((x) => x.locale === locale.value) || list[0];
  return localePath(mine?.path || n.path);
}

const titleOf = (n: Node) => localizedResourceTitle(n, locale.value);
const slugOf = (n: Node) => resourceCategorySlug(n.categorySlug || n.category) || "";
const disciplineLabel = (n: Node) => resourceCategoryLabel(slugOf(n), t);

const readCount = computed(() => nodes.filter((n) => isRead(n.path)).length);

// where to go on: the first published article you haven't read yet; with everything published read, the last one you read
const next = computed(
  () => nodes.find((n) => state(n) === "open") || [...nodes].reverse().find((n) => state(n) === "read") || null,
);

const disciplines = computed(() =>
  ORDER.map((slug) => {
    const own = nodes.filter((n) => slugOf(n) === slug);
    return {
      slug,
      label: resourceCategoryLabel(slug, t),
      nodes: own,
      total: own.length,
      read: own.filter((n) => state(n) === "read").length,
    };
  }).filter((d) => d.total),
);

// list or game: remembered, and reachable straight from a link (?format=game)
const FORMAT_KEY = "guillem-resources-format";
const format = ref<"list" | "game">(route.query.format === "game" ? "game" : "list");
onMounted(() => {
  if (route.query.format === "game" || route.query.format === "list") return;
  if (localStorage.getItem(FORMAT_KEY) === "game") format.value = "game";
});
function setFormat(f: "list" | "game") {
  format.value = f;
  localStorage.setItem(FORMAT_KEY, f);
  void router.replace({ query: { ...route.query, format: f === "game" ? "game" : undefined } });
}
</script>

<style scoped>
.hub {
  padding-bottom: clamp(3rem, 6vw, 5rem);
}

/* the format switch: two joined buttons, the chosen one filled */
.format {
  display: inline-flex;
  padding: 0.25rem;
  border-radius: 0.65rem;
  background: var(--surface-highlight);
}

.format button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-width: 6.5rem;
  min-height: 2.75rem;
  padding-inline: 1.1rem;
  border: 0;
  border-radius: 0.45rem;
  background: transparent;
  color: var(--content-secondary);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.format button[aria-pressed="true"] {
  background: var(--surface-page);
  color: var(--content-primary);
  box-shadow: 0 0 0 1px var(--border-default);
}

.format svg {
  width: 18px;
  height: 18px;
}

/* ---------- "Where to start": one line (maqueta 39) ---------- */
.start {
  margin: 0.25rem 0 clamp(2.5rem, 5vw, 4rem);
  font-size: 1.1rem;
}

.start a {
  color: var(--content-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* ---------- The guide: a quiet index of topics, and the chapters in the guide's order ---------- */
.guide {
  display: grid;
  grid-template-columns: 13rem minmax(0, 1fr);
  gap: clamp(2rem, 5vw, 4rem);
  align-items: start;
}

.guide__index {
  position: sticky;
  top: calc(var(--header-height) + 1.5rem);
  display: grid;
  gap: 0.15rem;
}

.guide__index a {
  padding: 0.3rem 0;
  color: var(--content-secondary);
  font-size: 0.95rem;
  text-decoration: none;
}

.guide__index a:hover,
.guide__index a[aria-current="true"] {
  color: var(--content-primary);
}

.guide__index a[aria-current="true"] {
  font-weight: 600;
}

.chapter {
  margin-bottom: clamp(2rem, 4vw, 3rem);
  padding-top: 1rem;
  border-top: 1px solid var(--border-default);
  scroll-margin-top: calc(var(--header-height) + 1rem);
}

.chapter__title {
  display: flex;
  align-items: baseline;
  gap: 0.9rem;
  margin-bottom: 0.5rem;
  font-size: 1.25rem;
  font-weight: 650;
  line-height: 1.3;
}

.chapter__count {
  margin-left: auto;
  color: var(--content-secondary);
  font-size: 0.9rem;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.num {
  flex: none;
  min-width: 2.2rem;
  color: var(--content-secondary);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.chapter__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.chapter__list li {
  display: flex;
  gap: 0.9rem;
  align-items: baseline;
  padding: 0.45rem 0;
}

.chapter__list a {
  color: var(--content-primary);
  text-underline-offset: 3px;
}

.chapter__list .is-soon {
  color: var(--content-secondary);
}

.chapter__read {
  flex: none;
  width: 1rem;
  height: 1rem;
  align-self: center;
  color: var(--content-secondary);
}

.chapter__more summary {
  margin-left: 3.1rem;
  padding: 0.45rem 0;
  color: var(--content-secondary);
  cursor: pointer;
}

.chapter__more[open] summary {
  display: none;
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

.game__text,
.game__controls {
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

.game__controls {
  margin-top: 1.25rem;
  font-size: 0.95rem;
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
  .guide {
    grid-template-columns: 1fr;
  }

  .guide__index {
    display: none;
  }

  .row,
  .game {
    grid-template-columns: 1fr;
  }
}

</style>
