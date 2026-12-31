import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { berryWings } from "../app/lib/game/berryWings.ts";
import { cropStage, RIPEN_MS, ripeningTime, YIELD } from "../app/lib/game/strawberries.ts";

test("a crop survives time offline and waits for one harvest, including on an existing plot", () => {
  const now = 1000000,
    end = now + RIPEN_MS;
  for (const invalid of [undefined, 0, -1, "42", Infinity, NaN, end + 10])
    assert.equal(ripeningTime(invalid, now), end);
  assert.equal(cropStage(end, now), "flower");
  assert.equal(cropStage(end, now + 60000), "green");
  assert.equal(cropStage(end, end - 1), "green");
  assert.equal(cropStage(end, end), "ripe");
  const later = now + 9 * RIPEN_MS;
  assert.equal(cropStage(ripeningTime(end, later), later), "ripe");
  assert.equal(cropStage(later + RIPEN_MS, later), "flower");
  assert.equal(YIELD, 2);
});

const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { buildStructure, defaultBuildMaterials, showPieces } = await loader.import("../app/lib/game/building.ts");
const { displayCrop, seatGarden } = await loader.import("../app/lib/game/strawberries.ts");
const bed = () => buildStructure("gardenBed", defaultBuildMaterials());

test("three building stages keep their costs and share batched foliage without sharing ripeness", () => {
  const a = bed(),
    b = bed();
  assert.deepEqual(
    a.pieces.map((p) => [p.needs, p.qty]),
    [
      ["log", 2],
      ["branch", 1],
      ["branch", 2],
    ],
  );
  showPieces(a, 3, "site");
  showPieces(b, 3, "site");
  let calls = 0,
    triangles = 0;
  a.group.traverseVisible((obj) => {
    if (!obj.isMesh) return;
    const geo = obj.geometry;
    calls++;
    triangles += (geo.index?.count ?? geo.attributes.position.count) / 3;
    assert.ok(geo.attributes.position.array.every(Number.isFinite));
  });
  assert.ok(calls > 0 && calls <= 7);
  assert.ok(triangles >= 1000 && triangles < 17092);
  const x = a.group.getObjectByName("strawberries"),
    y = b.group.getObjectByName("strawberries");
  assert.equal(x.geometry, y.geometry);
  displayCrop(a.group, "flower");
  assert.ok(!x.visible && y.visible);
  displayCrop(a.group, "green");
  assert.notEqual(x.geometry, y.geometry);
  assert.ok(x.visible);
  displayCrop(a.group, "ripe");
  assert.equal(x.geometry, y.geometry);
  let disposed = false;
  y.geometry.addEventListener("dispose", () => {
    disposed = true;
  });
  a.dispose();
  assert.equal(disposed, false);
  b.dispose();
});

test("rotating and moving the bed resizes its foundation to the slope without tilting the rows", () => {
  const a = bed(),
    ground = (x, z) => 10 + x * 0.2;
  for (const angle of [0, Math.PI / 2, 0.67, 0]) {
    seatGarden(a.group, 2, 4, angle, ground);
    a.group.updateMatrixWorld(true);
    const frame = new THREE.Box3().setFromObject(a.group.getObjectByName("bedSill"));
    const half = 1.32 * Math.abs(Math.cos(angle)) + 0.71 * Math.abs(Math.sin(angle));
    assert.ok(frame.min.y <= ground(2 - half, 4));
    assert.ok(Math.abs(a.group.position.y - ground(2 + half, 4)) < 0.03);
    assert.equal(a.group.rotation.z, 0);
    assert.equal(a.group.rotation.x, 0);
  }
  a.dispose();
});

test("daytime butterflies only visit available wild fruit, reuse one mesh and respect calm mode", () => {
  const wings = berryWings(),
    scene = new THREE.Scene(),
    player = { x: 0, z: 0 };
  scene.add(wings.mesh);
  function bush(x, kind = "blackberry") {
    const m = new THREE.Group();
    scene.add(m);
    return { kind, m, x, z: 0 };
  }
  const ripe = bush(5),
    far = bush(52),
    hidden = bush(3),
    other = bush(2, "chestnut");
  hidden.m.visible = false;
  const items = [ripe, far, hidden, other, { ...bush(2), flies: 0.1 }, { ...bush(4), picked: true }];
  const update = (t, sunny = true) => wings.update(t, player, items, sunny, true);
  update(1);
  assert.equal(wings.mesh.count, 4);
  const frame = wings.mesh.instanceMatrix.array.slice();
  update(2);
  assert.deepEqual(wings.mesh.instanceMatrix.array, frame);
  ripe.picked = true;
  update(2.1);
  assert.equal(wings.mesh.visible, false);
  items.push(bush(13), bush(10), bush(6, "strawberryTree"), bush(1, "strawberry"));
  update(3);
  assert.equal(wings.mesh.count, 12);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Matrix4();
    wings.mesh.getMatrixAt(i, m);
    assert.ok(m.determinant() > 0 && m.elements[12] < 11);
  }
  update(4, false);
  assert.equal(wings.mesh.count, 0);
  assert.equal(wings.mesh.visible, false);
  wings.dispose();
  assert.equal(wings.mesh.parent, null);
});
