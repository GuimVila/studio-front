// Your character: what it looks like and how much energy it has.
// Energy fills up by learning and drops slowly if you go days without learning.
// At zero, the character falls asleep. It never dies, and rest mode stops the clock.
import { computed, reactive, ref, watch } from "vue";
import { migrateLegacySave } from "~/lib/game/legacySave";

export type Look = {
  name: string;
  shape: "round" | "tall" | "small";
  color: string;
  eyes: "round" | "sleepy" | "single";
  antenna: "one" | "two" | "none";
  complement: "scarf" | "backpack" | "hat" | "none";
};

export const COLORS = ["#e8a25c", "#7fb6e0", "#8fd18f", "#e58bb0", "#b9a2e8", "#f0d36a", "#e07a6a", "#9fd6cf"];

const LOOK_KEY = "game-character-v1";
const ENERGY_KEY = "game-energy-v1";
const LOSS_PER_DAY = 12; // points lost each day without learning (out of 100)
const GRACE_HOURS = 24; // nothing is lost on the first day
const MAX = 100;

const look = reactive<Look>({ name: "", shape: "round", color: COLORS[0]!, eyes: "round", antenna: "one", complement: "scarf" });
const created = ref(false);
const savedEnergy = ref(70);
const lastMeal = ref<number>(Date.now());
const rest = ref(false);
const tNow = ref(Date.now());
let loaded = false;

function load() {
  if (loaded || !import.meta.client) return;
  loaded = true;
  migrateLegacySave();
  try {
    const a = JSON.parse(localStorage.getItem(LOOK_KEY) || "null");
    if (a) { Object.assign(look, a, { shape: "round", antenna: "one" }); created.value = true; } // round body and one antenna, always
    const e = JSON.parse(localStorage.getItem(ENERGY_KEY) || "null");
    if (e) { savedEnergy.value = e.energy; lastMeal.value = e.lastMeal; rest.value = !!e.rest; }
  } catch { /* corrupted data: start again */ }
  setInterval(() => (tNow.value = Date.now()), 60_000);
}

function save() {
  if (!import.meta.client) return;
  localStorage.setItem(ENERGY_KEY, JSON.stringify({ energy: savedEnergy.value, lastMeal: lastMeal.value, rest: rest.value }));
}

export function useCharacter() {
  load();

  const energy = computed(() => {
    if (rest.value) return savedEnergy.value;
    const hours = (tNow.value - lastMeal.value) / 3_600_000;
    const loss = Math.max(0, hours - GRACE_HOURS) / 24 * LOSS_PER_DAY;
    return Math.max(0, Math.round(savedEnergy.value - loss));
  });
  const asleep = computed(() => energy.value <= 0);
  const hunger = computed(() => (energy.value < 35 ? "lots" : energy.value < 65 ? "una mica" : "none"));

  function feed(points: number) {
    savedEnergy.value = Math.min(MAX, energy.value + points);
    lastMeal.value = Date.now();
    tNow.value = Date.now();
    save();
  }
  // the antenna light spends energy, without restarting the hunger clock
  function spend(points: number) {
    const now0 = energy.value;
    savedEnergy.value = Math.max(0, savedEnergy.value - (now0 - Math.max(0, now0 - points)));
    tNow.value = Date.now();
    save();
  }
  // after an Eraser wipes your memory, knowledge returns to a low value
  function setEnergy(v: number) {
    savedEnergy.value = Math.max(0, Math.min(MAX, v));
    lastMeal.value = Date.now();
    tNow.value = Date.now();
    save();
  }
  function setRest(v: boolean) {
    // when entering or leaving rest, energy freezes at its current value
    savedEnergy.value = energy.value;
    lastMeal.value = Date.now();
    rest.value = v;
    save();
  }
  function saveLook() {
    created.value = true;
    if (import.meta.client) localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  }

  return { look, created, energy, asleep, hunger, rest, feed, spend, setEnergy, setRest, saveLook };
}

// real season in the northern hemisphere
export function currentSeason(d = new Date()): "winter" | "spring" | "summer" | "autumn" {
  const m = d.getMonth();
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}

watch(rest, save);
