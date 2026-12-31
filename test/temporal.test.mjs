import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { createJiti } from "jiti";
import { VegetationMotion } from "../app/lib/game/vegetationMotion.ts";
import { TemporalResolve, sampleOffset } from "../app/lib/game/temporalResolve.ts";

const { TemporalPreview } = await createJiti(import.meta.url).import("../app/lib/game/temporalPreview.ts");

test("the jitter sequence is centred and the unjittered camera is restored exactly", () => {
  const view = new THREE.PerspectiveCamera(54, 1.6, .3, 1600);
  view.setViewOffset(2160,1350,40,60,1060,640);
  const old = view.projectionMatrix.clone(), inverse = view.projectionMatrixInverse.clone();
  const resolve = new TemporalResolve();
  const input = new THREE.WebGLRenderTarget(963,542);
  const total = new THREE.Vector2(), offset = new THREE.Vector2();
  const pt = new THREE.Vector3(.73,.16,-7);
  const projected = pt.clone().project(view);
  for (let i=0; i<8; i++) {
    sampleOffset(i,offset);
    total.add(offset);
    assert.ok(Math.max(Math.abs(offset.x),Math.abs(offset.y))<=.5);
    const shift = resolve.begin(view,input,1926,1084);
    const moved = pt.clone().project(view);
    assert.ok(Math.abs((projected.x-moved.x)*.5-shift.x)<1e-12);
    assert.ok(Math.abs((projected.y-moved.y)*.5-shift.y)<1e-12);
    resolve.restore(view);
    assert.ok(old.equals(view.projectionMatrix));
    assert.ok(inverse.equals(view.projectionMatrixInverse));
    resolve.draw({setRenderTarget(){},render(){}},view,input.texture,null,input.texture);
  }
  assert.ok(total.length()<1e-12);
  assert.deepEqual(sampleOffset(8,offset),sampleOffset(0,new THREE.Vector2()));
  resolve.dispose();
  input.dispose();
});

test("reprojection tracks camera translation but never reuses a teleport, a cut, a resize or lost targets", () => {
  const view = new THREE.PerspectiveCamera(54, 1.6, .3, 1600);
  const resolve = new TemporalResolve();
  const input = new THREE.WebGLRenderTarget(960,540);
  const renderer = { setRenderTarget(){}, render(){} };
  const frame = (width=1440) => {
    resolve.begin(view,input,width,900);
    resolve.restore(view);
    resolve.draw(renderer,view,input.texture,null,input.texture);
    return resolve.uniforms.blend.value;
  };
  assert.equal(frame(),0);
  const point = new THREE.Vector3(2,.5,-10);
  const prev = point.clone().project(view);
  view.position.x += .05;
  assert.ok(frame()>0);
  const mapped = point.clone().project(view).applyMatrix4(resolve.uniforms.reproject.value);
  assert.ok(mapped.distanceTo(prev)<1e-9);
  view.position.x += 130;
  assert.equal(frame(),0);
  view.rotation.y += 1;
  assert.equal(frame(),0);
  assert.equal(frame(1460),0);
  input.setSize(900,510);
  assert.equal(frame(1460),0);
  assert.ok(frame(1460)>0);
  resolve.release();
  assert.equal(frame(1460),0);
  resolve.dispose();
  input.dispose();
});

test("a failed world draw restores camera, light and actor layers without reparenting any model", () => {
  const scene = new THREE.Scene(), view = new THREE.PerspectiveCamera(54,1.6,.3,1600);
  const sun = new THREE.DirectionalLight();
  sun.shadow.camera.layers.enable(30);
  const model = () => {
    const group = new THREE.Group();
    group.position.z = -7;
    group.add(new THREE.Mesh());
    scene.add(group);
    return group;
  };
  const hero = model(), deer = model(), far = model();
  far.position.z = -30;
  scene.add(sun);
  const haze = new THREE.SpriteMaterial({transparent:true,opacity:.28});
  scene.add(new THREE.Sprite(haze));
  const actors = [deer,far].map(group=>({a:{group}}));
  const preview = new TemporalPreview(scene,view,()=>hero,actors);
  const original = view.projectionMatrix.clone(), shadow = sun.shadow.camera.layers.mask;
  const renderer = { getDrawingBufferSize(v){return v.set(2160,1350);} };
  const composer = {
    renderTarget2: {width:1440,height:900},
    render() {
      assert.equal(hero.children[0].layers.test(view.layers),false);
      assert.equal(deer.children[0].layers.test(view.layers),false);
      assert.ok(deer.children[0].layers.test(sun.shadow.camera.layers));
      assert.ok(far.children[0].layers.test(view.layers));
      assert.equal(haze.blendSrcAlpha, THREE.ZeroFactor);
      assert.equal(haze.blendDstAlpha, THREE.OneFactor);
      throw new Error("forced render failure");
    },
  };
  const output = new OutputPass();
  preview.init(output);
  assert.throws(()=>preview.draw(renderer,composer),/forced render failure/);
  assert.ok(view.projectionMatrix.equals(original));
  assert.equal(sun.shadow.camera.layers.mask,shadow);
  assert.equal(haze.blending, THREE.NormalBlending);
  assert.equal(haze.blendDstAlpha, null);
  haze.dispose();
  for (const root of [hero,deer,far]) {
    assert.equal(root.children[0].layers.mask,1);
    assert.equal(root.parent,scene);
  }
  preview.dispose();
  output.dispose();
});

test("vegetation uses the last rendered wind and footprint, including after a camera cut", () => {
  const flow = new VegetationMotion();
  const grass = {uCenter:{value:new THREE.Vector2(2,3)},uTime:{value:12}};
  const tree = {uCanopyTime:{value:9},uCanopyBand:{value:new THREE.Vector4(1,2,310,676)}};
  for (const uniforms of [grass, tree]) {
    const shader = {uniforms,vertexShader:"#include <project_vertex>",fragmentShader:"#include <opaque_fragment>"};
    flow.bind(shader);
    assert.ok(shader.vertexShader.includes("vFlow"));
    assert.ok(shader.fragmentShader.includes("gl_FragColor.a"));
    assert.equal(uniforms.uLastTime.value,-1);
  }
  flow.commit();
  grass.uCenter.value.x += 1;
  grass.uTime.value += .01;
  tree.uCanopyTime.value += .02;
  tree.uCanopyBand.value.x += 1;
  assert.deepEqual(tree.uLastBand.value.toArray(),[1,2,310,676]);
  assert.equal(grass.uLastTime.value,12);
  assert.equal(tree.uLastTime.value,9);
  assert.deepEqual(grass.uLastCentre.value.toArray(),[2,3]);
  const view = new THREE.PerspectiveCamera(), previous = new THREE.Matrix4().makeRotationY(.5);
  view.position.x = 2;
  view.updateMatrixWorld();
  flow.begin(previous,view,new THREE.Vector2(2160,1350));
  assert.ok(tree.uPreviousView.value.equals(previous.clone().multiply(view.matrixWorld)));
  flow.reset();
  assert.equal(tree.uLastTime.value,-1);
  assert.equal(grass.uLastTime.value,-1);
});

test("mist preserves packed motion without changing normal or additive RGB blending", () => {
  const flow = new VegetationMotion();
  for (const blending of [THREE.NormalBlending,THREE.AdditiveBlending]) {
    for (const premultipliedAlpha of [true,false]) {
      const m = new THREE.SpriteMaterial({blending,transparent:true,premultipliedAlpha});
      m.blendDstAlpha = THREE.ZeroFactor;
      flow.protect(m);
      flow.protect(m); // shared between mist sprites
      assert.equal(m.blendSrc, premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor);
      assert.equal(m.blendDst, blending === THREE.NormalBlending ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor);
      assert.equal(m.blendSrcAlpha, THREE.ZeroFactor);
      assert.equal(m.blendDstAlpha, THREE.OneFactor);
      flow.restore();
      assert.equal(m.blending, blending);
      assert.equal(m.blendDstAlpha, THREE.ZeroFactor);
      m.dispose();
    }
  }
});

test("a fresh temporal session always restarts with the same coverage and jitter phase", () => {
  const view = new THREE.PerspectiveCamera(54,1.6,.3,1600);
  const input = new THREE.WebGLRenderTarget(1440,900);
  const resolve = new TemporalResolve();
  const sample = () => {
    const offset = resolve.begin(view,input,2160,1350).clone();
    resolve.restore(view);
    resolve.draw({setRenderTarget(){},render(){}},view,input.texture,null,input.texture);
    return offset;
  };
  const first = sample();
  assert.ok(!first.equals(sample()));
  resolve.release();
  assert.ok(first.equals(sample()));
  resolve.dispose();
  input.dispose();
});
