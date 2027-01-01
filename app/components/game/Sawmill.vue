<template>
  <dialog
    ref="panel"
    class="saw"
    aria-labelledby="saw-title"
    @cancel.prevent="emit('close')"
  >
    <div class="top">
      <span>La serradora del riu</span>
      <button
        class="leave"
        type="button"
        aria-label="Deixa la serradora"
        @click="emit('close')"
      >
        ×
      </button>
    </div>
    <h2 id="saw-title">
      {{ finished ? "Tres talls fets" : "Talla per la marca" }}
    </h2>
    <p v-if="finished">
      Ja pots construir el camí de taulons amb dos troncs per tram.
    </p>
    <p v-else-if="manual">
      Mou la fulla amb les fletxes fins a la franja daurada i talla.
    </p>
    <p v-else>
      Quan la fulla entri a la franja daurada, talla. Com més al centre, més
      punts.
    </p>
    <svg viewBox="0 0 600 145" aria-hidden="true">
      <defs>
        <linearGradient id="oak" x2="0" y2="1">
          <stop stop-color="#f8d492" />
          <stop offset=".04" stop-color="#d89e59" />
          <stop offset=".52" stop-color="#b7753d" />
          <stop offset=".95" stop-color="#dba468" />
          <stop offset="1" stop-color="#95552e" />
        </linearGradient>
        <linearGradient id="iron">
          <stop stop-color="#514f51" />
          <stop offset=".5" stop-color="#cfd9dd" />
          <stop offset="1" stop-color="#7c868b" />
        </linearGradient>
        <pattern id="tooth" width="9" height="9" patternUnits="userSpaceOnUse">
          <path d="M0 0H9L2 9Z" fill="#dbe5e8" />
        </pattern>
      </defs>
      <path
        d="M24 50H576V125L569 132H30L24 126Z"
        fill="#71472e"
        stroke="#382117"
        stroke-width="3"
      />
      <rect x="24" y="46" width="552" height="72" rx="3" fill="url(#oak)" />
      <g v-once fill="none" stroke="#71411a">
        <path
          v-for="i in 27"
          :key="i"
          :d="grain(i)"
          :opacity="0.15 + (i % 4) * 0.06"
        />
        <ellipse
          v-for="i in 4"
          :key="'k' + i"
          cx="239"
          cy="76"
          :rx="i * 6"
          :ry="i * 1.9"
          opacity=".42"
        />
      </g>
      <g
        v-for="(mark, i) in sawMarks"
        :key="mark"
        :transform="'translate(' + (24 + 552 * mark) + ' 0)'"
      >
        <template v-if="i < cuts.length">
          <path d="M-3 46L-4 132H3V46Z" fill="#1c1710" />
          <path
            d="M-9 24l6 6 13-14"
            stroke="#9cdec5"
            stroke-width="5"
            fill="none"
          />
        </template>
        <template v-else-if="i === cuts.length">
          <rect
            :x="-radius"
            y="41"
            :width="radius * 2"
            height="83"
            fill="#ffce53"
            fill-opacity=".72"
            stroke="#ffe199"
            stroke-width="2.5"
          />
          <path
            d="M0 43V125"
            stroke="#6b3f12"
            stroke-dasharray="6 4"
            stroke-width="3"
          />
        </template>
        <path
          v-else
          d="M0 46V118"
          stroke="#ffe1ad"
          stroke-width="3"
          stroke-dasharray="6 6"
        />
      </g>
      <g
        v-if="!finished"
        :transform="'translate(' + (24 + position * 552) + ' 0)'"
      >
        <path
          d="M-13 12H13L8 102H-8Z"
          fill="url(#iron)"
          stroke="#26231d"
          stroke-width="2"
        />
        <rect x="-8" y="99" width="16" height="9" fill="url(#tooth)" />
        <path d="M0 10V130" stroke="#fff" stroke-width="3" />
        <rect
          x="-18"
          y="4"
          rx="3"
          width="36"
          height="16"
          fill="#253436"
          stroke="#eaf4ef"
          stroke-width="2"
        />
        <path d="M-7 9H7L0 16Z" fill="#ffc76c" />
      </g>
    </svg>
    <div class="score" aria-live="polite">
      <strong>{{ message || cuts.length + " / 3 talls" }}</strong>
      <span>{{ total }} / 300</span>
    </div>
    <div v-if="!finished" class="actions">
      <button
        v-if="manual"
        type="button"
        aria-label="Mou la fulla a l’esquerra"
        @click="move(-1)"
      >
        ←
      </button>
      <button ref="primary" type="button" class="primary" @click="cut">
        Talla <kbd v-if="!touch">E</kbd>
      </button>
      <button
        v-if="manual"
        type="button"
        aria-label="Mou la fulla a la dreta"
        @click="move(1)"
      >
        →
      </button>
      <button v-else type="button" @click="manual = true">Ajust manual</button>
    </div>
    <div v-else class="actions">
      <button type="button" class="primary" @click="emit('plan')">
        Veure el plànol
      </button>
      <button type="button" @click="retry">Torna-hi</button>
    </div>
    <p class="foot">
      {{
        best
          ? "Rècord · " + best + " / 300"
          : "Premi · Plànol del camí de taulons"
      }}
    </p>
  </dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from "vue";
import { gradeCut, sawMarks, sawWindow, sawPosition } from "~/lib/game/sawCuts";

const props = defineProps<{ best: number; touch: boolean; still: boolean }>();
const emit = defineEmits<{ close: []; plan: []; score: [points: number] }>();
const panel = ref<HTMLDialogElement>(),
  primary = ref<HTMLButtonElement>();
const cuts = ref<number[]>([]),
  position = ref(0),
  manual = ref(props.still);
const message = ref("");
const finished = computed(() => cuts.value.length === sawMarks.length);
const total = computed(() => cuts.value.reduce((sum, n) => sum + n, 0));
const radius = computed(() => (sawWindow[cuts.value.length] ?? 0) * 552);

function grain(i: number) {
  const y = 47 + i * 2.52,
    bend = Math.sin(i * 2.38) * 6;
  return (
    "M25 " +
    y +
    " Q120 " +
    (y + bend) +
    " 196 " +
    y +
    " q43 " +
    (y < 76 ? -9 : 9) +
    " 87 0 T575 " +
    y
  );
}
let elapsed = 0,
  last = 0,
  holdUntil = 0;
function advance(now: number) {
  const step = Math.min(60, Math.max(0, now - last));
  last = now;
  if (finished.value || now < holdUntil) return;
  if (holdUntil) {
    message.value = "";
    holdUntil = 0;
  }
  if (manual.value) return;
  elapsed += step;
  position.value = sawPosition(elapsed);
}
function move(direction: number) {
  if (finished.value) return;
  manual.value = true;
  position.value = Math.min(
    1,
    Math.max(0, (Math.round(position.value * 25) + direction) / 25),
  );
}
function cut() {
  const now = performance.now();
  if (finished.value || now < holdUntil) return;
  const mark = cuts.value.length;
  const points = gradeCut(mark, position.value);
  holdUntil = now + 400;
  if (!points) {
    message.value = manual.value
      ? position.value < sawMarks[mark]!
        ? "Més a la dreta →"
        : "← Més a l’esquerra"
      : "Fora de la marca. Torna-ho a provar.";
    return;
  }
  cuts.value.push(points);
  if (finished.value) {
    message.value =
      props.best > 0 && total.value > props.best
        ? "Nou rècord!"
        : "Camí de taulons";
    emit("score", total.value);
  } else {
    message.value = cuts.value.length + " / 3 talls · +" + points;
  }
}
function retry() {
  cuts.value = [];
  elapsed = holdUntil = 0;
  position.value = 0;
  message.value = "";
}
function control(key: string) {
  if (key === "escape") emit("close");
  else if (key === "e") finished.value ? retry() : cut();
  else if (key === "arrowleft" || key === "arrowright")
    move(key === "arrowleft" ? -1 : 1);
}
defineExpose({ advance, control });
onMounted(() => {
  panel.value?.showModal();
  primary.value?.focus();
});
onBeforeUnmount(() => panel.value?.close());
</script>

<style scoped>
.saw {
  margin: auto;
  box-sizing: border-box;
  width: min(36rem, calc(100% - 1.25rem));
  max-height: calc(100dvh - 1rem);
  overflow: auto;
  border: 1px solid #e4bb724a;
  border-radius: 20px;
  padding: 1rem clamp(1rem, 4vw, 2rem);
  background: linear-gradient(135deg, #253931, #121e1b 80%);
  box-shadow: 0 12px 70px #0007;
  color: #f8efdd;
  font: inherit;
  touch-action: manipulation;
}
.saw::backdrop {
  background: #07120ea6;
}
.top,
.actions,
.score {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
}
.top {
  font-size: 0.77rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: #ffd280;
  font-weight: 700;
}
h2 {
  font-size: clamp(1.38rem, 4.7vw, 2rem);
  letter-spacing: -0.03em;
  line-height: 1.15;
  margin: 0 0 0.4rem;
}
p {
  line-height: 1.35;
  color: #dbddcf;
  margin: 0;
  font-size: 0.98rem;
}
svg {
  display: block;
  width: 100%;
  margin: 0.65rem auto 0.28rem;
}
.score {
  font-variant-numeric: tabular-nums;
  min-height: 2.4rem;
  margin-bottom: 0.6rem;
  font-size: 0.94rem;
}
.score span {
  white-space: nowrap;
  color: #f8d188;
}
button {
  color: inherit;
  font: inherit;
  font-weight: 650;
  cursor: pointer;
  background: #ffffff0b;
  border: 1px solid #ffffff3a;
  padding: 0.7rem;
  border-radius: 0.85rem;
  min-height: 46px;
  min-width: 46px;
}
.leave {
  font-size: 1.65rem;
  line-height: 1;
  padding: 0;
  border-color: transparent;
  background: none;
}
.primary {
  flex: 1;
  background: #ffd082;
  color: #281c13;
}
button:hover {
  filter: brightness(1.12);
}
button:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 3px;
}
kbd {
  margin-left: 0.5rem;
  padding: 0.1rem 0.35rem;
  border: 1px solid;
  border-radius: 0.35rem;
}
.foot {
  font-size: 0.88rem;
  margin: 0.9rem 0 0.15rem;
  text-align: center;
  color: #ccd8c9;
}
@media (max-height: 480px) {
  .saw {
    padding: 0.35rem 1rem;
  }
  .top {
    float: right;
  }
  .top span,
  .foot {
    display: none;
  }
  svg {
    max-height: 25vh;
    margin: 0.25rem auto;
  }
  .score {
    min-height: 1.7rem;
    margin-bottom: 0.23rem;
  }
  h2 {
    font-size: 1.2rem;
  }
  p {
    font-size: 0.9rem;
  }
}
</style>
