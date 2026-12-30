// Appearance only. The valley save owns health, stamina and provisions.
import { reactive, ref } from "vue";
import { migrateLegacySave } from "~/lib/game/legacySave";

export type Look = {
  name: string;
  shape: "round" | "tall" | "small";
  color: string;
  eyes: "round" | "sleepy" | "single";
  antenna: "one" | "two" | "none";
  weave?: string;
  hat?: import("../../lib/game/hats").Hat;
  complement: "scarf" | "backpack" | "hat" | "none";
  sex?: "male" | "female" | "nonbinary"; // same body for everyone: it only changes the shape of the antenna light and the wording; not choosing is allowed
};

export const COLORS = ["#e8a25c", "#7fb6e0", "#8fd18f", "#e58bb0", "#b9a2e8", "#f0d36a", "#e07a6a", "#9fd6cf"];

const LOOK_KEY = "game-character-v1";
const look = reactive<Look>({ name: "", shape: "round", color: COLORS[0]!, eyes: "round", antenna: "one", complement: "scarf" });
const created = ref(false);
let loaded = false;

function load() {
  if (loaded || !import.meta.client) return;
  loaded = true;
  migrateLegacySave();
  try {
    const a = JSON.parse(localStorage.getItem(LOOK_KEY) || "null");
    if (a) { Object.assign(look, a, { shape: "round", antenna: "one" }); created.value = true; } // round body and one antenna, always
  } catch { /* corrupted data: start again */ }
}

export function useCharacter() {
  load();

  function saveLook() {
    created.value = true;
    if (import.meta.client) localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  }

  return { look, created, saveLook };
}

// real season in the northern hemisphere
export function currentSeason(d = new Date()): "winter" | "spring" | "summer" | "autumn" {
  const m = d.getMonth();
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}
