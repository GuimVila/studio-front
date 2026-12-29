import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { configureSceneBuffer, supportsCompactHDR } from "../app/lib/game/sceneColor.ts";

test("the compact scene needs float color and four real samples in that format", () => {
  const gl = {
    RENDERBUFFER: 1, R11F_G11F_B10F: 2, SAMPLES: 3,
    isContextLost: () => false,
    getExtension: name => name === "EXT_color_buffer_float",
    getInternalformatParameter(...args) {
      assert.deepEqual(args,[1,2,3]);
      return new Int32Array([8,4,2]);
    },
  };
  assert.equal(supportsCompactHDR(gl), true);
  assert.equal(supportsCompactHDR({}), false);
  assert.equal(supportsCompactHDR({ ...gl, isContextLost: () => true }), false);
  assert.equal(supportsCompactHDR({ ...gl, getExtension: () => null }), false);
  for (const counts of [null, new Int32Array(), new Int32Array([8,2])]) {
    assert.equal(supportsCompactHDR({ ...gl, getInternalformatParameter: () => counts }), false);
  }
});

test("compact HDR preserves depth, sample count and dimensions across quality changes", () => {
  const depth = new THREE.DepthTexture(2160,1350);
  const target = new THREE.WebGLRenderTarget(2160,1350,{ samples:4, type:THREE.HalfFloatType, depthTexture:depth });
  let releases = 0;
  target.addEventListener("dispose", () => releases++);
  const check = (samples, z, requested, packed, expected) => {
    configureSceneBuffer(target,samples,z,requested);
    assert.deepEqual([target.width,target.height,target.samples],[2160,1350,samples]);
    assert.equal(target.depthTexture,z);
    assert.equal(target.depthBuffer,true);
    assert.equal(target.resolveDepthBuffer,z !== null);
    assert.equal(target.texture.type,packed ? THREE.UnsignedInt101111Type : THREE.HalfFloatType);
    assert.equal(target.texture.format,packed ? THREE.RGBFormat : THREE.RGBAFormat);
    assert.equal(releases,expected);
  };
  check(4,depth,false,false,0);
  check(4,depth,true,true,1);
  check(4,depth,true,true,1);
  check(2,null,true,false,2);
  check(4,null,true,false,3);
  check(4,depth,true,true,4);
  check(4,depth,false,false,5);
  target.dispose();
  depth.dispose();
});

test("a colour-only scene skips depth resolve even when storage already matches", () => {
  const target = new THREE.WebGLRenderTarget(1280,720,{ samples:4, type:THREE.HalfFloatType });
  let releases = 0;
  target.addEventListener("dispose", () => releases++);
  configureSceneBuffer(target,4,null,false);
  assert.equal(target.depthBuffer,true);
  assert.equal(target.resolveDepthBuffer,false);
  assert.equal(releases,0);
  target.dispose();
});
