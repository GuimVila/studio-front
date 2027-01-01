import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import {
  sawPeriod,
  sawPosition,
  sawRecord,
  sawMarks,
  gradeCut,
  sawWindow,
} from "../app/lib/game/sawCuts.ts";
import { drapePath } from "../app/lib/game/pathSurface.ts";
import {
  makeMill,
  sawBench,
  bySawBench,
  mill,
} from "../app/lib/game/riverMill.ts";

const loader = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});

test("the mill scores the same tooth position on either pass, with no penalty to earlier cuts", () => {
  for (const [i, x] of sawMarks.entries()) {
    for (const phase of [x / 2, 1 - x / 2]) {
      assert.equal(gradeCut(i, sawPosition(phase * sawPeriod)), 100);
    }
    assert.equal(gradeCut(i, x + sawWindow[i]), 50);
    assert.equal(gradeCut(i, x - sawWindow[i]), 50);
    assert.equal(gradeCut(i, x + sawWindow[i] + 0.0001), 0);
    assert.equal(gradeCut(i, NaN), 0);
  }
  assert.equal(gradeCut(3, 0), 0);
  assert.equal(sawPosition(0), 0);
  assert.equal(sawPosition(sawPeriod / 2), 1);
  assert.equal(sawPosition(sawPeriod), 0);
});

test("the building reward needs a complete record", () => {
  for (const v of ["300", true, 149, 151.2, 301, undefined, NaN])
    assert.equal(sawRecord(v), 0);
  for (const v of [150, 234, 300]) assert.equal(sawRecord(v), v);
});

test("the mill approach keeps a walking lane, with shrubs closer than trees on the verge", async () => {
  const { millApproach } = await loader.import("../app/lib/game/world3d.ts");
  const { x, z } = sawBench;
  for (const step of [0, 0.25, 0.5, 0.75, 1]) {
    assert.ok(millApproach(x - step * 11, z + step * 6, true));
    assert.ok(millApproach(x - step * 11, z + step * 6));
  }
  assert.ok(millApproach(16, 338.3, true));
  assert.equal(millApproach(x - 5.5, z + 7, true), false);
  assert.ok(millApproach(x - 5.5, z + 7));
  assert.equal(millApproach(x - 24, z + 12), false);
});

test("the bench is dry, reachable on foot, and cannot be used from the river or the roof", async () => {
  const { waterSurfaceAt, surfaceHeight } = await loader.import(
    "../app/lib/game/world3d.ts",
  );
  const { x, z } = sawBench;
  const h = surfaceHeight(x, z);
  const plant = makeMill(waterSurfaceAt(mill.x, mill.riverZ), surfaceHeight);
  for (const dz of [-1, 0, 1]) {
    assert.equal(waterSurfaceAt(x, z + dz), null);
    const px = x - 1.6;
    assert.ok(bySawBench(px, surfaceHeight(px, z + dz), z + dz, h));
    assert.ok(
      plant.solids.every(
        ([u, v, r]) => Math.hypot(u - px, v - z - dz) > r + 0.65,
      ),
    );
  }
  assert.ok(!bySawBench(x, h, mill.z, h));
  assert.ok(!bySawBench(x, h + 1, z, h));
  assert.ok(!bySawBench(x + 2, h, z, h));
});

test("the mill keeps the 84 ballistic arcs without streaming new positions at every frame", () => {
  const plant = makeMill(8, () => 10);
  const spray = plant.root.getObjectByName("Mill spray");
  const { position, launchPhase } = spray.geometry.attributes;
  const shader = { uniforms: {}, vertexShader: "#include <begin_vertex>" };
  spray.material.onBeforeCompile(shader);
  for (let i = 0; i < 120; i++) plant.update(1 / 60, mill.x, mill.z);
  assert.equal(position.count, 84);
  assert.equal(position.version, 0);
  assert.equal(launchPhase.version, 0);
  assert.ok(Math.abs(shader.uniforms.sprayTime.value - 0.54) < 1e-6);
  for (let i = 0; i < 84; i++) {
    assert.ok(
      Math.abs(position.getX(i) - (1.36 + 1.23 * Math.sin(722.71 * i))) < 1e-6,
    );
    assert.ok(Math.abs(launchPhase.getX(i) - ((i * 0.12719) % 0.73)) < 1e-6);
  }
  plant.update(1 / 60, mill.x + 120, mill.z);
  assert.equal(spray.visible, false);
});

test("paths reuse identical terrain columns, remain exact on rotation, and do no vertex work at rest", async () => {
  const { buildStructure, defaultBuildMaterials, costOf } = await loader.import(
    "../app/lib/game/building.ts",
  );
  const m = defaultBuildMaterials();
  assert.deepEqual(costOf("boardwalk"), { branch: 0, log: 2, stone: 0 });
  for (const id of ["boardwalk", "pathDirt", "pathGravel", "pathCobble"]) {
    const s = buildStructure(id, m);
    assert.equal(s.pieces.length, 2);
    let count = 0,
      total = 0;
    const ground = (x, z) => 1.4 * Math.cos(x * 0.113) + z * 0.27;
    const height = (x, z) => {
      count++;
      return ground(x, z);
    };
    s.group.traverse((o) => {
      if (!o.userData.drape) return;
      const pos = o.geometry.attributes.position;
      const local = pos.array.slice();
      total += pos.count;
      for (const [x, z, r] of [
        [11, 23, 0.4],
        [19, 4, 1.3],
        [11, 23, 0.4],
      ]) {
        drapePath(o, x, z, r, ground(x, z), height);
        const before = count,
          version = pos.version;
        drapePath(o, x, z, r, ground(x, z), height);
        assert.equal(count, before);
        assert.equal(pos.version, version);
        for (let i = 0; i < pos.count; i++) {
          const a = local[3 * i],
            b = local[3 * i + 2],
            c = Math.cos(r),
            sn = Math.sin(r);
          assert.equal(
            pos.getY(i),
            Math.fround(
              local[3 * i + 1] +
                (ground(x + a * c + b * sn, z - a * sn + b * c) - ground(x, z)),
            ),
          );
        }
      }
    });
    assert.ok(total > 0);
    console.log(id, total, count / 3);
    if (id !== "pathDirt") assert.ok(count / 3 < total * 0.55);
    s.dispose();
  }
});
