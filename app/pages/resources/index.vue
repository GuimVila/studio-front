<template>
  <div class="container hub">
    <header class="hub__head">
      <div>
        <h1 class="hub__title">{{ t("resourcesHub.title") }}</h1>
        <p class="hub__intro">{{ t("resourcesHub.intro") }}</p>
      </div>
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
    </header>

    <!-- ===== List ===== -->
    <div v-show="format === 'list'">
      <section v-if="next" class="resume" aria-labelledby="resume-label">
        <div>
          <p id="resume-label" class="resume__label">{{ readCount ? t("resourcesHub.hub.continueLabel") : t("resourcesHub.hub.startLabel") }}</p>
          <h2 class="resume__title">{{ titleOf(next) }}</h2>
          <p class="resume__meta">
            {{ disciplineLabel(next) }}, {{ next.module }}.
            {{ t("resourcesHub.hub.minutes", { minutes: next.estMinutes || 20 }) }}
          </p>
          <NuxtLink class="button button--primary resume__cta" :to="linkOf(next)">{{ t("resourcesHub.hub.continueCta") }}</NuxtLink>
        </div>
        <div class="total">
          <strong>{{ t("resourcesHub.hub.countOf", { read: readCount, total: nodes.length }) }}</strong>
          <span>{{ t("resourcesHub.hub.totalLabel") }}</span>
          <div class="bar" aria-hidden="true"><i v-if="readCount" :style="{ width: `${(readCount / Math.max(1, nodes.length)) * 100}%` }" /></div>
        </div>
      </section>

      <p class="legend">
        <span><i class="sq sq--read" />{{ t("resourcesHub.hub.legendRead") }}</span>
        <span><i class="sq sq--open" />{{ t("resourcesHub.hub.legendOpen") }}</span>
        <span><i class="sq sq--soon" />{{ t("resourcesHub.hub.legendSoon") }}</span>
      </p>

      <section
        v-for="d in disciplines"
        :key="d.slug"
        class="row"
        :aria-labelledby="`d-${d.slug}`"
      >
        <div>
          <h2 :id="`d-${d.slug}`" class="row__title">{{ d.label }}</h2>
          <p class="row__count">{{ t("resourcesHub.hub.countOf", { read: d.read, total: d.total }) }} {{ t("resourcesHub.hub.countLabel") }}</p>
        </div>
        <div>
          <p class="row__text">{{ d.description }}</p>
          <!-- every article is a square: read (full), to read (copper edge, clickable), not published yet (grey) -->
          <div class="strip" aria-hidden="true">
            <span v-for="m in d.modules" :key="m.name" class="strip__module">
              <template v-for="n in m.nodes" :key="n.id">
                <NuxtLink v-if="state(n) === 'open'" class="sq sq--open" :to="linkOf(n)" :title="titleOf(n)" tabindex="-1" />
                <span v-else class="sq" :class="`sq--${state(n)}`" :title="titleOf(n)" />
              </template>
            </span>
          </div>
          <details :open="openSlugs.has(d.slug)">
            <summary>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
              {{ t("resourcesHub.hub.expand") }}
            </summary>
            <div class="modules">
              <div v-for="m in d.modules" :key="m.name" class="module">
                <div class="module__head">
                  {{ m.name }}<span>{{ t("resourcesHub.hub.countOf", { read: m.read, total: m.nodes.length }) }}</span>
                </div>
                <ul class="articles" role="list">
                  <li v-for="n in m.nodes" :key="n.id">
                    <span class="sq" :class="`sq--${state(n)}`" />
                    <NuxtLink v-if="state(n) !== 'soon'" :to="linkOf(n)">{{ titleOf(n) }}</NuxtLink>
                    <span v-else class="articles__soon">{{ titleOf(n) }}</span>
                    <span v-if="state(n) !== 'open'" class="articles__state">
                      {{ state(n) === "read" ? t("resourcesHub.hub.stateRead") : t("resourcesHub.hub.stateSoon") }}
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </details>
        </div>
      </section>

      <section class="row" aria-labelledby="collab-title">
        <h2 id="collab-title" class="row__title">{{ t("resourcesHub.collaboration.title") }}</h2>
        <div>
          <p class="row__text">{{ t("resourcesHub.collaboration.body") }}</p>
          <NuxtLink class="button button--outline row__cta" :to="collaborationContactLink">{{ t("resourcesHub.collaboration.cta") }}</NuxtLink>
        </div>
      </section>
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

const { isRead } = useReadingProgress("article");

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
    const modules: { name: string; nodes: Node[]; read: number }[] = [];
    for (const n of own) {
      let m = modules.find((x) => x.name === n.module);
      if (!m) modules.push((m = { name: n.module, nodes: [], read: 0 }));
      m.nodes.push(n);
      if (state(n) === "read") m.read += 1;
    }
    return {
      slug,
      label: resourceCategoryLabel(slug, t),
      description: t(`resourcesHub.categoryDescriptions.${slug}`),
      modules,
      total: own.length,
      read: own.filter((n) => state(n) === "read").length,
    };
  }).filter((d) => d.total),
);

// on a wide screen, the discipline you're in comes open; on a phone they all start closed
const openSlugs = ref(new Set<string>());
onMounted(() => {
  if (window.matchMedia("(min-width: 900px)").matches && next.value) openSlugs.value = new Set([slugOf(next.value)]);
});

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

.hub__head {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2rem;
  align-items: end;
  padding-block: clamp(3rem, 6vw, 5rem) 2rem;
}

.hub__title {
  font-size: clamp(2.6rem, 6vw, 4.4rem);
  line-height: 1;
  letter-spacing: -0.03em;
}

.hub__intro {
  max-width: 52ch;
  margin-top: 1.25rem;
  color: var(--content-secondary);
  font-size: 1.15rem;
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

/* ---------- Where you left off ---------- */
.resume {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(14rem, 20rem);
  gap: 1.5rem clamp(2rem, 5vw, 4rem);
  align-items: center;
  padding: clamp(1.5rem, 3vw, 2.25rem);
  border-radius: var(--radius-md);
  background: var(--surface-highlight);
}

.resume__label,
.resume__meta {
  color: var(--content-secondary);
}

.resume__label {
  font-size: 0.95rem;
}

.resume__title {
  margin-top: 0.35rem;
  font-size: clamp(1.4rem, 2.6vw, 1.9rem);
  line-height: 1.2;
  letter-spacing: -0.02em;
}

.resume__meta {
  margin-top: 0.5rem;
}

.resume__cta {
  margin-top: 1.25rem;
}

.total {
  color: var(--content-secondary);
}

.total strong {
  display: block;
  color: var(--content-primary);
  font-size: 2.2rem;
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.bar {
  height: 0.5rem;
  margin-top: 0.9rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--content-primary) 12%, transparent);
  overflow: hidden;
}

.bar i {
  display: block;
  min-width: 0.5rem;
  height: 100%;
  border-radius: inherit;
  background: var(--content-primary);
}

/* ---------- Squares ---------- */
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.75rem;
  margin-top: 2.5rem;
  color: var(--content-secondary);
  font-size: 0.95rem;
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.sq {
  display: inline-block;
  flex: none;
  width: 0.95rem;
  height: 0.95rem;
  border-radius: 0.2rem;
}

.sq--read {
  background: var(--content-primary);
}

.sq--open {
  box-shadow: inset 0 0 0 2px var(--accent-text);
}

.sq--soon {
  background: color-mix(in srgb, var(--border-default) 35%, transparent);
  box-shadow: inset 0 0 0 1px var(--control-border);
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

.strip {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.9rem;
  margin-top: 1rem;
}

.strip__module {
  display: flex;
  gap: 0.3rem;
}

details {
  margin-top: 1rem;
}

summary {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.75rem;
  color: var(--accent-text);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

summary svg {
  transition: transform 0.2s;
}

details[open] summary svg {
  transform: rotate(90deg);
}

.modules {
  display: grid;
  margin-top: 0.5rem;
}

.module {
  padding-block: 0.9rem;
  border-top: 1px solid var(--border-default);
}

.module__head {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-weight: 650;
}

.module__head span {
  color: var(--content-secondary);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.articles {
  display: grid;
  gap: 0.1rem;
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}

.articles li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 2.5rem;
}

.articles a {
  color: var(--accent-text);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.articles__soon {
  color: var(--content-secondary);
}

.articles__state {
  margin-left: auto;
  color: var(--content-secondary);
  font-size: 0.9rem;
  white-space: nowrap;
}

/* ---------- Game ---------- */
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
  .hub__head,
  .resume,
  .row,
  .game {
    grid-template-columns: 1fr;
  }

  .hub__head {
    align-items: start;
  }
}

@media (prefers-reduced-motion: reduce) {
  summary svg {
    transition: none;
  }
}
</style>
