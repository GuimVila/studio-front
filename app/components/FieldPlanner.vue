<script setup lang="ts">
import { computed, ref } from "vue";
import {
  cropNames,
  crops,
  dimensions,
  rowCost,
  type Crop,
  type Field,
} from "~/lib/game/field";

const props = defineProps<{
  initial: Field;
  seed: boolean;
  sunSeed: boolean;
  branches: number;
  replant: boolean;
}>();
const emit = defineEmits<{ confirm: [field: Field] }>();
const locked = (k: Crop) =>
  (k === "flax" && !props.seed) || (k === "sunflower" && !props.sunSeed);
const a = ref(0),
  b = ref((props.initial.rows.length - 1) * 5 + props.initial.width - 1);
const bounds = computed(() => dimensions(a.value, b.value));
const choices = ref<Crop[]>(
  Array.from(
    { length: 4 },
    (_, i) => props.initial.rows[i] ?? (i % 2 ? "carrot" : "wheat"),
  ),
);
const rows = computed(() =>
  choices.value.slice(bounds.value.top, bounds.value.top + bounds.value.height),
);
const cost = computed(() => rowCost(bounds.value.width) * rows.value.length);
const anchor = ref<number | null>(null);
let down = -1;
function select(i: number) {
  if (props.replant) return;
  if (anchor.value === null) {
    a.value = b.value = i;
    anchor.value = i;
  } else {
    b.value = i;
    anchor.value = null;
  }
}
function begin(event: PointerEvent, i: number) {
  if (!event.isPrimary || event.button !== 0 || props.replant) return;
  down = i;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function hover(event: PointerEvent, finish = false) {
  if (down < 0 || !event.isPrimary) return;
  const cell = document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest("[data-field-cell]");
  if (cell) {
    const i = Number(cell.getAttribute("data-field-cell"));
    if (i !== down) {
      a.value = down;
      b.value = i;
      anchor.value = null;
    } else if (finish) select(i);
  }
  if (finish) down = -1;
}
function current(i: number) {
  const { left, top, width, height } = bounds.value;
  const x = i % 5,
    y = Math.floor(i / 5);
  return x >= left && x < left + width && y >= top && y < top + height;
}
function confirm() {
  emit("confirm", { width: bounds.value.width, rows: [...rows.value] });
}
defineExpose({ confirm });
</script>

<template>
  <div class="field">
    <div class="head">
      <h3>{{ replant ? "Sembra següent" : "Camp de cultiu" }}</h3>
      <strong aria-live="polite"
        >{{ bounds.width }} × {{ bounds.height }} m</strong
      >
    </div>
    <p v-if="replant">
      Colliràs el que hi ha ara. Tria què vols que creixi després.
    </p>
    <p v-else>
      {{
        anchor === null
          ? "Arrossega o toca dues cantonades per delimitar el camp."
          : "Toca l’altra cantonada. Torna a tocar la mateixa per fer un sol quadre."
      }}
      {{
        sunSeed
          ? "Els gira-sols florits a 6 m del rusc doblen la mel. Collits, donen pipes."
          : "Als masos de Fonaments hi trobaràs gira-sols."
      }}
    </p>
    <div class="layout">
      <div
        class="grid"
        :class="{ editable: !replant }"
        @pointermove="hover"
        @pointercancel="down = -1"
        @pointerup="down = -1"
      >
        <button
          v-for="i in 20"
          :key="i"
          type="button"
          :data-field-cell="i - 1"
          :aria-pressed="current(i - 1)"
          :aria-label="
            'Rengle ' + Math.ceil(i / 5) + ', columna ' + (((i - 1) % 5) + 1)
          "
          :disabled="replant"
          @pointerdown="begin($event, i - 1)"
          @pointerup="hover($event, true)"
          @click="
            (e) => {
              if (e.detail === 0) select(i - 1);
            }
          "
        >
          <svg v-if="current(i - 1)" viewBox="0 0 32 32" aria-hidden="true">
            <g
              v-if="choices[Math.floor((i - 1) / 5)] === 'wheat'"
              stroke="#ffdb85"
              stroke-linecap="round"
            >
              <path d="M16 28V5" stroke-width="2" />
              <path
                d="m16 21-6-5m6 0-6-5m6 0-5-5m5 15 6-5m-6 0 6-5m-6 0 5-5"
                stroke-width="3"
              />
            </g>
            <g
              v-else-if="choices[Math.floor((i - 1) / 5)] === 'carrot'"
              transform="rotate(32 16 16)"
            >
              <path d="M16 29Q3 10 16 10T16 29" fill="#ff9d51" />
              <path
                d="M16 11 10 6M16 10V3M16 10 22 5"
                stroke="#b6dc82"
                stroke-width="3"
                stroke-linecap="round"
              />
            </g>
            <g v-else-if="choices[Math.floor((i - 1) / 5)] === 'sunflower'">
              <path
                d="M16 17V30M16 26Q8 25 8 20Q15 20 16 26M16 28Q24 27 24 22Q18 22 16 28"
                stroke="#90bd55"
                fill="#90bd55"
                stroke-width="1.7"
              />
              <ellipse
                v-for="k in 13"
                :key="k"
                cx="16"
                cy="5.6"
                rx="1.87"
                ry="4.3"
                fill="#ffc632"
                :transform="'rotate(' + (360 * k) / 13 + ' 16 12)'"
              />
              <circle
                cx="16"
                cy="12"
                r="5.6"
                fill="#613013"
                stroke="#e99615"
                stroke-width="1.6"
              />
            </g>
            <g v-else>
              <ellipse
                v-for="k in 5"
                :key="k"
                cx="16"
                cy="10"
                rx="5"
                ry="6"
                fill="#9dc5ff"
                :transform="'rotate(' + 72 * k + ' 16 16)'"
              />
              <circle cx="16" cy="16" r="3" fill="#ffdb85" />
            </g>
          </svg>
        </button>
      </div>
      <div class="rows">
        <label
          v-for="(_, i) in rows"
          :key="i"
          :style="{ '--row': bounds.top + i + 1 }"
          ><span>{{ i + 1 }}</span>
          <select
            v-model="choices[bounds.top + i]"
            :aria-label="'Conreu del rengle ' + (i + 1)"
          >
            <option
              v-for="key in crops"
              :key="key"
              :value="key"
              :disabled="locked(key)"
            >
              {{ cropNames[key] }}{{ locked(key) ? " · Per descobrir" : "" }}
            </option>
          </select>
        </label>
      </div>
    </div>
    <p>
      Blat per fer pa. Pastanagues per guiar el ramat.
      {{
        seed
          ? "Lli per teixir una bufanda al teler."
          : "Trobaràs el lli entre els lliris del riu. Busca’n les flors blaves."
      }}
      {{
        sunSeed
          ? "Els gira-sols florits a 6 m del rusc doblen la mel. Collits, donen pipes."
          : "Als masos de Fonaments hi trobaràs gira-sols."
      }}
    </p>
    <div class="foot">
      <strong v-if="!replant"
        >{{ cost }} {{ cost === 1 ? "branca" : "branques"
        }}<small v-if="branches < cost">
          · En tens {{ branches }}</small
        ></strong
      >
      <button type="button" class="confirm" @click="confirm">
        {{ replant ? "Cull i torna a sembrar" : "Tria el lloc" }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.field {
  padding: 1rem 0.2rem 0.2rem;
  color: inherit;
}
.head,
.foot,
.layout,
label {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}
.head,
.foot {
  justify-content: space-between;
  flex-wrap: wrap;
}
.head strong {
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}
h3,
p {
  margin: 0;
}
p {
  font-size: 0.92rem;
  color: var(--muted);
  line-height: 1.4;
  margin: 0.7rem 0 1rem;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 17rem) minmax(0, 1fr);
  align-items: center;
  gap: 1.3rem;
}
.grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  width: min(100%, 17rem);
  gap: 4px;
  user-select: none;
}
.editable {
  touch-action: none;
}
button,
select {
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.grid button {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border: 1px dashed #ffffff47;
  border-radius: 0.42rem;
  background: #ffffff08;
  padding: 0;
}
.grid button[aria-pressed="true"] {
  background: #644832;
  border: 1px solid #dcb882;
}
.grid button:disabled {
  opacity: 1;
  cursor: default;
}
.grid svg {
  width: 75%;
  pointer-events: none;
}
.rows {
  display: grid;
  gap: 4px;
  align-self: stretch;
  grid-template-rows: repeat(4, 1fr);
  min-width: 0;
  width: 100%;
}
label {
  grid-row: var(--row);
}
label span {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
select {
  border: 1px solid #ffffff3d;
  border-radius: 0.6rem;
  min-height: 44px;
  background: #25342e;
  padding: 0.4rem 0.6rem;
  width: 100%;
  min-width: 0;
}
.foot {
  border-top: 1px solid #ffffff28;
  padding-top: 1rem;
}
.confirm {
  background: var(--accent);
  color: var(--accent-text);
  border: 0;
  border-radius: 0.8rem;
  padding: 0.7rem 1rem;
  min-height: 44px;
  font-weight: 700;
}
button:focus-visible,
select:focus-visible {
  outline: 3px solid #ffe29a;
  outline-offset: 2px;
}
@media (max-width: 550px) {
  .grid {
    width: min(100%, 14rem);
  }
  .layout {
    grid-template-columns: 1fr;
    justify-items: center;
    gap: 0.7rem;
  }
  .rows {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto;
    gap: 0.5rem 1rem;
  }
  select {
    padding-inline: 0.35rem;
  }
  label {
    grid-row: auto;
    gap: 0.4rem;
  }
}
</style>
