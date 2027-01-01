<template>
  <div class="container music">
    <PageHeader :title="t('musicPage.title')" />

    <!-- the latest song -->
    <section class="latest" aria-labelledby="latest-title">
      <figure class="latest__cover" :class="{ 'is-pending': !latest?.cover }">
        <img v-if="latest?.cover" :src="latest.cover" alt="" />
        <span v-else>{{ t("musicPage.pending.cover") }}</span>
      </figure>
      <div>
        <p class="latest__label">{{ t("musicPage.latestLabel") }}</p>
        <h2 id="latest-title" class="latest__title">{{ latest ? latest.title : t("musicPage.pending.title") }}</h2>
        <p class="latest__meta">{{ latest ? (latest.meta[locale] ?? latest.meta.ca) : t("musicPage.pending.meta") }}</p>
        <div class="latest__player">
          <button
            type="button"
            class="play"
            :disabled="!latest"
            :aria-label="t('musicPage.play')"
            :aria-pressed="playing === 'latest'"
            @click="latest && toggle('latest', latest.audio)"
          >
            <svg v-if="playing !== 'latest'" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
          </button>
          <div class="bar" aria-hidden="true"><i :style="{ width: `${playing === 'latest' ? progress * 100 : 0}%` }" /></div>
          <span class="latest__time">{{ clock(playing === "latest" ? current : 0) }} / {{ latest ? latest.duration : t("musicPage.pending.duration") }}</span>
        </div>
        <div class="latest__links">
          <a class="button button--outline" :href="latest?.spotify || undefined" :aria-disabled="!latest?.spotify">Spotify</a>
          <a class="button button--outline" :href="latest?.appleMusic || undefined" :aria-disabled="!latest?.appleMusic">Apple Music</a>
          <a class="button button--outline" :href="latest?.youtube || undefined" :aria-disabled="!latest?.youtube">YouTube</a>
        </div>
      </div>
    </section>

    <!-- every release -->
    <section class="row" aria-labelledby="releases-title">
      <h2 id="releases-title" class="row__title">{{ t("musicPage.releasesTitle") }}</h2>
      <ol class="releases" role="list">
        <li v-for="(r, i) in shownReleases" :key="i" class="releases__item">
          <span class="releases__year">{{ r ? r.year : t("musicPage.pending.year") }}</span>
          <span class="releases__main">
            <span class="releases__title">{{ r ? r.title : t("musicPage.pending.release") }}</span>
            <span v-if="r?.by" class="releases__by">{{ r.by }}</span>
            <span v-if="r?.credit" class="releases__by">{{ r.credit[locale] ?? r.credit.ca }}</span>
          </span>
          <!-- a recording we do not own: Spotify's own player, unaltered, in the row itself.
               It stores cookies, so it loads at once only for visitors who accepted them; the others load it with one press. -->
          <div v-if="r?.spotifyTrack" class="releases__spotify">
            <iframe
              v-if="isAccepted || openSpotify === i"
              :src="`https://open.spotify.com/embed/track/${r.spotifyTrack}`"
              :title="`Spotify: ${r.title}`"
              width="100%"
              height="80"
              allow="encrypted-media; clipboard-write"
            />
            <button v-else type="button" class="releases__load" @click="openSpotify = i">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              <span>{{ t("musicPage.playSpotify") }}<span class="sr-only">: {{ r.title }}</span></span>
              <small>{{ t("musicPage.spotifyNote") }}</small>
            </button>
          </div>
          <template v-else>
            <span class="releases__kind">{{ r ? r.kind : t("musicPage.pending.kind") }}</span>
            <button
              type="button"
              class="play play--small"
              :disabled="!r?.audio"
              :aria-label="r ? `${t('musicPage.play')}: ${r.title}` : t('musicPage.play')"
              :aria-pressed="playing === `r${i}`"
              @click="r?.audio && toggle(`r${i}`, r.audio)"
            >
              <svg v-if="playing !== `r${i}`" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
            </button>
          </template>
        </li>
      </ol>
    </section>

    <!-- videos -->
    <section class="row" aria-labelledby="videos-title">
      <h2 id="videos-title" class="row__title">{{ t("musicPage.videosTitle") }}</h2>
      <div class="videos">
        <template v-if="videos.length">
          <iframe
            v-for="v in videos"
            :key="v.youtubeId"
            class="video"
            :src="`https://www.youtube-nocookie.com/embed/${v.youtubeId}`"
            :title="v.title"
            loading="lazy"
            allow="encrypted-media; picture-in-picture"
            allowfullscreen
          />
        </template>
        <figure v-for="n in videos.length ? 0 : 3" v-else :key="n" class="video is-pending"><span>{{ t("musicPage.pending.video") }}</span></figure>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { latest, releases, videos, type Release } from "../../data/music";

const { t, locale } = useI18n();

useSeoMeta({
  title: () => t("musicPage.title"),
  description: () => t("musicPage.seoDescription"),
  // not indexed until it has real songs
  robots: releases.length ? undefined : "noindex",
});

// with no releases yet, three placeholder rows, as in the approved mockup
const shownReleases = computed<(Release | null)[]>(() => (releases.length ? releases : [null, null, null]));

const playing = ref<string | null>(null);
// visitors who accepted cookies get Spotify's player at once; the others load it themselves
const { isAccepted } = useCookieConsent();
const openSpotify = ref<number | null>(null);
const progress = ref(0);
const current = ref(0);
let audio: HTMLAudioElement | null = null;

function toggle(id: string, src: string) {
  if (playing.value === id && audio) {
    audio.pause();
    playing.value = null;
    return;
  }
  audio?.pause();
  audio = new Audio(src);
  audio.addEventListener("timeupdate", () => {
    if (!audio) return;
    current.value = audio.currentTime;
    progress.value = audio.duration ? audio.currentTime / audio.duration : 0;
  });
  audio.addEventListener("ended", () => { playing.value = null; });
  playing.value = id;
  void audio.play();
}

function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

onBeforeUnmount(() => audio?.pause());
</script>

<style scoped>
.music {
  padding-bottom: clamp(3rem, 6vw, 5rem);
}

/* ---------- The latest song: one panel of cloth ---------- */
.latest {
  display: grid;
  grid-template-columns: minmax(12rem, 20rem) minmax(0, 1fr);
  gap: clamp(1.5rem, 4vw, 3.5rem);
  align-items: center;
  margin-top: clamp(2rem, 4vw, 3rem);
  padding: clamp(1.5rem, 3vw, 2.25rem);
  border-radius: var(--radius-md);
  background: var(--surface-highlight);
}

.latest__cover {
  margin: 0;
  aspect-ratio: 1;
  border-radius: 0.5rem;
  overflow: hidden;
  background: var(--surface-page);
  display: grid;
  place-items: center;
  color: var(--content-secondary);
}

.latest__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.latest__label,
.latest__meta {
  color: var(--content-secondary);
}

.latest__label {
  font-size: 0.95rem;
}

.latest__title {
  margin-top: 0.35rem;
  font-size: clamp(1.6rem, 3vw, 2.4rem);
  line-height: 1.1;
  letter-spacing: -0.025em;
}

.latest__meta {
  margin-top: 0.5rem;
}

.latest__player {
  display: flex;
  align-items: center;
  gap: 1rem;
  max-width: 30rem;
  margin-block: 1.5rem 1.25rem;
}

.latest__time {
  color: var(--content-secondary);
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.latest__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.latest__links [aria-disabled="true"] {
  pointer-events: none;
}

.bar {
  flex: 1;
  height: 0.5rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--content-primary) 12%, transparent);
  overflow: hidden;
}

.bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--content-primary);
}

.play {
  flex: none;
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  border: 0;
  border-radius: 50%;
  background: var(--content-primary);
  color: var(--surface-page);
  cursor: pointer;
}

.play:disabled {
  cursor: default;
  opacity: 0.55;
}

.play--small {
  width: 2.75rem;
  height: 2.75rem;
}

/* ---------- Rows: the same 2px line and 12rem column as Services ---------- */
.row {
  display: grid;
  grid-template-columns: 12rem minmax(0, 1fr);
  gap: 1rem clamp(1.5rem, 4vw, 3.5rem);
  margin-top: clamp(3rem, 5vw, 4rem);
  padding-top: 1.25rem;
  border-top: 2px solid var(--content-primary);
}

.row__title {
  font-size: 1.6rem;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.row__text {
  max-width: 60ch;
  color: var(--content-secondary);
  font-size: 1.05rem;
}

.row__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.75rem;
  margin-top: 1.25rem;
}

.releases {
  margin: 0;
  padding: 0;
  list-style: none;
}

.releases__item {
  display: grid;
  grid-template-columns: 4rem minmax(0, 1fr) 10rem auto;
  align-items: center;
  gap: 1rem;
  min-height: 3.5rem;
  border-bottom: 1px solid var(--border-default);
}

.releases__item:first-child {
  border-top: 1px solid var(--border-default);
}

.releases__year,
.releases__kind {
  color: var(--content-secondary);
  font-variant-numeric: tabular-nums;
}

.releases__main {
  display: grid;
  gap: 0.1rem;
  padding-block: 0.75rem;
}

.releases__title {
  font-weight: 600;
}

.releases__by {
  color: var(--content-secondary);
  font-size: 0.95rem;
}

/* Spotify's compact player sits at the end of the row, where the other rows have their kind and play button */
.releases__spotify {
  grid-column: 3 / -1;
  width: 20rem;
  padding-block: 0.6rem;
}

.releases__spotify iframe {
  display: block;
  border: 0;
  border-radius: 12px;
}

/* before cookies are accepted: one press loads the player */
.releases__load {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 0.1rem 0.75rem;
  width: 100%;
  height: 5rem;
  padding: 0 1rem;
  align-content: center;
  line-height: 1.3;
  border: 1px solid var(--control-border);
  border-radius: 12px;
  background: transparent;
  color: var(--content-primary);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.releases__load:hover {
  border-color: var(--content-primary);
}

.releases__load svg {
  grid-row: span 2;
}

.releases__load small {
  color: var(--content-secondary);
  font-size: 0.8rem;
  font-weight: 400;
}

.videos {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}

.video {
  width: 100%;
  margin: 0;
  aspect-ratio: 16 / 9;
  border: 0;
  border-radius: 0.5rem;
  background: var(--surface-highlight);
  display: grid;
  place-items: center;
  color: var(--content-secondary);
}

@media (max-width: 899px) {
  .latest,
  .row {
    grid-template-columns: 1fr;
  }

  .latest__cover {
    width: min(100%, 16rem);
  }

  .releases__item {
    grid-template-columns: 3rem minmax(0, 1fr) auto;
  }

  .releases__kind {
    display: none;
  }

  /* on a narrow screen the Spotify player takes the whole row: it needs 280px */
  .releases__spotify {
    grid-column: 1 / -1;
    width: 100%;
    padding-top: 0;
  }

  .videos {
    grid-template-columns: 1fr;
  }
}
</style>
