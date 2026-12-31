<template>
  <div class="container poetry">
    <PageHeader :title="t('poetryPage.title')" />

    <!-- The page is the poem: the newest one, or the one in the address -->
    <article class="row poem" aria-labelledby="poem-title">
      <p class="poem__meta">
        {{ t("poetryPage.poem") }} {{ current.number }}<template v-if="current.date"> · {{ formatDate(current.date) }}</template>
      </p>
      <h2 id="poem-title" class="poem__title">{{ current.title }}</h2>
      <!-- Each stanza is a paragraph and each line its own block, so a line that
           does not fit wraps with a hanging indent and never reads as a new line -->
      <div class="poem__text" lang="ca">
        <p v-for="(stanza, st) in current.stanzas" :key="st" class="stanza">
          <span v-for="(line, l) in stanza" :key="l" class="line">{{ line }}</span>
        </p>
      </div>
    </article>

    <!-- The other poems: only shown once there is more than one -->
    <section v-if="others.length" class="row" aria-labelledby="others-title">
      <h2 id="others-title" class="row__title">{{ t("poetryPage.othersTitle") }}</h2>
      <ol class="poems" role="list">
        <li v-for="p in others" :key="p.number">
          <NuxtLink class="poems__item" :to="localePath(`/poetry/${p.number}`)">
            <span class="poems__number"><span class="sr-only">{{ t("poetryPage.poem") }} </span>{{ p.number }}</span>
            <span class="poems__title" lang="ca">{{ p.title }}</span>
            <span v-if="p.date" class="poems__date">{{ formatDate(p.date) }}</span>
          </NuxtLink>
        </li>
      </ol>
    </section>
  </div>
</template>

<script setup lang="ts">
import { poems } from "~/data/poems";

const { t, locale } = useI18n();
const route = useRoute();
const localePath = useLocalePath();

// Newest first
const ordered = [...poems].sort((a, b) => b.number - a.number);

// /poetry shows the newest poem; /poetry/3 shows poem 3
const current = computed(() => {
  const param = route.params.number;
  if (!param) return ordered[0]!;
  const found = ordered.find((p) => String(p.number) === param);
  if (!found) throw createError({ statusCode: 404, statusMessage: "Poem not found", fatal: true });
  return found;
});

// The poem on show is not repeated in the list below it
const others = computed(() => ordered.filter((p) => p.number !== current.value.number));

// "2026-01" -> month and year in the language of the page
function formatDate(date: string) {
  const [year, month] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale.value, { month: "long", year: "numeric" }).format(new Date(year!, (month ?? 1) - 1, 1));
}

useSeoMeta({
  title: () => `${current.value.title} · ${t("poetryPage.title")}`,
  description: () => current.value.stanzas[0]!.slice(0, 2).join(" "),
});
</script>

<style scoped>
/* A short poem should not leave a hole before the footer */
.poetry {
  padding-bottom: clamp(1rem, 2vw, 2rem);
}

/* The same 2px line and 12rem column as Services and Music */
.row {
  display: grid;
  grid-template-columns: 12rem minmax(0, 1fr);
  gap: 1rem clamp(1.5rem, 4vw, 3.5rem);
  margin-top: clamp(3rem, 5vw, 4rem);
  padding-top: 1.25rem;
  border-top: 2px solid var(--content-primary);
}

.poem {
  margin-top: clamp(2rem, 4vw, 3rem);
}

.row__title {
  font-size: 1.6rem;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

/* The number and the date are a quiet line: the title is the heading */
.poem__meta {
  grid-area: 1 / 1;
  align-self: end;
  padding-bottom: 0.2rem;
  color: var(--content-secondary);
}

.poem__title {
  grid-area: 1 / 2;
  justify-self: start;
  font-size: 1.6rem;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.poem__text {
  grid-area: 2 / 2;
  max-width: 34rem;
  margin-top: 1rem;
  font-size: 1.25rem;
  line-height: 1.65;
}

.stanza + .stanza {
  margin-top: 1.65em;
}

/* A wrapped line is indented; a new line starts at the margin */
.line {
  display: block;
  padding-left: 2em;
  text-indent: -2em;
}

.poems {
  margin: 0;
  padding: 0;
  list-style: none;
}

.poems li {
  border-bottom: 1px solid var(--border-default);
}

.poems__item {
  display: grid;
  grid-template-columns: 2.5rem minmax(0, 1fr) auto;
  gap: 1rem;
  align-items: baseline;
  min-height: 3.25rem;
  padding-block: 0.85rem;
  color: inherit;
  text-decoration: none;
}

.poems__item:hover .poems__title,
.poems__item:focus-visible .poems__title {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.poems__number,
.poems__date {
  color: var(--content-secondary);
  font-variant-numeric: tabular-nums;
}

.poems__title {
  font-size: 1.1rem;
}

@media (max-width: 899px) {
  .row {
    grid-template-columns: 1fr;
  }

  .poem {
    row-gap: 0;
  }

  .poem__meta,
  .poem__title,
  .poem__text {
    grid-area: auto;
  }

  .poem__title {
    margin-top: 0.75rem;
  }

  .poem__text {
    margin-top: 2rem;
    font-size: 1.125rem;
  }

  .poems__item {
    grid-template-columns: 2rem minmax(0, 1fr);
  }

  .poems__date {
    grid-column: 2;
    font-size: 0.9rem;
  }
}
</style>
