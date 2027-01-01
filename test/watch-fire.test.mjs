import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as T from "three";
import { fireParticles } from "../app/lib/game/fire.ts";
import {
  readSignals,
  bySignal,
  signalPlume,
} from "../app/lib/game/signalFire.ts";
import {
  camp,
  signalPosts,
  campTree,
  campTrail,
} from "../app/lib/game/charcoalCamp.ts";

const loader = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const { buildStructure, defaultBuildMaterials, costOf } = await loader.import(
  "../app/lib/game/building.ts",
);
const {
  surfaceHeight: h,
  waterSurfaceAt,
  builtNear,
} = await loader.import("../app/lib/game/world3d.ts");

test("the two watch fires support either order and reject malformed saves", () => {
  for (const mask of [0, 1, 2, 3]) assert.equal(readSignals(mask), mask);
  for (const bad of [null, undefined, true, "3", -1, 0.5, 4, NaN])
    assert.equal(readSignals(bad), 0);
  const a = { x: 1, y: 0, z: 0 };
  assert.ok(bySignal(a, { x: 2, y: 1, z: 0 }));
  assert.ok(!bySignal(a, { x: 1, y: 2, z: 0 }));
  assert.ok(!bySignal(a, { x: 4, y: 0, z: 0 }));
});

test("the dry lane leaves room for a walker and both fire baskets can be lit from the lane", () => {
  const reaches = new Set();
  for (let i = 0; i < 120; i++) {
    const [x, z] = camp.point(0, 5 + i * 0.25);
    const y = h(x, z);
    assert.ok(builtNear(x, z));
    assert.equal(waterSurfaceAt(x, z), null);
    assert.ok(Math.abs(y - h(...camp.point(0, 5 + (i + 1) * 0.25))) < 0.19);
    for (const [j, [u, v]] of signalPosts.entries()) {
      assert.ok(Math.hypot(u - x, v - z) > 1.21);
      if (bySignal({ x, y, z }, { x: u, y: h(u, v), z: v })) reaches.add(j);
    }
  }
  assert.equal(reaches.size, 2);
  for (const [u, v] of signalPosts) {
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      const x = u + Math.sin(a) * 0.67,
        z = v + Math.cos(a) * 0.67;
      assert.ok(Math.abs(h(x, z) - h(u, v)) < 0.2);
      assert.ok(builtNear(x, z));
      assert.ok(!campTrail(...(campTree(x, z) ?? [x, z])));
    }
  }
});

test("a village signal uses a supported footprint and two independently costed stages", () => {
  const structure = buildStructure("watchFire", defaultBuildMaterials());
  assert.deepEqual(costOf("watchFire"), { branch: 0, stone: 4, log: 2 });
  assert.deepEqual(
    structure.pieces.map((p) => [p.needs, p.qty]),
    [
      ["stone", 4],
      ["log", 2],
    ],
  );
  assert.ok(structure.pieces[0].solid.length === 2);
  let count = 0;
  structure.group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    count++;
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    assert.ok(g.attributes.normal.array.every(Number.isFinite));
    assert.ok(g.attributes.uv || o.material.vertexColors);
  });
  assert.equal(count, 4);
  const box = new T.Box3().setFromObject(structure.group);
  assert.ok(box.min.y < -0.65 && box.max.y > 2.2);
  assert.ok(box.max.x < 0.79 && -box.min.z < 0.79);
  structure.dispose();
});

test("smoke, sparks and watch fires do not stream per-particle attributes", () => {
  const tex = new T.Texture(),
    clock = { value: 0 };
  const spark = fireParticles(0.8, tex, clock, true),
    smoke = fireParticles(0.8, tex, clock, false);
  assert.equal(spark.geometry.attributes.position.count, 24);
  assert.equal(smoke.geometry.attributes.position.count, 21);
  const signal = signalPlume(tex);
  for (let i = 0; i < 900; i++) {
    clock.value = i / 60;
    signal.update(i / 60, i / 900);
  }
  assert.equal(spark.material.uniforms.uTime, clock);
  assert.equal(smoke.material.uniforms.uTime, clock);
  assert.equal(signal.mesh.material.uniforms.uNight.value, 899 / 900);
  for (const o of [smoke, spark, signal.mesh]) {
    assert.equal(o.material.depthWrite, false);
    assert.ok(o.frustumCulled && o.geometry.boundingSphere);
    for (const attr of Object.values(o.geometry.attributes))
      assert.equal(attr.version, 0);
  }
  signal.update(10, 0);
  const day=signal.light.intensity;
  signal.update(10, 1);
  assert.ok(signal.light.intensity>day && day>0);
  assert.equal(signal.light.parent,signal.mesh);
  const parent = new T.Group();
  parent.add(signal.mesh);
  signal.dispose();
  assert.equal(parent.children.length, 0);
});
