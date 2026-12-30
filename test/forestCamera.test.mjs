import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { crownCover, ForestCamera } from "../app/lib/game/forestCamera.ts";

test("the canopy probe uses model and instance transforms, ignoring leaves on the far side of the player", () => {
  const geo = new THREE.BufferGeometry();
  const quads = new Float32Array([
    -.2,-.2,0, .2,-.2,0, .2,.2,0, -.2,.2,0,
    0,-.2,-.2, 0,-.2,.2, 0,.2,.2, 0,.2,-.2,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(quads, 3));
  const original = quads.slice();
  const base = new THREE.Matrix4().makeScale(.5,.5,.5);
  const tree = new THREE.Matrix4().makeRotationY(.8).scale(new THREE.Vector3(2,2,2)).setPosition(5,2,3);
  const player = new THREE.Vector3(5,2,0), lens = new THREE.Vector3(5,2,7);
  const probe = () => crownCover(geo, tree, base, player, lens);
  const score = probe();
  assert.ok(score > 0 && score < 1);
  assert.ok(Math.abs(score - crownCover(geo, new THREE.Matrix4().makeTranslation(5,2,3),
    new THREE.Matrix4(), player, lens)) < 1e-6);
  assert.equal(probe(), score);
  for (const pos of [[5,2,-1],[5,2,8],[6,2,3],[5,4,3],[5,2,.25]]) {
    tree.setPosition(...pos);
    assert.equal(probe(), 0);
  }
  assert.deepEqual(quads, original);
  assert.deepEqual(player.toArray(), [5,2,0]);
  assert.deepEqual(lens.toArray(), [5,2,7]);
  geo.dispose();
});

function walk(fps = 60) {
  const cam = new ForestCamera(), p = { x: 0, z: 0 };
  let probes = 0;
  function frames(seconds, score, moving = true, reduced = false) {
    let amount;
    for (let i=0; i<Math.round(fps*seconds); i++) {
      if (moving) p.z += 4/fps;
      amount = cam.update(p, 1/fps, true, () => { probes++; return score; }, reduced);
    }
    return amount;
  }
  return { cam, p, frames, probes: () => probes };
}

test("single boughs and gaps leave the camera still while sustained cover eases in and out", () => {
  for (const fps of [30,60,120]) {
    const { frames } = walk(fps);
    assert.equal(frames(.08, 12), 0);
    assert.equal(frames(.35, 0), 0);
    assert.equal(frames(.55, 4), 0);
    const entering = frames(.4, 9);
    assert.ok(entering > .25 && entering < .8);
    assert.equal(frames(.4, 9), 1);
    assert.equal(frames(.33, 0), 1);
    assert.equal(frames(.7, 3), 1);
    const leaving = frames(.8, 0);
    assert.ok(leaving > .3 && leaving < .85);
    assert.equal(frames(.5, 0), 0);
  }
});

test("stationary cover is reused until a tree is felled and checks are limited during a walk", () => {
  const { cam, frames, probes } = walk();
  assert.equal(frames(2, 9, false), 1);
  assert.equal(probes(), 1);
  cam.invalidate();
  assert.equal(frames(1.3, 0, false), 0);
  assert.equal(probes(), 2);
  assert.equal(frames(2, 10), 1);
  assert.ok(probes() <= 25);
});

test("camera input starts at the displayed distance and overrides the assist until the player leaves", () => {
  const { cam, p, frames, probes } = walk();
  assert.equal(frames(1, 10), 1);
  const n = probes();
  assert.equal(cam.steer(p), 1);
  assert.equal(cam.steer(p), 0);
  assert.equal(frames(2, 10, false), 0);
  assert.equal(frames(.3, 10), 0);
  assert.equal(probes(), n);
  assert.equal(cam.framing, 1);
  assert.equal(frames(1, 10), 1);
  assert.equal(cam.update(p, 1/60, false, () => assert.fail()), 0);
  assert.equal(cam.framing, 0);
});

test("reduced motion goes straight to the clear view and travel resets the previous canopy", () => {
  const { cam, p, frames } = walk();
  assert.equal(frames(.2, 10, false, true), 1);
  p.x += 60;
  assert.equal(cam.update(p, 1/60, true, () => 0), 0);
});

test("a released turn under dense leaves settles once, then restores the selected view on return",()=>{
  for (const fps of [30,60,120]) {
    const { cam, p, frames, probes } = walk(fps);
    assert.equal(cam.steer(p,true),0);
    for(let i=0;i<fps;i++) assert.equal(cam.update(p,1/fps,true,()=>assert.fail(),false,true),0);
    assert.equal(frames(.15,15,false),0);
    assert.equal(probes(),0);
    const easing=frames(.28,15,false);
    assert.ok(easing>.2 && easing<.8);
    assert.equal(frames(1,15,false),1);
    assert.equal(probes(),1);
    assert.equal(cam.steer(p,true),0);
    assert.equal(frames(.1,0,false),1);
    assert.equal(frames(1.2,0,false),0);
    assert.equal(probes(),2);
  }
});

test("normal foreground branches stay put and a deliberate zoom wins over the temporary view",()=>{
  const { cam, p, frames, probes } = walk();
  cam.steer(p,true);
  assert.equal(frames(1,9,false),0);
  assert.equal(probes(),1);
  cam.steer(p,true);
  assert.equal(frames(.3,16,false,true),1);
  assert.equal(cam.steer(p),1);
  assert.equal(cam.steer(p),0);
  assert.equal(frames(2,16,false),0);
  assert.equal(probes(),2);
});

test("felling a tree while stationary clears the view after a turn without another drag",()=>{
  const {cam,p,frames,probes}=walk();
  cam.steer(p,true);
  assert.equal(frames(1,15,false),1);
  cam.invalidate();
  assert.equal(frames(1,0,false),0);
  assert.equal(probes(),2);
});
