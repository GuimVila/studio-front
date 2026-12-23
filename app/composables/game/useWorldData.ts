// Game world data: zones (disciplines), places (modules), paths and the state of each level.
// Everything comes from the real syllabus (data/roadmap.json) and the user's progress.
import { computed, type Ref } from "vue";
import roadmap from "../../../data/roadmap.json";
import type { RoadmapNode } from "~/types/roadmap";

export type LevelState = "done" | "ready" | "near" | "fog";
export type PlaceState = "complete" | "open" | "near" | "fog";

export type Zone = {
  slug: string;
  color: string; // colour that comes back when the zone sounds again
  centre: [number, number]; // x, z in the world
};

export type Place = {
  id: string; // "fonaments/0"
  zone: string;
  name: string;
  index: number; // global order of the module
  levels: RoadmapNode[];
  pos: [number, number];
  prereqPlaces: string[];
};

// Zone positions on the map (x, z), over the real Montseny (see world3d.ts): each zone sits where a village is,
// slightly away from the river so the places stay dry. No village name appears in the game.
export const ZONES: Zone[] = [
  { slug: "fonaments", color: "#d99a4e", centre: [44, 296] }, // valley, south-east
  { slug: "llenguatge-musical", color: "#e0c25a", centre: [-128, 322] }, // valley, south
  { slug: "harmonia", color: "#6fb27a", centre: [-215, 250] }, // valley, south-west
  { slug: "produccio", color: "#c9735a", centre: [125, 85] }, // foot of the mountain, east
  { slug: "gravacio", color: "#8a9bd6", centre: [95, -95] }, // north-east slope
  { slug: "edicio", color: "#5fb3b3", centre: [255, 60] }, // plain, east
  { slug: "mescla", color: "#b48ad6", centre: [140, -285] }, // north-east valley
  { slug: "disseny-de-so", color: "#e07fa3", centre: [-280, -40] }, // mountain village, west
];

const nodes = (roadmap as { nodes: RoadmapNode[] }).nodes;
export const byId: Record<string, RoadmapNode> = Object.fromEntries(nodes.map((n) => [n.id, n]));

function buildPlaces(): Place[] {
  const places: Place[] = [];
  const keyOf = (n: RoadmapNode) => `${n.categorySlug}/${n.module}`;
  const byKey = new Map<string, Place>();
  for (const n of nodes) {
    const k = keyOf(n);
    let l = byKey.get(k);
    if (!l) {
      const zoneIdx = places.filter((x) => x.zone === n.categorySlug).length;
      l = { id: `${n.categorySlug}/${zoneIdx}`, zone: n.categorySlug, name: n.module, index: places.length, levels: [], pos: [0, 0], prereqPlaces: [] };
      byKey.set(k, l);
      places.push(l);
    }
    l.levels.push(n);
  }
  // paths: a place depends on another if any of its levels has a prerequisite there
  for (const l of places) {
    const s = new Set<string>();
    for (const n of l.levels) for (const p of n.prereqIds) {
      const o = byKey.get(keyOf(byId[p]!))!;
      if (o.id !== l.id) s.add(o.id);
    }
    l.prereqPlaces = [...s];
  }
  // position: a zone's places form an arc around its centre
  for (const z of ZONES) {
    const zl = places.filter((l) => l.zone === z.slug);
    zl.forEach((l, i) => {
      const a = -Math.PI * 0.85 + (i / Math.max(1, zl.length - 1)) * Math.PI * 1.1;
      // buildings at their real size need room between them (the masies of Fonaments are 13 m wide plus a shed);
      // a region with many places sets them in two rows
      const r = z.slug === "fonaments" ? 48 : zl.length > 7 ? (i % 2 ? 62 : 42) : 46;
      l.pos = [z.centre[0] + Math.cos(a) * r, z.centre[1] + Math.sin(a) * r * 0.8];
    });
  }
  return places;
}

export const PLACES = buildPlaces();
export const placeById: Record<string, Place> = Object.fromEntries(PLACES.map((l) => [l.id, l]));
export const placeOfLevel: Record<string, string> = {};
for (const l of PLACES) for (const n of l.levels) placeOfLevel[n.id] = l.id;

// undirected paths between places (for walking)
export const PATHS: [string, string][] = [];
for (const l of PLACES) for (const p of l.prereqPlaces) PATHS.push([p, l.id]);
export const neighbours: Record<string, string[]> = {};
for (const [a, b] of PATHS) {
  (neighbours[a] ||= []).push(b);
  (neighbours[b] ||= []).push(a);
}

export function useWorldData(completed: Ref<Set<string>>) {
  const isDone = (id: string) => completed.value.has(id);

  const states = computed<Record<string, LevelState>>(() => {
    const st: Record<string, LevelState> = {};
    for (const n of nodes) {
      if (isDone(n.id)) st[n.id] = "done";
      else if (n.prereqIds.every(isDone)) st[n.id] = "ready";
    }
    for (const n of nodes) {
      if (st[n.id]) continue;
      st[n.id] = n.prereqIds.every((p) => st[p] === "done" || st[p] === "ready") ? "near" : "fog";
    }
    return st;
  });

  const placeState = computed<Record<string, PlaceState>>(() => {
    const out: Record<string, PlaceState> = {};
    for (const l of PLACES) {
      const e = l.levels.map((n) => states.value[n.id]);
      if (e.every((x) => x === "done")) out[l.id] = "complete";
      else if (e.some((x) => x === "done" || x === "ready")) out[l.id] = "open";
      else if (e.some((x) => x === "near")) out[l.id] = "near";
      else out[l.id] = "fog";
    }
    return out;
  });

  // a zone sounds again when its first level is completed
  const zonePlaying = computed<Record<string, boolean>>(() => {
    const out: Record<string, boolean> = {};
    for (const z of ZONES) out[z.slug] = nodes.some((n) => n.categorySlug === z.slug && isDone(n.id));
    return out;
  });

  const doneCount = computed(() => nodes.filter((n) => isDone(n.id)).length);

  return { nodes, states, placeState, zonePlaying, doneCount };
}

// shortest path between two places going only through walkable places
export function routeBetween(from: string, to: string, walkable: (id: string) => boolean): string[] | null {
  if (from === to) return [from];
  const prev: Record<string, string | null> = { [from]: null };
  const q = [from];
  while (q.length) {
    const c = q.shift()!;
    for (const v of neighbours[c] || []) {
      if (v in prev || (!walkable(v) && v !== to)) continue;
      prev[v] = c;
      if (v === to) {
        const path = [to];
        let p = prev[to];
        while (p) { path.unshift(p); p = prev[p]; }
        return path;
      }
      q.push(v);
    }
  }
  return null;
}
