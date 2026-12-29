import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { shadowWarmup } from "../app/lib/game/shadowWarmup.ts";

test("sun warmup covers leaf cutouts, plain geometry and instanced rocks without mutating the world", async () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  scene.fog = new THREE.Fog(0x123456, 1, 200);
  const sun = new THREE.DirectionalLight(), group = new THREE.Group(), hidden = new THREE.Group();
  sun.castShadow = true;
  hidden.visible = false;
  hidden.add(new THREE.PointLight());
  scene.add(group, hidden);
  group.add(sun);
  const warmup = shadowWarmup();
  let stage, disposed = 0;
  const compileAsync = (target, view) => {
    stage = target;
    assert.equal(view, camera);
    assert.equal(target.fog, null);
    assert.deepEqual(target.children.filter(o => o.isLight), [sun]);
    assert.equal(sun.parent, group);
    const shapes = target.children.filter(o => o.isMesh).map(o => {
      const m = o.material;
      assert.equal(m.depthPacking, THREE.BasicDepthPacking);
      m.addEventListener("dispose", () => disposed++);
      return [m.side, !!m.map, m.alphaTest, !!o.isInstancedMesh, !!o.geometry.attributes.normal];
    });
    assert.deepEqual(shapes, [
      [THREE.DoubleSide, true, .5, false, true],
      [THREE.BackSide, false, 0, false, true],
      [THREE.BackSide, false, 0, false, false],
      [THREE.DoubleSide, true, 0, true, true],
      [THREE.DoubleSide, false, 0, false, true],
      [THREE.DoubleSide, false, 0, false, false],
      [THREE.DoubleSide, true, 0, false, true],
    ]);
    return Promise.resolve(target);
  };
  await warmup.prepare({compileAsync}, scene, camera);
  assert.equal(stage.children.length, 7);
  assert.equal(disposed, 0);
  assert.throws(() => warmup.prepare({compileAsync(){throw Error("context lost");}}, scene, camera));
  assert.equal(stage.children.length, 7);
  assert.equal(group.children[0], sun);
  warmup.dispose();
  assert.equal(disposed, 7);
});
