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
  sex?: "male" | "female" | "nonbinary"; // same body for everyone: it only changes the shape of the antenna light and the wording; not choosing is allowed
};

export const COLORS = ["#e8a25c", "#7fb6e0", "#8fd18f", "#e58bb0", "#b9a2e8", "#f0d36a", "#e07a6a", "#9fd6cf"];

const LOOK_KEY = "game-character-v1";
const ENERGY_KEY = "game-energy-v1";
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

  // There used to be a "knowledge" bar that dropped with the days and put you to sleep at zero. It is gone
  // (owner's decision, 22-12-2026): nothing is lost by not playing. The names stay so the rest of the game
  // needs no change: the value is always full and the three actions do nothing.
  const energy = computed(() => MAX);
  const asleep = computed(() => false);
  const hunger = computed(() => "none" as "none" | "lots" | "una mica");
  function feed(_points: number) {}
  function spend(_points: number) {}
  function setEnergy(_v: number) {}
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
