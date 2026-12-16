<template>
  <section class="listen" :data-version="version" aria-labelledby="listen-title">
    <div class="listen__head">
      <h2 id="listen-title" class="listen__title">{{ $t("homePage.listen.title") }}</h2>
      <span class="listen__credit placeholder">{{ $t("homePage.listen.credit") }}</span>
    </div>

    <!-- Ranures com les dels difusors de fusta de l'estudi: decoratiu, el text ho explica -->
    <div class="wave" aria-hidden="true">
      <span v-for="(h, i) in bars" :key="i" :style="{ height: h + '%' }" />
    </div>

    <div class="listen__controls">
      <button
        class="play"
        type="button"
        :aria-disabled="!ready"
        :aria-label="!ready ? `${$t('homePage.listen.play')} (${$t('homePage.listen.pending')})` : playing ? $t('homePage.listen.pause') : $t('homePage.listen.play')"
        @click="toggle"
      >
        <svg v-if="!playing" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
        <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>
      </button>

      <div class="switch" role="group" :aria-label="$t('homePage.listen.group')">
        <button type="button" :aria-pressed="version === 'before'" @click="setVersion('before')">
          {{ $t("homePage.listen.before") }}
        </button>
        <button type="button" :aria-pressed="version === 'after'" @click="setVersion('after')">
          {{ $t("homePage.listen.after") }}
        </button>
      </div>

      <span class="listen__time">{{ format(current) }} / {{ format(homeListen.durationSeconds) }}</span>
    </div>

    <p class="listen__note">
      <strong>{{ $t("homePage.listen.levelTitle") }}</strong>
      {{ $t("homePage.listen.levelText") }}
    </p>
  </section>
</template>

<script setup>
import { homeListen } from "~/data/homeListen";

const version = ref("after");
const playing = ref(false);
const current = ref(0);
const ready = Boolean(homeListen.before && homeListen.after);
let audio = null;

// Forma d'ona de mostra (determinista perquè SSR i client coincideixin)
const N = 64;
const shapes = { before: [], after: [] };
let seed = 7;
const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
for (let i = 0; i < N; i++) {
  const t = i / N;
  const form = 0.45 + 0.35 * Math.sin(t * Math.PI * 3.2 - 0.6) + (t > 0.55 && t < 0.85 ? 0.2 : 0);
  const r = rnd();
  shapes.after.push(Math.round(Math.min(1, Math.max(0.28, form * 0.95 + r * 0.12)) * 100));
  shapes.before.push(Math.round(Math.min(1, Math.max(0.08, form * (0.35 + r * 0.75))) * 100));
}
const bars = computed(() => shapes[version.value]);

function load() {
  if (audio || !ready) return;
  audio = { before: new Audio(homeListen.before), after: new Audio(homeListen.after) };
  for (const el of Object.values(audio)) {
    el.preload = "auto";
    el.addEventListener("timeupdate", () => { if (el === audio[version.value]) current.value = el.currentTime; });
    el.addEventListener("ended", () => { playing.value = false; });
  }
}

function toggle() {
  if (!ready) return;
  load();
  const el = audio[version.value];
  if (playing.value) { el.pause(); playing.value = false; }
  else { el.play(); playing.value = true; }
}

// Canvi instantani al mateix punt de la cançó
function setVersion(next) {
  if (next === version.value) return;
  if (audio && playing.value) {
    const from = audio[version.value], to = audio[next];
    to.currentTime = from.currentTime;
    from.pause();
    to.play();
  }
  version.value = next;
}

const format = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

onBeforeUnmount(() => { if (audio) Object.values(audio).forEach((el) => el.pause()); });
</script>

<style scoped>
/* La consola és fosca en els dos temes: representa un aparell */
.listen {
  --console-text: #ecebee;
  --console-text-2: #a9a8b0;
  --console-line: #3a3a42;
  background: var(--surface-console);
  color: var(--console-text);
  border-radius: var(--radius-lg);
  padding: clamp(var(--space-250), 3vw, var(--space-400));
}

.listen__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-200);
  margin-bottom: var(--space-250);
}

.listen__title {
  color: var(--console-text);
  font-size: var(--font-size-md);
}

.listen__credit {
  color: var(--console-text-2);
  font-size: var(--font-size-sm);
}

.wave {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 9rem;
  margin-bottom: var(--space-300);
}

.wave span {
  flex: 1;
  min-width: 2px;
  border-radius: var(--radius-pill);
  background: #55555e;
  transition: height 280ms var(--ease-out), background-color 280ms var(--ease-out);
}

.listen[data-version="after"] .wave span {
  background: #dcdbe0;
}

.listen__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-200);
}

.play {
  display: inline-grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  border-radius: 50%;
  background: var(--console-text);
  color: var(--surface-console);
}

.play[aria-disabled="true"] {
  opacity: 0.55;
  cursor: not-allowed;
}

.switch {
  display: inline-flex;
  padding: 4px;
  border-radius: var(--radius-pill);
  background: var(--console-line);
}

.switch button {
  min-height: var(--control-height);
  padding-inline: var(--space-250);
  border-radius: var(--radius-pill);
  color: var(--console-text);
  font-weight: var(--font-weight-semibold);
}

.switch button[aria-pressed="true"] {
  background: var(--console-text);
  color: var(--surface-console);
}

.listen button:focus-visible {
  outline: 3px solid var(--copper-action-dark);
  outline-offset: 3px;
}

.listen__time {
  margin-left: auto;
  color: var(--console-text-2);
  font-variant-numeric: tabular-nums;
}

.listen__note {
  margin-top: var(--space-250);
  padding-top: var(--space-200);
  border-top: 1px solid var(--console-line);
  color: var(--console-text-2);
  font-size: var(--font-size-sm);
}

.listen__note strong {
  color: var(--console-text);
  font-weight: var(--font-weight-semibold);
}

@media (max-width: 560px) {
  .listen__time {
    margin-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wave span {
    transition: none;
  }
}
</style>
