import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { WebGLUniforms } from "three/src/renderers/webgl/WebGLUniforms.js";
import { SiteLights, installSiteLights } from "../app/lib/game/siteLights.ts";

const view = () => new T.PerspectiveCamera(90, 1, .1, 150);

test("each view keeps lights reaching across its edge, including hidden centres", () => {
  const scene = new T.Scene(), camera = view(), bank = new SiteLights();
  const post = new T.Group(), lamp = new T.PointLight(0xffcc88, 30, 10, 1.6);
  lamp.position.set(1,2,0);
  post.position.set(12,0,-10);
  post.add(lamp);
  scene.add(post);
  bank.add(lamp);
  scene.updateMatrixWorld();
  bank.prepare(scene, camera);
  assert.equal(bank.siteCount.value, 1);
  assert.equal(lamp.layers.mask, 0);
  assert.deepEqual([...bank.sitePosition.value.slice(0,4)], [13,2,-10,10]);
  assert.equal(bank.sitePower.value[0], 30);
  assert.equal(bank.sitePower.value[3], Math.fround(1.6));
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  bank.prepare(scene, camera);
  assert.equal(bank.siteCount.value, 0);
  bank.prepare(scene, view());
  assert.equal(bank.siteCount.value, 1);
  post.visible = false;
  bank.prepare(scene, view());
  assert.equal(bank.siteCount.value, 0);
  post.visible = true;
  scene.remove(post);
  bank.prepare(scene, view());
  assert.equal(bank.siteCount.value, 0);
  bank.remove(lamp);
  assert.equal(lamp.layers.mask, 1);
});

test("distant lamps do not occupy slots and overflow is still rendered by Three", () => {
  const scene = new T.Scene(), camera = view(), bank = new SiteLights();
  const lamps = Array.from({length: 24}, (_,i) => {
    const lamp = new T.PointLight(0xffffff, 30, 10);
    lamp.position.set(i < 4 ? 300 : 0, 0, -10);
    scene.add(lamp);
    bank.add(lamp);
    return lamp;
  });
  const shadow = new T.PointLight(0xffffff, 1, 4), infinite = new T.PointLight();
  shadow.castShadow = true;
  bank.add(shadow);
  bank.add(infinite);
  scene.updateMatrixWorld();
  bank.prepare(scene, camera);
  assert.equal(shadow.layers.mask, 1);
  assert.equal(infinite.layers.mask, 1);
  assert.equal(bank.siteCount.value, 16);
  assert.equal(lamps.filter(l => l.layers.test(camera.layers)).length, 4);
  for (const lamp of lamps.slice(0, 8)) lamp.intensity = 0;
  bank.prepare(scene, camera);
  assert.equal(bank.siteCount.value, 16);
  assert.ok(lamps.every(l => l.layers.mask === 0));
});

test("unlit views send a zero count without either light array", () => {
  const scene = new T.Scene(), camera = view(), bank = new SiteLights();
  const lamp = new T.PointLight(0xffcc88, 10, 4);
  lamp.position.z = -12;
  scene.add(lamp);
  scene.updateMatrixWorld();
  const uniforms = ["siteCount", "sitePosition", "sitePower"].map(id => ({
    id, setValue(log, value) { log.push([id, value.byteLength ?? value]); },
  }));
  function uploads() {
    const log = [];
    WebGLUniforms.upload(log, uniforms, bank);
    return log;
  }
  bank.add(lamp);
  bank.prepare(scene, camera);
  const lit = [["siteCount", 1], ["sitePosition", 16], ["sitePower", 16]];
  const empty = [["siteCount", 0]];
  assert.deepEqual(uploads(), lit);
  bank.clear();
  assert.deepEqual(uploads(), empty);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  bank.prepare(scene, camera);
  assert.deepEqual(uploads(), empty);
  bank.prepare(scene, view());
  assert.deepEqual(uploads(), lit);
  bank.remove(lamp);
  bank.prepare(scene, view());
  assert.deepEqual(uploads(), empty);
});

test("camera and fire changes reuse views and refresh all active vec4s", () => {
  const scene = new T.Scene(), bank = new SiteLights(), camera = view();
  const lamps = Array.from({length: 16}, (_, i) => {
    const lamp = new T.PointLight(0xffffff, i + 1, 4);
    lamp.position.set(i, 2, -20);
    scene.add(lamp);
    bank.add(lamp);
    return lamp;
  });
  scene.updateMatrixWorld();
  bank.prepare(scene, camera);
  const all = [bank.sitePosition.value, bank.sitePower.value];
  assert.deepEqual(all.map(a => a.length), [64,64]);
  for (const lamp of lamps.slice(0, 15)) lamp.visible = false;
  bank.prepare(scene, camera);
  const single = [bank.sitePosition.value, bank.sitePower.value];
  assert.deepEqual([...single[0]], [15,2,-20,4]);
  assert.deepEqual([...single[1]], [16,16,16,2]);
  camera.position.x = 2;
  camera.updateMatrixWorld();
  lamps[15].intensity = 4;
  bank.prepare(scene, camera);
  assert.equal(bank.sitePosition.value, single[0]);
  assert.equal(bank.sitePower.value, single[1]);
  assert.deepEqual([...single[0]], [13,2,-20,4]);
  assert.deepEqual([...single[1]], [4,4,4,2]);
  for (const lamp of lamps) lamp.visible = true;
  bank.prepare(scene, camera);
  assert.equal(bank.sitePosition.value, all[0]);
  assert.equal(bank.sitePower.value, all[1]);
  assert.deepEqual([...all[0].slice(-4)], [13,2,-20,4]);
  assert.deepEqual([...all[1].slice(-4)], [4,4,4,2]);
});

test("prewarmed, streamed and tinted materials retain their own shader once", () => {
  const scene = new T.Scene(), bank = new SiteLights();
  const renderer = { capabilities: {maxFragmentUniforms:1024}, compile() {}, renderBufferDirect() {} };
  installSiteLights(renderer, scene, bank);
  const wood = new T.MeshStandardMaterial();
  wood.onBeforeCompile = shader => { shader.fragmentShader += "// bark"; };
  scene.add(new T.Mesh(new T.BoxGeometry(), wood));
  renderer.compile(scene, view());
  const tint = wood.clone();
  tint.onBeforeCompile = wood.onBeforeCompile;
  tint.customProgramCacheKey = wood.customProgramCacheKey;
  renderer.renderBufferDirect(view(), scene, null, tint);
  for (const mat of [wood,tint]) {
    const shader = {fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms:{}};
    mat.onBeforeCompile(shader, renderer);
    assert.ok(shader.fragmentShader.endsWith("// bark"));
    assert.equal(shader.fragmentShader.split("uniform int siteCount;").length, 2);
    assert.equal(shader.uniforms.siteCount, bank.siteCount);
  }
  bank.siteCount.value = 6;
  scene.onAfterRender();
  assert.equal(bank.siteCount.value,0);
});

test("a building preview or unfinished lamp cannot light up the world", async () => {
  const {createJiti} = await import("jiti");
  const {fileURLToPath} = await import("node:url");
  const loader = createJiti(import.meta.url, {alias: {"~":fileURLToPath(new URL("../app",import.meta.url))}});
  const { buildStructure, defaultBuildMaterials, showPieces } = await loader.import("../app/lib/game/building.ts");
  const st = buildStructure("lanternPost", defaultBuildMaterials());
  const lamp = st.group.getObjectByProperty("isPointLight", true);
  for (const [mode, paid, shown, expected] of [
    ["valid",0,0,false],["invalid",0,0,false],["site",1,1,false],
    ["site",2,1,false],["site",2,2,true],["site",0,0,false],
  ]) {
    showPieces(st, paid, mode, shown);
    assert.equal(lamp.visible, expected);
  }
});

test("small fragment uniform limits keep ordinary Three lights", () => {
  const renderer = { capabilities: {maxFragmentUniforms:224} };
  const bank = new SiteLights(), lamp = new T.PointLight(0xffcc88, 30, 10);
  installSiteLights(renderer,new T.Scene(),bank);
  bank.add(lamp);
  assert.equal(lamp.layers.mask,1);
  assert.equal(renderer.renderBufferDirect,undefined);
});
