<template>
  <section class="door" aria-label="Guillem Vila">
    <div class="door__bg" aria-hidden="true">
      <img v-if="bg?.type === 'image'" :src="bg.src" :alt="bg.alt" />
      <video
        v-else-if="bg?.type === 'video'"
        ref="video"
        :src="bg.src"
        :poster="bg.poster"
        autoplay
        loop
        playsinline
        :muted="!soundOn"
      />
      <span v-else class="door__light" :style="light" />
    </div>

    <h1 class="door__name"><img src="/images/home/name.svg" alt="Guillem Vila" width="698" height="190" /></h1>

    <div class="door__in door__top">
      <span>
        <b>{{ t("home.door.place") }}</b>
        <ClientOnly><span> · {{ time }}</span></ClientOnly>
      </span>
      <span class="door__sound" role="group" :aria-label="t('home.door.sound')">
        <span aria-hidden="true">{{ t("home.door.sound") }}</span>
        <button type="button" :aria-pressed="!soundOn" @click="setSound(false)">{{ t("home.door.soundOff") }}</button>
        <button type="button" :aria-pressed="soundOn" @click="setSound(true)">{{ t("home.door.soundOn") }}</button>
      </span>
    </div>

    <div class="door__in door__bottom">
      <div class="song">
        <button
          type="button"
          class="song__play"
          :aria-label="soundOn ? t('home.door.pause') : t('home.door.play')"
          :aria-disabled="!latest"
          @click="setSound(!soundOn)"
        >
          <svg v-if="!soundOn" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          <svg v-else width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
        </button>
        <div class="song__body">
          <LocaleLink class="song__title" to="/music">{{ latest ? latest.title : t("musicPage.pending.title") }}</LocaleLink>
          <div class="song__wave" aria-hidden="true">
            <i v-for="(h, i) in bars" :key="i" :class="{ done: i / bars.length < progress }" :style="{ height: `${h}%` }" />
          </div>
          <span class="song__time">{{ clock(current) }} / {{ latest ? latest.duration : t("musicPage.pending.duration") }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { latest } from "../../../data/music";
import { doorBackground } from "../../../data/home";

const { t } = useI18n();
const bg = doorBackground;

// With no photo or video, the background is the light of the hour in the studio:
// dawn, day, dusk and night, following the real time in Riells.
const HOUR_LIGHT: [hour: number, bg: string, sun: string][] = [
  [0, "#0d0e14", "rgb(60 70 120 / 0.35)"],
  [6, "#1b1820", "rgb(214 128 92 / 0.7)"],
  [9, "#2a2a30", "rgb(240 214 170 / 0.25)"],
  [14, "#2c2b2f", "rgb(240 224 196 / 0.22)"],
  [19, "#1e1618", "rgb(226 120 60 / 0.75)"],
  [21, "#111219", "rgb(90 80 140 / 0.35)"],
];
const hour = ref<number | null>(null);
const light = computed(() => {
  if (hour.value === null) return {};
  const h = hour.value;
  const [, bg, sun] = [...HOUR_LIGHT].reverse().find(([from]) => from <= h) ?? HOUR_LIGHT[0]!;
  return { "--light-bg": bg, "--light-sun": sun, "--light-x": `${10 + (80 * h) / 24}%` };
});

// the place has its own time: the studio's clock
const time = ref("");
let timer: ReturnType<typeof setInterval> | undefined;
const tick = () => {
  const now = new Date();
  time.value = now.toLocaleTimeString("ca-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" });
  hour.value = Number(now.toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false })) % 24;
};
onMounted(() => {
  tick();
  timer = setInterval(tick, 10000);
});

// a fixed, hand-shaped wave (the same on server and client)
const bars = Array.from({ length: 64 }, (_, i) => Math.round(28 + 60 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.23))));

// sound on means the door plays: the latest song, and the background video's own sound
const soundOn = ref(false);
const current = ref(0);
const progress = ref(0);
let audio: HTMLAudioElement | null = null;

function setSound(on: boolean) {
  if (!latest) return;
  soundOn.value = on;
  if (!audio) {
    audio = new Audio(latest.audio);
    audio.addEventListener("timeupdate", () => {
      if (!audio) return;
      current.value = audio.currentTime;
      progress.value = audio.duration ? audio.currentTime / audio.duration : 0;
    });
    audio.addEventListener("ended", () => {
      soundOn.value = false;
      current.value = 0;
      progress.value = 0;
    });
  }
  if (on) void audio.play();
  else audio.pause();
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

onBeforeUnmount(() => {
  audio?.pause();
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
/* The door is always dark, in both themes: a room with the work switched on. */
.door {
  --door-text: #ecebee;
  --door-text-2: #b4b3bb;
  --door-accent: #e2a35c;
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-rows: auto 1fr;
  min-height: 100svh;
  padding-top: var(--header-height); /* the site header is fixed on top of the door */
  overflow: hidden;
  background: #101012;
  color: var(--door-text);
}

.door__bg {
  position: absolute;
  inset: 0;
  z-index: -1;
}

.door__bg img,
.door__bg video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.door__bg:has(img, video)::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgb(10 10 12 / 0.5), transparent 35%, rgb(10 10 12 / 0.75));
}

.door__light {
  display: block;
  height: 100%;
  background:
    radial-gradient(110% 85% at var(--light-x, 50%) 120%, var(--light-sun, transparent), transparent 70%),
    var(--light-bg, #101012);
  transition: background 2s ease;
}

@media (prefers-reduced-motion: reduce) {
  .door__light {
    transition: none;
  }
}

/* The name: a drawn wordmark, centred on the door. */
.door__name {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: grid;
  place-items: center;
  margin: 0;
  pointer-events: none;
}

.door__name img {
  width: min(52vw, 40rem);
  height: auto;
}

.door__in {
  width: min(100% - 4.5rem, 80rem);
  margin-inline: auto;
}

.door__top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding-block: 1.1rem;
  color: var(--door-text-2);
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
}

.door__top b {
  color: var(--door-text);
  font-weight: 600;
}

.door__sound {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.door__sound button {
  min-width: 3rem;
  min-height: 2.75rem;
  border: 1px solid rgb(255 255 255 / 0.3);
  border-radius: 0.4rem;
  background: transparent;
  color: var(--door-text-2);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.door__sound button[aria-pressed="true"] {
  border-color: var(--door-text);
  background: var(--door-text);
  color: #101012;
}

.door__bottom {
  align-self: end;
  padding-bottom: 2rem;
}

.song {
  display: flex;
  align-items: center;
  gap: 1rem;
  max-width: 30rem;
}

.song__play {
  flex: none;
  display: grid;
  place-items: center;
  width: 3.5rem;
  height: 3.5rem;
  border: 0;
  border-radius: 50%;
  background: var(--door-accent);
  color: #1e1e21;
  cursor: pointer;
}

.song__play[aria-disabled="true"] {
  cursor: default;
  background: #4a4a52;
  color: #b4b3bb;
}

.song__body {
  flex: 1;
  min-width: 0;
}

.song__title {
  color: var(--door-text);
  font-weight: 650;
  text-decoration: none;
}

.song__title:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.song__wave {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 2.25rem;
  margin-top: 0.45rem;
  overflow: hidden;
}

.song__wave i {
  flex: 1;
  min-width: 2px;
  border-radius: 2px;
  background: rgb(255 255 255 / 0.35);
}

.song__wave i.done {
  background: var(--door-accent);
}

.song__time {
  color: var(--door-text-2);
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.door :focus-visible {
  outline: 3px solid var(--door-accent);
  outline-offset: 3px;
}

/* The door is a full-bleed dark band: the footer sits right against it, with no gap.
   Unlayered on purpose, so it outweighs the footer's own (scoped) margin. */
:global(.main:has(> .door) + .site-footer) {
  margin-top: 0;
}

@media (max-width: 899px) {
  .door__in {
    width: calc(100% - 2.5rem);
  }

  .door__name img {
    width: 72vw;
  }
}
</style>
