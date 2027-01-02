import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createJiti } from "jiti";
import {
  goldenFrom,
  goldenUntil,
  golden,
  collectBread,
  learnOven,
  besideSheaves,
  sheaves,
} from "../app/lib/game/oven.ts";
import { newGranary, readGranary } from "../app/lib/game/field.ts";
import { mergeGeometries } from "../app/lib/game/performance.ts";
const { breadOven, ovenAnimation, millWheat } = await createJiti(import.meta.url).import(
  "../app/lib/game/ovenModel.ts",
);

test("the mill offers one first batch across visits and reloads", () => {
  for (const scale of [1, 1.3]) {
    const mill = { x: 170, y: 12, z: 50 };
    const foot = { x: mill.x + sheaves.x * scale, y: 12, z: mill.z + sheaves.z * scale + 1.9 };
    assert.ok(besideSheaves(foot, mill, scale));
    assert.ok(!besideSheaves({ ...foot, y: 16 }, mill, scale));
    assert.ok(!besideSheaves({ ...foot, x: mill.x }, mill, scale));
  }
  const grain = readGranary({ wheat: 4, oven: "false" });
  assert.ok(learnOven(grain));
  const loaded = readGranary(JSON.parse(JSON.stringify(grain)));
  assert.equal(learnOven(loaded), false);
  assert.equal(loaded.wheat, 6);
});

test("no debit before baking, one extra loaf during the whole golden interval, no waste if left to finish", () => {
  for (const [t, n] of [
    [0, 0],
    [0.2, 0],
    [goldenFrom, 3],
    [goldenUntil, 3],
    [goldenUntil + 0.01, 2],
    [1, 2],
    [NaN, 0],
  ]) {
    const grain = newGranary(),
      pantry = { bread: 1 };
    grain.wheat = 2;
    assert.equal(golden(t), n === 3);
    assert.equal(collectBread(grain, pantry, t), n);
    assert.equal(grain.wheat, n ? 0 : 2);
    assert.equal(pantry.bread, 1 + n);
    if (n) assert.equal(collectBread(grain, pantry, t), 0);
  }
  const grain = { wheat: 1 };
  assert.equal(collectBread(grain, { bread: 0 }, 1), 0);
  assert.equal(grain.wheat, 1);
});

test("the loaves rise and reach the mouth of the oven, both moving meshes disappear on exit", () => {
  const oven = breadOven({ masonry: new T.MeshStandardMaterial() });
  const all = new T.Group();
  all.add(...Object.values(oven));
  const wheat = millWheat();
  assert.equal(wheat.position.x, sheaves.x);
  assert.equal(wheat.position.z, sheaves.z);
  const draw = ovenAnimation(all);
  const bread = all.getObjectByName("Oven bread");
  const count = () => {
    let n = 0;
    all.traverseVisible((o) => {
      if (o.isMesh) n++;
    });
    return n;
  };
  const idle = count();
  assert.ok(idle <= 4);
  draw(0.2);
  assert.equal(count(), idle + 2);
  const { y } = bread.scale;
  const { z } = bread.position;
  draw(goldenFrom);
  assert.ok(bread.scale.y > y && bread.position.z > z);
  draw(0);
  assert.equal(count(), idle);
  all.add(wheat);
  all.traverse((o) => {
    if (!o.isMesh) return;
    for (const att of Object.values(o.geometry.attributes)) assert.ok(att.array.every(Number.isFinite));
  });
});

test("static scenery keeps winding and promotes indices before WebGL's restart value", () => {
  function merge(total) {
    const prefix = new T.BufferGeometry();
    prefix.setAttribute("position", new T.Float32BufferAttribute(new Float32Array((total - 3) * 3), 3));
    prefix.setIndex([1, 0, 2]);
    const triangle = new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute([1, 1, 1, 0, 1, 1, 1, 0, 1], 3),
    );
    const geometry = mergeGeometries([
      { geo: prefix, matrix: new T.Matrix4() },
      { geo: triangle, matrix: new T.Matrix4().makeScale(-1, 1, 1) },
    ]);
    assert.deepEqual([...geometry.index.array], [1, 0, 2, total - 3, total - 1, total - 2]);
    return geometry.index.array;
  }
  assert.ok(merge(65535) instanceof Uint16Array);
  assert.ok(merge(65536) instanceof Uint32Array);
});
