// Players who played before the code moved to English have their progress saved under the old
// (Catalan) keys and field names. This converts it once to the new format and removes the old keys,
// so nobody loses their character, energy, items or room.

const FOOD: Record<string, string> = {
  bolet: "mushroom", arboc: "strawberryTree", castanya: "chestnut", mora: "blackberry",
  maduixa: "strawberry", avellana: "hazelnut", castanyesTorrades: "roastedChestnuts",
};
const SPECIES: Record<string, string> = {
  senglar: "boar", cabirol: "roeDeer", guineu: "fox", teixo: "badger", geneta: "genet",
  esquirol: "squirrel", trito: "newt", astor: "goshawk",
};
const SHAPE: Record<string, string> = { rodo: "round", alt: "tall", petit: "small" };
const EYES: Record<string, string> = { rodons: "round", mandrosos: "sleepy", un: "single" };
const ACCESSORY: Record<string, string> = { bufanda: "scarf", motxilla: "backpack", barret: "hat", cap: "none" };

type Json = Record<string, unknown>;

function move(oldKey: string, newKey: string, convert: (old: Json) => unknown) {
  const raw = localStorage.getItem(oldKey);
  if (raw === null) return;
  try {
    if (localStorage.getItem(newKey) === null) {
      const old = JSON.parse(raw);
      localStorage.setItem(newKey, typeof old === "string" ? old : JSON.stringify(convert(old as Json)));
    }
  } catch { /* unreadable old data: nothing to keep */ }
  localStorage.removeItem(oldKey);
}

function mapKeys(o: unknown, names: Record<string, string>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries((o as Json) || {})) out[names[k] ?? k] = v;
  return out;
}

export function migrateLegacySave() {
  if (!import.meta.client) return;

  move("joc-supervivencia-v1", "game-survival-v1", (d) => ({
    branches: d.branques, stones: d.pedres, logs: d.troncs, bodyEnergy: d.cos,
    pantry: mapKeys(d.menjar, FOOD), chopped: d.talats, shelters: d.refugis, erased: d.esborrats,
    lastReview: d.ultimRepas, lastHouse: d.ultimaCasa, lightOff: d.llumApagada,
    pets: ((d.mascotes as string[]) || []).map((s) => SPECIES[s] ?? s), pos: d.pos, calm: d.calma,
  }));

  move("joc-personatge-v1", "game-character-v1", (a) => ({
    name: a.nom, shape: SHAPE[a.forma as string] ?? "round", color: a.color,
    eyes: EYES[a.ulls as string] ?? "round", antenna: "one", complement: ACCESSORY[a.complement as string] ?? "scarf",
  }));

  move("joc-energia-v1", "game-energy-v1", (e) => ({ energy: e.energia, lastMeal: e.ultimApat, rest: e.descans }));

  // the room code is stored as plain text
  const room = localStorage.getItem("joc-partida-v1");
  if (room !== null) {
    if (localStorage.getItem("game-room-v1") === null) localStorage.setItem("game-room-v1", room);
    localStorage.removeItem("joc-partida-v1");
  }

  // leftovers from older versions: the style picker, the old world and the old game modes
  for (const k of ["joc-estil", "joc-mon", "joc-mode"]) localStorage.removeItem(k);
}
