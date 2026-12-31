import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { shoulderView, slopeView, canopyView, crownCover, ForestCamera, riderFov, riderOffset, riderView, trunkLimit } from "../app/lib/game/forestCamera.ts";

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
    for(let i=0;i<fps;i++){
      cam.steer(p,true);
      assert.equal(cam.update(p,1/fps,true,()=>assert.fail()),0);
    }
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

test("the ford keeps a wide view unless the nearer leaves still screen the face",()=>{
  const probes=[];
  const view=canopyView(15.02,3.04,4.85,d=>{probes.push(d);return .66});
  assert.deepEqual(view,{score:15.02,reach:4.25,clear:false});
  assert.deepEqual(probes,[4.25]);
  const clear=canopyView(15,.4,4.85,()=>assert.fail());
  assert.equal(clear.reach,4.85);
  const sparse=canopyView(3,2,4.85,()=>assert.fail());
  assert.equal(sparse.reach,4.85);
  const noImprovement=canopyView(14,12,4.85,()=>11);
  assert.equal(noImprovement.score,0);
  assert.equal(noImprovement.reach,4.85);
  const deeper=canopyView(15,6,4,d=>{assert.ok(d<4);return 1});
  assert.equal(deeper.reach,3.4);
});

test("holding a turn still under a crown settles once and zoom starts where the lens is",()=>{
  for (const fps of [30,60,120]) {
    const cam=new ForestCamera(), p={x:-16.32,z:333.71};
    let checks=0;
    const frame=()=>cam.update(p,1/fps,true,()=>{checks++;return {score:15,reach:4.25}});
    for(let i=0;i<fps;i++){
      cam.steer(p,true);
      assert.equal(frame(),0);
    }
    assert.equal(checks,0);
    for(let i=0;i<2*fps;i++)frame();
    assert.equal(checks,1);
    assert.equal(cam.distance(10.1),4.25);
    assert.equal(cam.distance(3.55),3.55);
    assert.equal(cam.framing,1);
    assert.equal(cam.steer(p),1);
    assert.equal(cam.distance(10.1),4.25);
    assert.equal(frame(),0);
    assert.equal(checks,1);
  }
});

test("neighbouring low branches cannot snap the camera from one distance to another",()=>{
  const cam=new ForestCamera(), p={x:0,z:0};
  const frame=reach=>cam.update(p,1/60,true,()=>({score:18,reach}));
  for(let i=0;i<60;i++)frame(4.85);
  cam.invalidate();
  for(let i=0;i<60;i++){
    const before=cam.distance(9);
    frame(3.4);
    assert.ok(Math.abs(before-cam.distance(9))<=.05001);
  }
  assert.equal(cam.distance(9),3.4);
});

test("turning one step past the ford still clears a dense screen with an empty lower sightline",()=>{
  const cam=new ForestCamera(), p={x:-17.1,z:335.27};
  cam.steer(p,true);
  for(let i=0;i<60;i++)cam.update(p,1/60,true,()=>canopyView(9.37,0,4.85,()=>assert.fail()));
  assert.equal(cam.framing,1);
  assert.equal(cam.distance(10.1),4.85);
  const close=canopyView(20,10,4.85,d=>d>=3.4 ? 6 : 1);
  assert.equal(close.reach,2.85);
});

test("sparse riverbank crowns trigger an assist only when the lower sightline is clear", () => {
  for (const [upper, lower, expected] of [[3.61, 0, 1], [7.43, .01, 1], [3.61, .8, 0], [2.5, 0, 0]]) {
    const cam = new ForestCamera(), p = { x: -16, z: 333.072 };
    cam.steer(p, true);
    const probe = () => canopyView(upper, lower, 4.85, () => assert.fail());
    for (let i = 0; i < 60; i++) cam.update(p, 1/60, true, probe);
    assert.equal(cam.framing, expected);
  }
});

test("walking out of a turn checks the next branches without waiting for the zoom override",()=>{
  const cam=new ForestCamera(), p={x:-16.32,z:333.71};
  cam.steer(p,true);
  let probes=0;
  const frame=()=>cam.update(p,1/60,true,()=>{
    probes++;
    return {score:15,reach:p.z<334 ? 4.25 : 4.85};
  });
  for(let i=0;i<60;i++)frame();
  assert.equal(probes,1);
  assert.equal(cam.distance(10.1),4.25);
  p.z+=.48;
  for(let i=0;i<60;i++)frame();
  assert.equal(probes,2);
  assert.equal(cam.distance(10.1),4.85);
});

test("crossing the riverbank sideways anticipates a screen of leaves and forgets it on stopping",()=>{
  for(const fps of [30,60,120]){
    const cam=new ForestCamera(), p={x:-17,z:330};
    let checks=0, predictions=0;
    const probe=(dx=0,dz=0,moving=false)=>{
      checks++;
      assert.equal(dx,0);
      if(!dz)return 0;
      assert.ok(moving && Math.abs(dz-3.6)<1e-6);
      predictions++;
      return {score:11,reach:3.4};
    };
    for(let i=0;i<fps*.55;i++){
      p.z+=6/fps;
      cam.update(p,1/fps,true,probe,false,0,6/fps);
    }
    assert.ok(predictions>=5 && predictions<=7);
    assert.equal(cam.framing,1);
    assert.equal(cam.distance(10),3.4);
    const previous=checks;
    for(let i=0;i<fps*1.5;i++)cam.update(p,1/fps,true,probe);
    assert.equal(checks,previous+1);
    assert.equal(cam.framing,0);
  }
});

test("accelerating past a narrow screen checks the gap between successive predictions", () => {
  const cam = new ForestCamera(), p = {x: 0, z: 0};
  let hits = 0;
  const probe = (dx = 0, dz = 0) => {
    if (Math.abs(p.z + dz - 3.1) > .21) return 0;
    hits++;
    return {score: 6, clear: true, reach: 4.85};
  };
  // The prediction advances from 2.2 m to 4 m as the walker speeds up.
  for (let i = 0; i < 12; i++) {
    const step = (i < 6 ? 3.6 : 6) / 60;
    p.z += step;
    cam.update(p, 1/60, true, probe, false, 0, step);
  }
  assert.equal(hits, 1);
  assert.ok(cam.framing > 0);
});

test("prediction ignores teleports, manual zoom and reduced motion",()=>{
  for(const [step,reduced] of [[120,false],[.1,true],[0,false],[.001,false]]){
    const cam=new ForestCamera(), p={x:1,z:1};
    cam.update(p,1/60,true,(dx,dz,moving)=>{
      assert.equal(moving,false);
      assert.equal(dx,0);
      assert.equal(dz,0);
      return 0;
    },reduced,step,0);
    cam.steer(p);
    p.x+=.12;
    cam.update(p,1/60,true,()=>assert.fail(),false,.12,0);
  }
});

test("the moving lens stays before nearby trunks without reacting to trees behind or beside it",()=>{
  assert.equal(trunkLimit(4,.25,1,0),2.92);
  assert.equal(trunkLimit(-3,0,-1,0),2.85);
  assert.equal(trunkLimit(-3,.38,-1,0,true),2.45);
  assert.equal(trunkLimit(-3,.9,-1,0,true),Infinity);
  assert.equal(trunkLimit(-4,0,-1,0,true),2.92);
  assert.equal(trunkLimit(0,-4,0,-1),2.92);
  for(const [x,z] of [[-4,.1],[2,0],[4,.86],[7,0]])assert.equal(trunkLimit(x,z,1,0),Infinity);
});

test("mounted turns keep the camera in front of a trunk even when the hooves stop", () => {
  for (const fps of [20, 60, 120]) {
    const cam = new ForestCamera();
    const spot = {x: -639.65, z: 322.17};
    const trunk = trunkLimit(3.92, -.32, 1, 0);
    const branch = { score: 6.49, reach: 4.25 };
    const screen = () => riderView(branch, trunk);
    cam.steer(spot, true);
    for (let i=0; i<fps; i++) cam.update(spot, 1/fps, true, screen);
    assert.equal(cam.framing, 1);
    assert.equal(cam.distance(8.4), 2.85);
    assert.equal(cam.distance(2.6), 2.6);
    // Felling the tree releases the view without changing the saved zoom.
    cam.invalidate();
    const open = () => riderView({ score: 0, reach: 4.85 }, Infinity);
    for (let i=0; i<fps; i++) cam.update(spot, 1/fps, true, open);
    assert.equal(cam.framing, 0);
    assert.equal(riderView(branch, Infinity), branch);
  }
});

test("in a close mounted view the camera keeps the top of the rider and the broadside in frame", () => {
  for (const d of [2.45, 2.85, 3.4, 4.25, 4.85, 8.3]) {
    const height = d * Math.tan(riderFov(d, 0) * Math.PI / 360);
    const width = d * Math.tan(riderFov(d, 1) * Math.PI / 360) * 390 / 844;
    assert.ok(height >= 1.93);
    assert.ok(width >= 1.93);
  }
  assert.equal(riderFov(8.4, 0), 50);
  assert.equal(riderFov(10.1, 1), 55);
  assert.equal(riderFov(0, 1), 120);
});

test("portrait framing follows the snout only across the view", () => {
  for (const yaw of [0, 1.7, -3.09]) {
    assert.equal(riderOffset(yaw, yaw, 1), 0);
    assert.ok(Math.abs(riderOffset(yaw + Math.PI, yaw, 1)) < 1e-8);
    assert.equal(riderOffset(yaw + Math.PI/2, yaw, 1), .38);
    assert.equal(riderOffset(yaw - Math.PI/2, yaw, 1), -.38);
    assert.equal(riderOffset(yaw + Math.PI/2, yaw, 0), 0);
  }
});

test("an uphill camera settles below the crown after walking or turning, even when the nominal ray would run inside the hill", () => {
  const spot = { x: -641.55, z: 323.63 };
  for (const fps of [20, 60, 120]) for (const turning of [false, true]) {
    const cam = new ForestCamera();
    const probe = () => slopeView(4.81, 1.12, 3.61, 4.85, () => assert.fail());
    if (turning) cam.steer(spot, true);
    for (let i=0; i<fps; i++) {
      const amount = cam.update(spot, 1/fps, true, probe);
      if (i < fps * .1) assert.equal(amount, 0);
    }
    assert.equal(cam.framing, 1);
    assert.equal(cam.distance(8), 4.85);
    cam.invalidate();
    for (let i=0; i<2*fps; i++) cam.update(spot, 1/fps, true, () => 0);
    assert.equal(cam.framing, 0);
  }
});

test("a slope alone, a single bough or an equally obscured lower view never force the lens in", () => {
  for (const [upper, lower, lift] of [[4.81,1.12,0],[4.81,1.12,.36],[0,0,9],[2.5,0,4],[4.81,3.8,4]]) {
    const probe = () => slopeView(upper, lower, lift, 4.85, () => lower);
    const cam = new ForestCamera();
    for (let i=0; i<60; i++) assert.equal(cam.update({x:0,z:0}, 1/60, true, probe), 0);
  }
  const cam = new ForestCamera();
  const spot = { x: 1, z: 2 };
  cam.steer(spot);
  for (let i=0; i<60; i++) assert.equal(cam.update(spot, 1/60, true, () => assert.fail()), 0);
});

test("a second branch in front of the short lens only pulls closer if the face clears",()=>{
  assert.deepEqual(slopeView(3.8,3,0,4.85,d=>d===3.4?2:.1),{score:12,reach:2.85,clear:true});
  assert.equal(slopeView(3.8,3,0,4.85,()=>3).score,0);
});

test("a stationary low branch can clear sideways without changing the walking heading",()=>{
  const front={score:0,reach:4.85,clear:false};
  const covered=()=>shoulderView(front,1.51,1.13,0,(_arm,yaw)=>yaw<0?.08:Infinity);
  assert.equal(shoulderView(front,1.51,1.13,0,()=>1),front);
  assert.equal(shoulderView(front,0,1.13,0,()=>assert.fail()),front);
  assert.equal(shoulderView(front,1.51,1.13,0,()=>Infinity,true).score,12);
  assert.equal(shoulderView(front,1.15,1.13,0,()=>Infinity,true),front);
  assert.equal(shoulderView(front,1.51,1.13,-.25,()=>0).yaw,-.32);
  for(const fps of [20,60]){
    const cam=new ForestCamera(), p={x:0,z:0};
    for(let i=0;i<fps;i++) cam.update(p,1/fps,true,covered);
    assert.equal(cam.offset,-.32);
    cam.update(p,1/fps,false,covered);
    assert.equal(cam.offset,0);
  }
});
