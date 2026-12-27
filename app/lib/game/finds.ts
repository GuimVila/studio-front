// Articles as things you find: every article of the syllabus is an object standing somewhere in the world,
// near the place its module belongs to. Each of the eight topics has its own object. Taking one puts the article
// in your collection; nothing checks whether you read it.
import * as THREE from "three";
import { PLACES, ZONES } from "~/composables/game/useWorldData";
import type { RoadmapNode } from "~/types/roadmap";
import { WORLD, heightAt, pathDistance, riverDistance, waterSurfaceAt } from "./world3d";

export type Find = { id: string; zone: string; x: number; z: number; y: number; node: RoadmapNode };
export type Finds = {
  group: THREE.Group;
  all: Find[];
  /** Shows the objects near you and returns the nearest one you can still take (within reach), if any. */
  update: (x: number, z: number, time: number) => Find | null;
  take: (id: string) => void;
  dispose: () => void;
};

const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

let spots: Find[] | null = null;
/**
 * Where every article stands: all over the land, each topic in the country around its own village, about one
 * every 110 m. The first articles of a topic are near the village and the advanced ones far out. It depends only
 * on the syllabus and the land, so it is the same for everybody.
 */
export function findSpots(solids: { x: number; z: number; r: number }[] = []): Find[] {
  if (spots) return spots;
  // obstacles by cell, so each candidate looks at the few around it
  const CELL = 16, cells = new Map<number, { x: number; z: number; r: number }[]>();
  const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  for (const s of solids) { const k = key(Math.floor(s.x / CELL), Math.floor(s.z / CELL)); const l = cells.get(k); if (l) l.push(s); else cells.set(k, [s]); }
  const free = (x: number, z: number) => {
    if (riverDistance(x, z) < 6.5 || pathDistance(x, z) < 3.5 || waterSurfaceAt(x, z) !== null) return false;
    if (heightAt(x, z) > 84) return false; // not up on the snow
    for (const p of PLACES) if (Math.hypot(x - p.pos[0], z - p.pos[1]) < 15) return false;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const s of cells.get(key(cx + i, cz + j)) || []) if (Math.hypot(x - s.x, z - s.z) < s.r + 2.2) return false; // clear of trees, rocks, rails and walls
    return true;
  };
  // candidates: a grid over the whole land, each point nudged, sorted by topic country
  const STEP = 30, byZone: Record<string, { x: number; z: number; d: number; used?: boolean }[]> = Object.fromEntries(ZONES.map((z) => [z.slug, []]));
  const slugs = ZONES.map((z) => z.slug), all: { x: number; z: number; d: number }[] = [];
  for (let gz = -WORLD.D / 2 + 30; gz < WORLD.D / 2 - 30; gz += STEP) for (let gx = -WORLD.W / 2 + 30; gx < WORLD.W / 2 - 30; gx += STEP) {
    const x = gx + (hash(gx, gz) - 0.5) * 16, z = gz + (hash(gz, gx + 7) - 0.5) * 16;
    if (!free(x, z)) continue;
    all.push({ x, z, d: 0 });
  }
  // Each topic gets the land around its village, but sized to how many articles it has: by plain nearness the
  // villages in the middle would get a tiny country and their articles would not fit. Every village pulls with a
  // weight, tuned until the shares match (a few rounds are enough).
  const total = PLACES.reduce((n, p) => n + p.levels.length, 0);
  const want = ZONES.map((z) => PLACES.filter((p) => p.zone === z.slug).reduce((n, p) => n + p.levels.length, 0) / total);
  const pull = ZONES.map(() => 0), owner = new Int8Array(all.length);
  for (let round = 0; round < 120; round++) {
    const got = ZONES.map(() => 0);
    all.forEach((c, i) => {
      let best = 0, bd = Infinity;
      ZONES.forEach((z, k) => { const d = Math.hypot(c.x - z.centre[0], c.z - z.centre[1]) - pull[k]!; if (d < bd) { bd = d; best = k; } });
      owner[i] = best; got[best]!++;
    });
    // gentle steps, smaller each round, so the shares settle instead of swinging
    ZONES.forEach((_, k) => { pull[k]! += (900 / (1 + round * 0.15)) * (want[k]! - got[k]! / all.length); });
    if (import.meta.dev && round === 119) console.info("[finds] shares", JSON.stringify(ZONES.map((z, k) => [z.slug, got[k], Math.round(want[k]! * all.length)])));
  }
  all.forEach((c, i) => { const z = ZONES[owner[i]!]!; byZone[z.slug]!.push({ x: c.x, z: c.z, d: Math.hypot(c.x - z.centre[0], c.z - z.centre[1]) }); });
  const list: Find[] = [];
  for (const slug of slugs) {
    const articles = PLACES.filter((p) => p.zone === slug).flatMap((p) => p.levels).sort((a, b) => a.seq - b.seq);
    const places = byZone[slug]!.filter((c) => c.d > 20).sort((a, b) => a.d - b.d);
    if (!places.length) continue;
    // Evenly through the sorted list: from the village outwards to the far end of the country. Never two in the
    // same spot, and as far apart as the country allows (a small country with many articles packs them closer).
    const mine: Find[] = [];
    let apart = 95;
    const clear = (c: { x: number; z: number }) => mine.every((f) => Math.hypot(f.x - c.x, f.z - c.z) >= apart);
    articles.forEach((node, i) => {
      const from = Math.min(places.length - 1, Math.floor(((i + 0.5) / articles.length) * places.length));
      let pick: (typeof places)[number] | null = null;
      while (!pick && apart >= 10) {
        // the nearest free candidate to the place it should have, looking a little further each time
        for (let o = 0; o < places.length && !pick; o++) for (const k of [from + o, from - o]) { const c = places[k]; if (c && !c.used && clear(c)) { pick = c; break; } }
        if (!pick) apart *= 0.8;
      }
      if (!pick) return;
      pick.used = true;
      mine.push({ id: node.id, zone: slug, x: pick.x, z: pick.z, y: heightAt(pick.x, pick.z), node });
    });
    if (import.meta.dev) console.info("[finds]", slug, "candidates", places.length, "articles", mine.length, "of", articles.length, "apart", Math.round(apart));
    list.push(...mine);
  }
  spots = list;
  return list;
}

/* ---------- the eight objects: one per topic, made of simple solids, about half a metre tall ---------- */
type Part = [THREE.BufferGeometry, "metal" | "dark" | "pale" | "colour" | "wood"];
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);
const rod = (r: number, h: number, x = 0, y = 0, z = 0, rz = 0, sides = 10) => new THREE.CylinderGeometry(r, r, h, sides).rotateZ(rz).translate(x, y, z);
const ball = (r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rz = 0) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).rotateZ(rz).translate(x, y, z);
const noteHead = (x: number, y: number) => ball(0.085, x, y, 0, 1.25, 0.85, 0.9, 0.35);

const SHAPES: Record<string, () => Part[]> = {
  // a tuning fork
  fonaments: () => [[rod(0.022, 0.24, 0, 0.12), "metal"], [box(0.15, 0.03, 0.03, 0, 0.25), "metal"], [box(0.03, 0.3, 0.03, -0.06, 0.4), "metal"], [box(0.03, 0.3, 0.03, 0.06, 0.4), "metal"], [ball(0.035, 0, 0.02), "colour"]],
  // a quaver
  "llenguatge-musical": () => [[noteHead(-0.05, 0.1), "dark"], [rod(0.014, 0.42, 0.04, 0.3), "dark"], [box(0.16, 0.035, 0.02, 0.11, 0.47, 0, -0.5), "colour"]],
  // three notes sounding together
  harmonia: () => [[noteHead(-0.05, 0.08), "colour"], [noteHead(-0.05, 0.22), "dark"], [noteHead(-0.05, 0.36), "colour"], [rod(0.014, 0.5, 0.045, 0.3), "dark"]],
  // a short keyboard
  produccio: () => {
    const parts: Part[] = [[box(0.5, 0.05, 0.2, 0, 0.14, 0), "dark"]];
    for (let i = 0; i < 7; i++) parts.push([box(0.06, 0.03, 0.17, -0.2 + i * 0.067, 0.18, 0.005), "pale"]);
    for (const i of [0, 1, 3, 4, 5]) parts.push([box(0.035, 0.035, 0.1, -0.167 + i * 0.067, 0.205, -0.03), "colour"]);
    return parts;
  },
  // a microphone on its stand
  gravacio: () => [[rod(0.1, 0.02, 0, 0.01), "dark"], [rod(0.012, 0.34, 0, 0.18), "metal"], [rod(0.04, 0.1, 0, 0.38), "dark"], [ball(0.062, 0, 0.47, 0, 1, 1.15, 1), "metal"], [rod(0.043, 0.014, 0, 0.43), "colour"]],
  // a reel of tape
  edicio: () => {
    const parts: Part[] = [[new THREE.TorusGeometry(0.19, 0.022, 8, 28).translate(0, 0.26, 0), "metal"], [rod(0.13, 0.03, 0, 0.26, 0, 0, 20).rotateX(Math.PI / 2).translate(0, 0, 0), "colour"], [rod(0.035, 0.05, 0, 0.26).rotateX(Math.PI / 2), "dark"]];
    // the disc was turned about the origin: put it back at the height of the hoop
    parts[1]![0] = new THREE.CylinderGeometry(0.13, 0.13, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0.26, 0);
    parts[2]![0] = new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10).rotateX(Math.PI / 2).translate(0, 0.26, 0);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.2832; parts.push([box(0.02, 0.19, 0.012, Math.sin(a) * 0.095, 0.26 + Math.cos(a) * 0.095, 0, -a), "metal"]); }
    return parts;
  },
  // three faders
  mescla: () => {
    const parts: Part[] = [[box(0.4, 0.04, 0.34, 0, 0.14, 0).rotateX(-0.35), "dark"]];
    [[-0.12, 0.08], [0, -0.04], [0.12, 0.05]].forEach(([x, t], i) => {
      parts.push([box(0.012, 0.012, 0.26, x!, 0.165, 0).rotateX(-0.35), "metal"]);
      parts.push([box(0.06, 0.035, 0.045, x!, 0.185, t!).rotateX(-0.35), i === 1 ? "colour" : "pale"]);
    });
    return parts;
  },
  // a loudspeaker
  "disseny-de-so": () => [[box(0.3, 0.44, 0.22, 0, 0.3, 0), "wood"], [new THREE.ConeGeometry(0.105, 0.07, 22, 1, true).rotateX(-Math.PI / 2).translate(0, 0.24, 0.115), "dark"], [ball(0.04, 0, 0.24, 0.1, 1, 1, 0.6), "colour"], [rod(0.04, 0.02, 0, 0.43, 0.115, 0, 16).rotateX(0), "dark"]],
};

function glintTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// a column of light over each object still to be found: strong at the foot, gone at the top
function beamTexture() {
  const c = document.createElement("canvas"); c.width = 4; c.height = 128;
  const g = c.getContext("2d")!, gr = g.createLinearGradient(0, 128, 0, 0);
  gr.addColorStop(0, "rgba(255,255,255,0.7)"); gr.addColorStop(0.3, "rgba(255,255,255,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}

const SEEN_FROM = 150; // metres: beyond this an object is not drawn
const REACH = 3;
const SIZE = 1.8; // the objects are drawn bigger than life so they read from a distance

/** `out`: which articles are published. Only those stand in the world; every article keeps its own spot, so a new one appears where it was always going to be. */
export function createFinds(found: { has: (id: string) => boolean }, solids: { x: number; z: number; r: number }[] = [], out: (id: string) => boolean = () => true): Finds {
  const group = new THREE.Group();
  const all = findSpots(solids).filter((f) => out(f.id));
  const colourOf = Object.fromEntries(ZONES.map((z) => [z.slug, new THREE.Color(z.color)]));
  const shared = { metal: new THREE.MeshStandardMaterial({ color: "#c9ccd1", metalness: 0.85, roughness: 0.3 }), dark: new THREE.MeshStandardMaterial({ color: "#2b2a2e", roughness: 0.55 }), pale: new THREE.MeshStandardMaterial({ color: "#efe9dc", roughness: 0.6 }), wood: new THREE.MeshStandardMaterial({ color: "#7a5a3c", roughness: 0.8 }) };
  const stone = new THREE.MeshStandardMaterial({ color: "#5d5a50", roughness: 1 });
  const plinthGeo = new THREE.CylinderGeometry(0.2, 0.27, 0.16, 9).translate(0, 0.06, 0); // a low dark stone, so the object is what you see
  const glint = glintTexture();
  const beamGeo = new THREE.CylinderGeometry(0.07, 0.11, 12, 8, 1, true).translate(0, 6.6, 0);
  const beamMap = beamTexture();
  const kinds: Record<string, { parts: [THREE.BufferGeometry, THREE.Material][]; glintMat: THREE.SpriteMaterial; beamMat: THREE.MeshBasicMaterial }> = {};
  for (const z of ZONES) {
    const colour = new THREE.MeshStandardMaterial({ color: z.color, roughness: 0.45, emissive: z.color, emissiveIntensity: 0.25 });
    kinds[z.slug] = {
      parts: (SHAPES[z.slug] || SHAPES.fonaments!)().map(([geo, m]) => [geo, m === "colour" ? colour : shared[m]]),
      glintMat: new THREE.SpriteMaterial({ map: glint, color: colourOf[z.slug], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
      beamMat: new THREE.MeshBasicMaterial({ map: beamMap, color: colourOf[z.slug], transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
    };
  }
  type Item = { find: Find; g: THREE.Group; thing: THREE.Group; glint: THREE.Sprite; beam: THREE.Mesh; taken: number };
  const items: Item[] = all.map((find) => {
    const g = new THREE.Group(), body = new THREE.Group(), thing = new THREE.Group(), kind = kinds[find.zone] || kinds.fonaments!;
    const plinth = new THREE.Mesh(plinthGeo, stone);
    plinth.castShadow = plinth.receiveShadow = true;
    for (const [geo, mat] of kind.parts) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; thing.add(m); }
    thing.position.y = 0.2;
    const sprite = new THREE.Sprite(kind.glintMat);
    sprite.position.y = 1.25;
    body.add(plinth, thing);
    body.scale.setScalar(SIZE);
    const beam = new THREE.Mesh(beamGeo, kind.beamMat);
    g.add(body, sprite, beam);
    g.position.set(find.x, find.y, find.z);
    g.visible = false;
    const gone = found.has(find.id);
    thing.visible = sprite.visible = beam.visible = !gone;
    group.add(g);
    return { find, g, thing, glint: sprite, beam, taken: gone ? 1 : 0 };
  });
  const byId = new Map(items.map((it) => [it.find.id, it]));

  const BEAMS = 5; // only the nearest few get a column of light: a wood full of them reads as poles, not as a hint
  const closest: { it: Item; d: number }[] = [];
  function update(x: number, z: number, time: number) {
    let near: Find | null = null, best = REACH;
    closest.length = 0;
    for (const it of items) {
      const d = Math.hypot(it.find.x - x, it.find.z - z);
      const seen = d < SEEN_FROM;
      if (it.g.visible !== seen) it.g.visible = seen;
      if (!seen) continue;
      if (it.taken > 0 && it.taken < 1) { // just taken: it rises, spins and shrinks away
        it.taken = Math.min(1, it.taken + 0.03);
        it.thing.position.y = 0.2 + it.taken * 1.3; it.thing.rotation.y += 0.35; it.thing.scale.setScalar(1 - it.taken);
        it.beam.scale.set(1, 1 - it.taken, 1);
        if (it.taken >= 1) it.thing.visible = it.glint.visible = it.beam.visible = false;
        continue;
      }
      if (it.taken >= 1) continue;
      it.thing.rotation.y = time * 0.6 + it.find.x;
      it.thing.position.y = 0.2 + Math.sin(time * 1.6 + it.find.z) * 0.04;
      // the glint keeps about the same size on screen, so it can be spotted from far away
      const s = Math.min(3.2, Math.max(0.7, d * 0.022)) * (0.85 + 0.15 * Math.sin(time * 3 + it.find.x));
      it.glint.scale.set(s, s, 1);
      it.glint.position.y = 1.55 + Math.min(1.6, d * 0.012);
      const wide = Math.min(5, Math.max(0.5, d * 0.06)); // the column widens with distance so it never thins to nothing
      it.beam.scale.set(wide, 1, wide);
      it.beam.visible = false;
      if (d > 6) { // right next to it the object itself is enough
        let k = closest.length;
        while (k > 0 && closest[k - 1]!.d > d) k--;
        if (k < BEAMS) { closest.splice(k, 0, { it, d }); if (closest.length > BEAMS) closest.pop(); }
      }
      if (d < best) { best = d; near = it.find; }
    }
    for (const c of closest) c.it.beam.visible = true;
    return near;
  }
  function take(id: string) { const it = byId.get(id); if (it && it.taken === 0) it.taken = 0.01; }
  function dispose() {
    glint.dispose(); beamMap.dispose();
    plinthGeo.dispose(); beamGeo.dispose(); stone.dispose();
    for (const mat of Object.values(shared)) mat.dispose();
    for (const kind of Object.values(kinds)) {
      kind.beamMat.dispose(); kind.glintMat.dispose();
      for (const [geo, mat] of kind.parts) {
        geo.dispose();
        if (!Object.values(shared).includes(mat as THREE.MeshStandardMaterial)) mat.dispose();
      }
    }
  }
  return { group, all, update, take, dispose };
}
