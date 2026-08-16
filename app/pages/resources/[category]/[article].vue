<template>
  <article class="page">
    <section class="section article-header">
      <h1 class="section-title heading-accent">{{ doc.title }}</h1>
      <p v-if="articleSubtitle" class="article-subtitle">
        {{ articleSubtitle }}
      </p>

      <button class="back" type="button" @click="goBack">
        {{ $t("resourcesHub.back") }}
      </button>

      <div class="article-progress">
        <div>
          <p class="eyebrow">
            {{
              articleIsRead
                ? $t("readingProgress.states.read")
                : $t("readingProgress.states.pending")
            }}
          </p>
          <p class="progress-copy">
            {{
              userStore.isLoggedIn
                ? isSyncing
                  ? $t("readingProgress.common.syncing")
                  : $t("readingProgress.common.account")
                : $t("readingProgress.common.local")
            }}
          </p>
          <p v-if="syncError" class="sync-error">{{ syncError }}</p>
        </div>

        <div class="progress-actions">
          <button
            class="progress-button"
            type="button"
            :disabled="!articleHasContent"
            @click="toggleRead"
          >
            {{
              articleIsRead
                ? $t("readingProgress.article.markPending")
                : $t("readingProgress.article.markRead")
            }}
          </button>
          <NuxtLink
            v-if="!userStore.isLoggedIn"
            class="progress-link"
            :to="loginLink"
          >
            {{ $t("readingProgress.common.login") }}
          </NuxtLink>
        </div>
      </div>
    </section>

    <!-- IMPORTANT: només encapsulem el markdown -->
    <div v-if="articleHasContent" class="prose">
      <ContentRenderer :value="doc" />
    </div>

    <section v-else class="coming-soon-panel">
      <p class="eyebrow">{{ $t("resourcesHub.upcoming") }}</p>
      <h2>{{ $t("resourcesHub.comingSoon.title") }}</h2>
      <p>{{ $t("resourcesHub.comingSoon.body") }}</p>
      <NuxtLink class="guide-link" :to="localePath('/resources')">
        {{ $t("resourcesHub.back") }}
      </NuxtLink>
    </section>

    <section v-if="articleHasContent && recommendedArticles.length" class="continue-panel">
      <p class="eyebrow">{{ $t("readingProgress.article.continueKicker") }}</p>
      <h2>{{ $t("readingProgress.article.continueTitle") }}</h2>
      <p>{{ $t("readingProgress.article.continueIntro") }}</p>

      <div class="continue-list">
        <NuxtLink
          v-for="node in availableRecommendedArticles"
          :key="node.id"
          class="continue-card"
          :to="resourceNodePath(node)"
        >
          <span>{{ node.id }} · {{ roadmapCategoryLabel(node.category) }}</span>
          <strong>{{ roadmapNodeTitle(node) }}</strong>
          <small>{{ node.module }}</small>
        </NuxtLink>
        <div
          v-for="node in unavailableRecommendedArticles"
          :key="node.id"
          class="continue-card disabled"
        >
          <span>{{ node.id }} · {{ roadmapCategoryLabel(node.category) }}</span>
          <strong>{{ roadmapNodeTitle(node) }}</strong>
          <small>{{ $t("resourcesHub.upcoming") }}</small>
        </div>
      </div>

      <NuxtLink class="guide-link" :to="localePath('/resources/roadmap')">
        {{ $t("readingProgress.article.openGuide") }}
        <UIcon name="i-lucide-arrow-right" aria-hidden="true" />
      </NuxtLink>
    </section>
  </article>
</template>

<script setup>
import {
  localizedResourceCategorySlug,
  resourceCategoryLabel,
  resourceCategorySlug,
} from "~/utils/resourceCategories";
import {
  localizedResourceDocumentPath,
  localizedResourceTitle,
} from "~/utils/resourceLocales";
import roadmap from "../../../../data/roadmap.json";

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const localePath = useLocalePath();
const { locale, t } = useI18n();

const category = String(route.params.category || "").trim();
const article = String(route.params.article || "").trim();

const contentPath = `/resources/${category}/${article}`;
const canonicalCategory = resourceCategorySlug(category);
const canonicalContentPath = `/resources/${canonicalCategory}/${article}`;
const {
  isRead,
  setRead,
  isSyncing,
  syncError,
} = useReadingProgress("article");

const articleProgressKey = computed(() =>
  String(doc.value?.canonicalPath || doc.value?.path || contentPath)
);

const articleIsRead = computed(() => isRead(articleProgressKey.value));

const loginLink = computed(() => ({
  path: localePath("/login"),
  query: { redirect: route.fullPath },
}));

function goBack() {
  if (import.meta.client && window.history.state?.back) {
    router.back();
    return;
  }

  const categoryPath = localizedResourceCategorySlug(canonicalCategory, locale.value);
  navigateTo(localePath(`/resources/${categoryPath || category}`));
}

function toggleRead() {
  setRead(articleProgressKey.value, !articleIsRead.value);
}

const { data: doc } = await useAsyncData(
  () => `resources-doc-${locale.value}-${contentPath}`,
  async () => {
    const resource = await findLocalizedResource();
    return restoreNumericCitations(resource);
  }
);

const { data: resourceDocs } = await useAsyncData(
  "article-resource-availability",
  async () => {
    return await queryCollection("resources").select("path", "body").all();
  },
  { default: () => [] }
);

if (!doc.value) {
  throw createError({ statusCode: 404, statusMessage: "Not found" });
}

if (doc.value.path && doc.value.path !== contentPath) {
  await navigateTo(localePath(doc.value.path), { redirectCode: 301 });
}

const articleSubtitle = computed(() =>
  String(doc.value?.subtitle || doc.value?.excerpt || "").trim()
);

const articleHasContent = computed(() => documentHasBody(doc.value));

useHead(() =>
  articleHasContent.value
    ? {}
    : {
        meta: [{ name: "robots", content: "noindex, nofollow" }],
      }
);

async function findLocalizedResource() {
  const currentLocale = String(locale.value || "ca");
  const exact = await queryCollection("resources").path(contentPath).first();
  const canonical =
    exact ||
    (canonicalContentPath !== contentPath
      ? await queryCollection("resources").path(canonicalContentPath).first()
      : null);
  const idFromRoute = extractResourceId(article);
  const resourceId = String(canonical?.id || idFromRoute || "").trim();

  if (resourceId && currentLocale !== "ca") {
    const localized = await queryCollection("resources")
      .where("locale", "=", currentLocale)
      .where("id", "=", resourceId)
      .first();

    if (localized) return localized;
  }

  if (exact) return exact;
  if (canonical) return canonical;

  if (resourceId) {
    return await queryCollection("resources")
      .where("id", "=", resourceId)
      .first();
  }

  return null;
}

function extractResourceId(value) {
  const match = String(value || "").match(/^[a-z]{2}-\d+/i);
  return match ? match[0].toUpperCase() : "";
}

function restoreNumericCitations(resource) {
  if (!resource?.body?.value) return resource;

  return {
    ...resource,
    body: {
      ...resource.body,
      value: restoreNumericCitationNodes(resource.body.value, new WeakSet()),
    },
  };
}

function restoreNumericCitationNodes(value, seen) {
  if (!Array.isArray(value)) return value;
  if (seen.has(value)) return value;

  seen.add(value);

  if (isNumericCitationSpan(value)) {
    return `[${value[2].trim()}]`;
  }

  return value.map((item) => restoreNumericCitationNodes(item, seen));
}

function isNumericCitationSpan(value) {
  return (
    Array.isArray(value) &&
    value[0] === "span" &&
    value.length === 3 &&
    isEmptyPlainObject(value[1]) &&
    typeof value[2] === "string" &&
    /^\d+$/.test(value[2].trim())
  );
}

function isEmptyPlainObject(value) {
  return (
    value &&
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === 0
  );
}

const roadmapNodes = computed(() =>
  [...(roadmap.nodes || [])].sort((a, b) => {
    const seqA = Number.isFinite(a.seq) ? a.seq : 999999;
    const seqB = Number.isFinite(b.seq) ? b.seq : 999999;
    return seqA - seqB || String(a.id).localeCompare(String(b.id));
  })
);

const currentRoadmapNode = computed(() =>
  roadmapNodes.value.find((node) => {
    if (doc.value?.id && String(node.id) === String(doc.value.id)) return true;
    return String(node.path || "") === articleProgressKey.value;
  })
);

const recommendedArticles = computed(() => {
  const current = currentRoadmapNode.value;
  if (!current) return [];

  const afterCurrent = roadmapNodes.value.filter((node) => {
    if (String(node.id) === String(current.id)) return false;
    return Number(node.seq || 0) > Number(current.seq || 0);
  });

  const sameModule = afterCurrent.filter(
    (node) => node.category === current.category && node.module === current.module
  );
  const sameCategory = afterCurrent.filter(
    (node) => node.category === current.category && node.module !== current.module
  );

  const unique = new Map();
  for (const node of [...sameModule, ...sameCategory]) {
    unique.set(String(node.id), node);
  }

  return Array.from(unique.values()).slice(0, 3);
});

const availableResourcePaths = computed(() => {
  const paths = new Set();

  for (const resourceDoc of resourceDocs.value || []) {
    if (!documentHasBody(resourceDoc)) continue;
    paths.add(normalizePath(resourceDoc.path));
  }

  return paths;
});

const availableRecommendedArticles = computed(() =>
  recommendedArticles.value.filter((node) => hasArticle(node))
);

const unavailableRecommendedArticles = computed(() =>
  recommendedArticles.value.filter((node) => !hasArticle(node))
);

function resourceNodePath(node) {
  return localePath(localizedResourceDocumentPath(node, locale.value));
}

function hasArticle(node) {
  const paths = availableResourcePaths.value;
  return (
    paths.has(normalizePath(localizedResourceDocumentPath(node, locale.value))) ||
    paths.has(normalizePath(node.path))
  );
}

function normalizePath(value) {
  return String(value || "").replace(/\/+$/g, "");
}

function documentHasBody(resourceDoc) {
  return Array.isArray(resourceDoc?.body?.value) && resourceDoc.body.value.length > 0;
}

function roadmapNodeTitle(node) {
  return localizedResourceTitle(node, locale.value);
}

function roadmapCategoryLabel(category) {
  return resourceCategoryLabel(category, t);
}
</script>

<style scoped>
.page {
  max-width: 900px;
  margin: 0 auto;
  padding: 4.75rem 2rem 6rem;
  color: var(--text);
}

.article-header {
  max-width: 900px;
  padding: 2.75rem 0 1rem;
}

.article-header .section-title {
  max-width: 760px;
  margin: 0 auto;
}

.article-subtitle {
  max-width: 760px;
  margin: 1.1rem auto 0;
  color: var(--text-secondary);
  font-size: clamp(1.05rem, 2.2vw, 1.25rem);
  font-weight: 650;
  line-height: 1.55;
}

/* Botó enrere: no el centrem ni el movem del teu layout */
.back {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;

  margin-top: 1.65rem;
  padding: 0.75rem 1.5rem;

  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 50px;

  color: var(--text);
  font: inherit;
  font-weight: 500;
  cursor: pointer;

  text-decoration: none !important; /* blinda contra styles del markdown i globals */
  transition:
    transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1),
    border-color 220ms ease,
    background 220ms ease,
    color 220ms ease,
    box-shadow 220ms ease;
}

.back:hover,
.back:focus,
.back:focus-visible,
.back:active {
  text-decoration: none !important;
}

.back:hover {
  background: var(--surface-2);
  border-color: rgba(208, 138, 63, 0.55);
  color: var(--accent);
  transform: translate3d(-2px, 0, 0); /* suau */
  box-shadow: var(--shadow-1);
}

.article-progress {
  margin: 1.25rem auto 0;
  max-width: 760px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow-1);
  text-align: left;
}

.eyebrow {
  margin: 0 0 0.25rem;
  color: var(--accent);
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.progress-copy {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.95rem;
}

.sync-error {
  margin: 0.5rem 0 0;
  color: #fca5a5;
  font-size: 0.9rem;
}

.progress-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.progress-button,
.progress-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 42px;
  padding: 0.7rem 1rem;
  border-radius: 999px;
  font: inherit;
  font-weight: 800;
  cursor: pointer;
  transition:
    transform 0.2s ease,
    border-color 0.2s ease,
    background 0.2s ease;
}

.progress-button {
  border: 1px solid rgba(208, 138, 63, 0.7);
  background: linear-gradient(135deg, var(--accent-dark), var(--accent));
  color: #fff;
}

.progress-link {
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text);
  text-decoration: none;
}

.progress-button:hover,
.progress-link:hover {
  transform: translateY(-2px);
  border-color: var(--accent);
}

.progress-button:disabled {
  cursor: not-allowed;
  opacity: 0.48;
  transform: none;
}

/* Wrapper del markdown */
.prose {
  max-width: 760px;
  margin: 2.75rem auto 0;
}

.coming-soon-panel {
  max-width: 760px;
  margin: 2.75rem auto 0;
  padding: 1.5rem;
  border: 1px solid rgba(208, 138, 63, 0.32);
  border-radius: 14px;
  background:
    linear-gradient(135deg, rgba(208, 138, 63, 0.12), transparent 58%),
    var(--surface);
  box-shadow: var(--shadow-1);
}

.coming-soon-panel h2 {
  margin: 0;
  color: var(--text);
  font-size: 1.8rem;
  line-height: 1.15;
}

.coming-soon-panel p:not(.eyebrow) {
  margin: 0.65rem 0 0;
  color: var(--text-secondary);
  line-height: 1.6;
}

.continue-panel {
  margin-top: 3rem;
  padding: 1.25rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--shadow-1);
}

.continue-panel h2 {
  margin: 0;
  color: var(--text);
  font-size: 1.8rem;
  line-height: 1.15;
}

.continue-panel > p:not(.eyebrow) {
  margin: 0.65rem 0 0;
  color: var(--text-secondary);
  line-height: 1.6;
}

.continue-list {
  display: grid;
  gap: 0.75rem;
  margin-top: 1rem;
}

.continue-card {
  display: grid;
  gap: 0.3rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface-2);
  color: var(--text);
  text-decoration: none;
  transition:
    transform 0.2s ease,
    border-color 0.2s ease;
}

.continue-card:hover {
  transform: translateY(-2px);
  border-color: rgba(208, 138, 63, 0.58);
}

.continue-card.disabled {
  cursor: default;
  opacity: 0.7;
}

.continue-card.disabled:hover {
  transform: none;
  border-color: var(--border);
}

.continue-card span {
  color: var(--accent);
  font-size: 0.78rem;
  font-weight: 850;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.continue-card strong {
  color: var(--text);
  font-size: 1.05rem;
  line-height: 1.25;
}

.continue-card small {
  color: var(--text-secondary);
}

.guide-link {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 42px;
  margin-top: 1rem;
  padding: 0.7rem 1rem;
  border: 1px solid rgba(208, 138, 63, 0.62);
  border-radius: 999px;
  background: rgba(208, 138, 63, 0.1);
  color: var(--accent);
  font-weight: 850;
  text-decoration: none;
}

/* Estils del contingut: ARA només afecten el markdown */
.prose :deep(h2) {
  padding-top: 1.35rem;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  font-size: clamp(1.55rem, 3vw, 2.05rem);
  font-weight: 850;
  margin-top: 2.75rem;
  margin-bottom: 0.9rem;
  color: var(--text);
  line-height: 1.12;
}

.prose :deep(h2 a[href^="#"]) {
  color: inherit;
  text-decoration: none;
  pointer-events: none;
}

.prose :deep(h2 a[href^="#"]::before) {
  display: none !important;
  content: none !important;
}

.prose :deep(h2:first-child) {
  padding-top: 0;
  border-top: 0;
  margin-top: 0;
}

.prose :deep(h3) {
  font-size: 1.4rem;
  font-weight: 600;
  margin-top: 2rem;
  margin-bottom: 1rem;
  color: var(--text);
}

.prose :deep(p) {
  line-height: 1.8;
  margin-bottom: 1.5rem;
  color: var(--text-secondary);
  font-size: 1.05rem;
}

.prose :deep(ul),
.prose :deep(ol) {
  margin-bottom: 1.5rem;
  padding-left: 2rem;
  line-height: 1.8;
  color: var(--text-secondary);
}

.prose :deep(li) {
  margin-bottom: 0.5rem;
}

.prose :deep(code) {
  background: var(--surface);
  padding: 0.2rem 0.5rem;
  border-radius: 6px;
  font-size: 0.9em;
  border: 1px solid var(--border);
}

.prose :deep(.formula-line) {
  margin: 0.75rem 0 1.6rem;
  padding: 0.9rem 1rem;
  border: 1px solid rgba(208, 138, 63, 0.3);
  border-radius: 12px;
  background: rgba(208, 138, 63, 0.08);
  color: var(--text);
  font-size: 1.05rem;
  font-weight: 750;
  line-height: 1.5;
}

.prose :deep(pre) {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 1.5rem;
  overflow-x: auto;
  margin-bottom: 1.5rem;
}

.prose :deep(pre code) {
  background: none;
  padding: 0;
  border: none;
}

.prose :deep(blockquote) {
  border-left: 4px solid var(--accent);
  padding-left: 1.5rem;
  margin: 2rem 0;
  font-style: italic;
  color: var(--text-secondary);
}

.prose :deep(hr) {
  margin: 2.75rem 0;
  border: 0;
  border-top: 1px solid var(--border);
}

.prose :deep(figure) {
  margin: 2rem 0;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--shadow-1);
}

.prose :deep(figure img),
.prose :deep(figure video) {
  display: block;
  width: 100%;
  height: auto;
  background: #0b0b0b;
}

.prose :deep(figcaption) {
  padding: 0.85rem 1rem 1rem;
  color: var(--text-secondary);
  font-size: 0.92rem;
  line-height: 1.6;
  border-top: 1px solid var(--border);
}

.prose :deep(.article-note),
.prose :deep(.video-card) {
  margin: 2rem 0;
  padding: 1.15rem;
  border: 1px solid rgba(208, 138, 63, 0.35);
  border-radius: 14px;
  background:
    radial-gradient(circle at top left, rgba(208, 138, 63, 0.16), transparent 34%),
    var(--surface);
  box-shadow: var(--shadow-1);
}

.prose :deep(.article-note p),
.prose :deep(.video-card p) {
  margin-bottom: 0.75rem;
}

.prose :deep(.article-note p:last-child),
.prose :deep(.video-card p:last-child) {
  margin-bottom: 0;
}

.prose :deep(.video-card strong) {
  display: block;
  margin-bottom: 0.35rem;
  color: var(--text);
  font-size: 1.15rem;
}

.prose :deep(.video-card video) {
  display: block;
  width: 100%;
  margin: 1rem 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #0b0b0b;
}

.prose :deep(strong) {
  color: var(--text);
  font-weight: 700;
}

.prose :deep(a) {
  color: var(--accent);
  text-decoration: none;
  transition:
    color 0.2s ease,
    text-decoration-color 0.2s ease;
}

.prose :deep(a:hover) {
  color: var(--accent-light);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 768px) {
  .page {
    padding: 4rem 1.5rem;
  }

  .article-header {
    padding-top: 2rem;
  }

  .article-progress {
    align-items: stretch;
    flex-direction: column;
  }

  .progress-actions {
    justify-content: flex-start;
  }
}
</style>
