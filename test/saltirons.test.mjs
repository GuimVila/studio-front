import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import {
  flyStone,
  release,
  skipBudget,
  skipStep,
  skipTarget,
  shoreProbe,
  stonePlan,
  maxSkips,
} from "../app/lib/game/shore.ts";

const loader = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const { surfaceHeight: h, waterSurfaceAt: w } = await loader.import("../app/lib/game/world3d.ts");
const { practiceBank, skippingBanks, bankMarkers, displayRecord, seatFountain } = await loader.import(
  "../app/lib/game/stoneFountain.ts",
);
const { buildStructure, defaultBuildMaterials, showPieces } = await loader.import(
  "../app/lib/game/building.ts",
);

test("an idle player probes for water once, even on dry land", () => {
  let reads = 0;
  const water = (_x, z) => {
    reads++;
    return z > 3 ? 0 : null;
  };
  const probe = shoreProbe(water, () => -0.2);
  const p = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 100; i++) assert.equal(probe(p, 0), false);
  assert.equal(reads, 29);
  assert.ok(probe(p, Math.PI));
  const n = reads;
  for (let i = 0; i < 100; i++) assert.ok(probe(p, Math.PI));
  assert.equal(reads, n);
  for (const key of ["x", "z", "y"]) {
    const before = reads;
    p[key] += 0.1;
    probe(p, Math.PI);
    assert.ok(reads > before);
  }
});

test("marked practice spots stand on dry land beside a playable seven-contact run", () => {
  const markers = bankMarkers(h);
  for (const [i, b] of skippingBanks.entries()) {
    const p = { x: b.x, z: b.z, y: h(b.x, b.z) };
    assert.equal(w(p.x, p.z), null);
    assert.ok(practiceBank(p, h));
    assert.ok(!practiceBank({ ...p, y: p.y + 3 }, h));
    assert.ok(!practiceBank({ ...p, z: p.z + 6 }, h));
    const marker = markers[i].position;
    assert.equal(w(marker.x, marker.z), null);
    assert.ok(Math.abs(h(marker.x, marker.z) - marker.y) < 0.1);
    assert.ok(skipTarget(p, b.az, w, h));
    const plan = stonePlan(p, b.az, w, h);
    assert.equal(plan.contacts.length, maxSkips, JSON.stringify(b));
    for (const power of [0.18, 0.78, 0.95, 1]) {
      const { target: t, contacts } = plan,
        goal = skipBudget(power);
      const pos = { x: t.startX, y: p.y + release.up, z: t.startZ },
        v = { x: t.dx * t.speed, y: t.lift, z: t.dz * t.speed };
      const actual = [];
      for (let j = 0; j < 3 / skipStep; j++) {
        const hit = flyStone(
          pos,
          v,
          skipStep,
          goal - actual.length,
          w,
          h,
          (a) => actual.push({ ...a }),
          actual.length,
        );
        if (hit === "sunk" || hit === "ground") break;
      }
      assert.deepEqual(actual, contacts.slice(0, goal));
    }
  }
  for (const marker of markers) marker.geometry.dispose();
});

test("a narrow stretch shows only achievable bounces and a blocked shot has no lane", () => {
  const p = { x: 0, y: 0, z: 0 };
  const water = (_, z) => (z < -2 && z > -4 ? 0 : null);
  const ground = (_, z) => (z > -4 ? -0.24 : 0.21);
  const plan = stonePlan(p, 0, water, ground);
  assert.equal(plan.contacts.length, 1);
  assert.equal(stonePlan(p, Math.PI, water, ground), null);
});

test("a stone fountain preserves the two construction stages and displays the saved record on a single mesh", () => {
  const m = defaultBuildMaterials(),
    font = buildStructure("fountain", m);
  assert.deepEqual(
    font.pieces.map((p) => [p.needs, p.qty]),
    [
      ["stone", 6],
      ["stone", 6],
    ],
  );
  const s = font.group.getObjectByName("Record de saltirons");
  assert.equal(s.geometry.drawRange.count, 0);
  showPieces(font, 1, "site");
  assert.notEqual(s.material, s.userData.real);
  showPieces(font, 2, "site");
  assert.equal(s.material, s.userData.real);
  for (const best of [-1, 0, 1, 5, 7, 9]) {
    displayRecord(font.group, best);
    assert.equal(s.geometry.drawRange.count, (Math.min(7, Math.max(0, best)) * s.geometry.index.count) / 7);
  }
  let meshes = 0;
  font.group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(o.geometry.attributes.normal.array.every(Number.isFinite));
  });
  assert.ok(meshes <= 8);
  font.dispose();
});

test("the base follows the slope while the rim and the water stay horizontal", () => {
  const fountain = buildStructure("fountain", defaultBuildMaterials());
  const g = fountain.group;
  const foot = g.getObjectByName("Fountain base");
  for (const rot of [0, 0.38, 1.58, 2.1]) {
    const slope = (x, z) => 3 + 0.22 * x - 0.15 * z;
    seatFountain(g, 1, 2, rot, slope);
    const base = g.position.y + foot.position.y - 0.055 * foot.scale.y;
    assert.equal(g.rotation.x, 0);
    assert.equal(g.rotation.z, 0);
    for (const u of [-0.61, 0.61])
      for (const v of [-0.44, 0.766]) {
        const terrain = slope(
          1 + u * Math.cos(rot) + v * Math.sin(rot),
          2 + v * Math.cos(rot) - u * Math.sin(rot),
        );
        assert.ok(base < terrain);
        assert.ok(terrain < g.position.y + 0.02);
      }
  }
  fountain.dispose();
});
