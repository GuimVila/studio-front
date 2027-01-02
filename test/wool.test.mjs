import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as T from "three";

const loader = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const { buildCharacter } = await loader.import("../app/lib/game/world3d.ts");
const { fleeceTexture, woollyMesh } = await loader.import("../app/lib/game/wool.ts");

test("the coat and rolling ball share a filtered fleece tile but not their wind", () => {
  const tile = fleeceTexture();
  assert.equal(tile, fleeceTexture());
  assert.equal(tile.wrapS, T.RepeatWrapping);
  assert.equal(tile.wrapT, T.RepeatWrapping);
  assert.equal(tile.generateMipmaps, true);
  assert.equal(tile.minFilter, T.LinearMipmapLinearFilter);
  const a = woollyMesh(new T.SphereGeometry(0.9), "#7fb6e0", 0.17);
  const b = woollyMesh(new T.SphereGeometry(0.62), "#7fb6e0", 0.12);
  assert.notEqual(a.userData.wind, b.userData.wind);
  for (const coat of [a, b]) {
    const [base, layers] = coat.children;
    assert.equal(base.geometry, layers.geometry);
    assert.ok(layers.isInstancedMesh && layers.count <= 16);
    assert.ok(layers.boundingSphere.radius > base.geometry.boundingSphere.radius);
    assert.ok(layers.userData.noAO);
    const shader = { uniforms: {}, ...T.ShaderLib.standard };
    shader.uniforms = {};
    layers.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uWool.value, tile);
    assert.equal(shader.uniforms.uWind.value, coat.userData.wind);
  }
});

test("all four antenna designs still respond to energy and sleep", () => {
  for (const sex of [undefined, "male", "female", "nonbinary"]) {
    const c = buildCharacter({
      name: "",
      color: "#7fb6e0",
      shape: "round",
      sex,
      eyes: "round",
      complement: "none",
      antenna: "one",
    });
    const [light] = c.bulbs;
    assert.equal(c.bulbs.length, 1);
    if (!sex) {
      assert.ok(light.geometry.parameters.widthSegments >= 48);
      assert.equal(light.children.length, 1);
    }
    const intensity = (energy, state = "normal") => {
      c.animate(3, false, energy, state);
      return light.material.emissiveIntensity;
    };
    assert.ok(intensity(100) > intensity(8));
    assert.ok(intensity(8) > intensity(100, "asleep"));
  }
});

test("loose pebbles have welded, shaded edges and a single instanced material", async () => {
  const { woodlandDebris } = await loader.import("../app/lib/game/woodlandDebris.ts");
  const root = new T.Group();
  woodlandDebris(root, "spring");
  const stones = root.children[1];
  assert.ok(stones.isInstancedMesh && !stones.material.flatShading);
  const { position, normal, uv } = stones.geometry.attributes;
  assert.ok(position.count <= 48 && position.count < stones.geometry.index.count);
  assert.ok(uv.array.every((v) => v >= 0 && v <= 1));
  for (let i = 0; i < normal.count; i++) {
    assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal, i).length() - 1) < 1e-5);
  }
});
