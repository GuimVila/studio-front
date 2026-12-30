import test from "node:test";
import assert from "node:assert/strict";
import {
  bridgeMarks,
  bridgeContact,
  bridgeDeck,
  bridgeFloor,
  bridgeRise,
  BRIDGE_STONE,
  BRIDGE_WOOD,
} from "../app/lib/game/bridge.ts";

const radius = 0.63;
const origin = { x: -130, y: 12, z: 214 };
for (const span of [BRIDGE_WOOD, BRIDGE_STONE]) {
  const name = span === BRIDGE_WOOD ? "planks" : "masonry";
  test(name + " placement marks meet each bank and follow the arch after stretching", () => {
    const data = bridgeMarks(span);
    assert.equal(data.length,bridgeMarks(span,true).length);
    assert.ok(data.length % 9 === 0);
    for(const extra of [0,1.5,3]){
      const fitted={...span,l:span.l+extra};
      const deck=bridgeDeck(fitted,origin,0,.17,2);
      let left=false, right=false;
      for(let i=0;i<data.length;i+=3) {
        const u=data[i]*fitted.l/span.l;
        const y=origin.y+data[i+1]+.17*u;
        const v=data[i+2];
        if(Math.abs(v)<=span.w/2) {
          const walkable=bridgeFloor(deck,origin.x+u,origin.z+v,y);
          assert.ok(Math.abs(walkable-y)<1e-6);
          left ||= Math.abs(u+fitted.l/2)<.0001;
          right ||= Math.abs(u-fitted.l/2)<.0001;
        }
      }
      assert.ok(left&&right);
    }
  });
  test(
    name + ": both rails, angled banks, running across and sliding along",
    () => {
      for (const rot of [0, 0.5, -2.14]) {
        const d = bridgeDeck(span, origin, rot, 0.27, 2);
        const at = (u, v) => [
          origin.x + u * d.c + v * d.s,
          origin.z - u * d.s + v * d.c,
        ];
        for (const u of [-5, 0, 5])
          for (const side of [-1, 1]) {
            const [x, z] = at(u, 0);
            const y = bridgeFloor(d, x, z, origin.y + 2);
            assert.ok(
              Math.abs(y - (origin.y + bridgeRise(span, u) + d.slope * u)) <
                1e-8,
            );
            const expected = at(
              u + 0.3,
              side *
                (span.w / 2 - span.railInset - span.thickness / 2 - radius),
            );
            for (const v of [0.59, 1.9]) {
              const pos = bridgeContact(
                d,
                { x, y, z },
                ...at(u + 0.3, side * v),
                radius,
              );
              assert.ok(
                pos &&
                  Math.hypot(pos[0] - expected[0], pos[1] - expected[1]) < 1e-8,
              );
            }
            assert.equal(
              bridgeContact(d, { x, y, z }, ...at(u + 0.6, 0), radius),
              null,
            );
            assert.equal(
              bridgeContact(
                d,
                { x, y: y + span.height + 0.05, z },
                ...at(u, side * 1.9),
                radius,
              ),
              null,
            );
            assert.equal(
              bridgeContact(
                d,
                { x, y: y - 2, z },
                ...at(u, side * 1.9),
                radius,
              ),
              null,
            );
            assert.equal(bridgeFloor(d, x, z, y - 2), -Infinity);
          }
      }
    },
  );
  test(
    name + ": each edge becomes solid when the corresponding piece exists",
    () => {
      const prev = { ...origin, y: origin.y + span.rise };
      for (const count of [0, 1, 2]) {
        const d = bridgeDeck(span, origin, 0, 0, count);
        assert.equal(
          !!bridgeContact(d, prev, origin.x, origin.z - 1, radius),
          count >= 1,
        );
        assert.equal(
          !!bridgeContact(d, prev, origin.x, origin.z + 1, radius),
          count === 2,
        );
      }
    },
  );
}

test("approaches use the same height as the walking surface, with a bounded extension", async () => {
  const { fitBanks } = await import("../app/lib/game/bridge.ts");
  const bank = (x) =>
    Math.max(0, Math.min(1, Math.abs(x) - 6.5)) * 2 + 3 + x * 0.05;
  const fit = fitBanks(BRIDGE_WOOD, 0, 0, 0, bank);
  assert.equal(fit.ok, true);
  assert.equal(fit.l, 15);
  assert.equal(fit.y, 5);
  assert.equal(fit.slope, 0.05);
  assert.equal(fitBanks(BRIDGE_WOOD, 0, 0, 0, () => 2).l, 13);
  assert.equal(fitBanks(BRIDGE_WOOD, 0, 0, 0, (x) => 2 * x).ok, false);
});

test("supports follow the rendered riverbed when moving a bridge from a ravine to a shallow ford", async () => {
  const { createJiti } = await import("jiti");
  const { fileURLToPath } = await import("node:url");
  const loader = createJiti(import.meta.url, {
    alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
  });
  const { buildStructure, defaultBuildMaterials, seatPiers } =
    await loader.import("../app/lib/game/building.ts");
  const { Vector3, Matrix4 } = await import("three");
  const floor = (x, z) => 0.4 * x - 0.17 * z;
  for (const bp of ["bridgeWood", "bridgeStone"]) {
    const { group, pieces } = buildStructure(bp, defaultBuildMaterials());
    assert.equal(pieces.length, bp === "bridgeWood" ? 6 : 5);
    let meshes = 0;
    for (const piece of pieces) {
      const previous = meshes;
      piece.obj.traverse(o => { if (o.isMesh) meshes++; });
      assert.ok(meshes > previous, "each construction stage has a visible model");
    }
    assert.ok(meshes <= (bp === "bridgeWood" ? 16 : 7));
    group.matrixAutoUpdate = false;
    for (const height of [10, 1.8, 11]) {
      group.matrix
        .makeRotationY(1.047)
        .multiply(
          new Matrix4().set(
            1.15,
            0,
            0,
            0,
            0.08,
            1,
            0,
            0,
            0,
            0,
            1,
            0,
            0,
            0,
            0,
            1,
          ),
        )
        .setPosition(0, height, 0);
      seatPiers(group, floor);
      group.updateMatrixWorld(true);
      let count = 0;
      group.traverse((o) => {
        if (o.userData.pier) {
          count++;
          const h = o.geometry.parameters.height / 2;
          const tip = new Vector3(0, -h, 0).applyMatrix4(o.matrixWorld);
          const top = new Vector3(0, h, 0).applyMatrix4(o.matrix);
          assert.ok(tip.y < floor(tip.x, tip.z));
          assert.ok(Math.abs(top.y - o.userData.pier.top) < 1e-5);
          assert.ok(Math.abs(top.z - o.userData.pier.z) < 1e-5);
        }
        if (o.userData.pierBase !== undefined) {
          count++;
          const pts = o.geometry.getAttribute("position");
          assert.ok(o.userData.edge.length > 0);
          for (const i of o.userData.edge) {
            const tip = new Vector3()
              .fromBufferAttribute(pts, i)
              .applyMatrix4(o.matrixWorld);
            assert.ok(tip.y < floor(tip.x, tip.z));
            if (height === 1.8) assert.ok(pts.getY(i) > -7);
          }
        }
      });
      assert.equal(count, bp === "bridgeWood" ? 4 : 1);
    }
  }
});
