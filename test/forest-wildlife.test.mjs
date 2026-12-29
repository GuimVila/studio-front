import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { terrainStep } from "../app/lib/game/movement.ts";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const { surfaceHeight:height,waterSurfaceAt }=await loader.import("../app/lib/game/world3d.ts");

import * as THREE from "three";
const {flightPath}=await loader.import("../app/lib/game/wildlife.ts");
const {buildAnimal,animalCoatWarmup}=await loader.import("../app/lib/game/world3d.ts");

test("warm the same coat programs as deferred wildlife without constructing it", () => {
  const deer = buildAnimal("roeDeer", true);
  const warm = animalCoatWarmup();
  assert.equal(deer.group.children.length, 0);
  const keys = group => {
    const set = new Set();
    group.traverse(o => {
      if (!o.isInstancedMesh || !o.material.customProgramCacheKey().startsWith("fur")) return;
      assert.equal(o.material.vertexColors, !!o.geometry.getAttribute("color"));
      set.add([o.material.customProgramCacheKey(),o.count,o.material.vertexColors,o.material.transparent].join("/"));
    });
    return set;
  };
  deer.animate(1,true,false);
  const actual = keys(deer.group);
  assert.equal(actual.size, 2);
  assert.deepEqual(keys(warm.stage), actual);
  let materials = 0, geometries = 0, instances = 0;
  warm.stage.traverse(o => {
    if (o.isMesh) o.material.addEventListener("dispose", () => materials++);
    if (o.isInstancedMesh) {
      o.geometry.addEventListener("dispose", () => geometries++);
      o.addEventListener("dispose", () => instances++);
    }
  });
  warm.dispose();
  assert.deepEqual([materials,geometries,instances], [4,2,2]);
});

test("goshawk keeps a continuous course over the sawmill and a rocky ridge",async()=>{
  const {mill,makeMill}=await loader.import("../app/lib/game/riverMill.ts");
  const {root}=makeMill(waterSurfaceAt(mill.x,mill.riverZ),height);
  const millBounds=new THREE.Box3().setFromObject(root).expandByScalar(.7);
  for(const onRiver of [true,false]){
    const fly=flightPath(-532,250,1.3,height,onRiver);
    const bird=new THREE.Group(),last=new THREE.Vector3();
    let min=Infinity,roof=Infinity;
    for(let i=0;i<2400;i++){
      fly(1/40,bird);
      const {x,y,z}=bird.position;
      if (i) assert.ok(bird.position.distanceTo(last)<.34,"sudden jump");
      last.copy(bird.position);
      min=Math.min(min,y-Math.max(waterSurfaceAt(x,z)??-Infinity,height(x,z)));
      if(Math.abs(x-28)<9 && Math.abs(z-328)<12) {
        roof=Math.min(roof,y);
        assert.ok(!millBounds.containsPoint(bird.position),"bird clips mill at "+bird.position.toArray());
      }
      assert.ok(Math.abs(bird.rotation.z)<.64);
    }
    assert.ok(min>2,"clearance "+min);
    if(onRiver)assert.ok(Number.isFinite(roof) && roof>17,"mill "+roof);
  }
});

test("brook newt and goshawk have distinct moving parts and keep the same meshes",()=>{
  for(const name of ["newt","goshawk"]){
    const a=buildAnimal(name);
    a.animate(1,true,false);
    const box=new THREE.Box3().setFromObject(a.group).getSize(new THREE.Vector3());
    if(name==="newt")assert.ok(box.z>.09 && box.z<.12);
    else assert.ok(box.x>.9 && box.x<1.38);
    const meshes=[];
    a.group.traverse(o=>{if(o.isMesh)meshes.push(o)});
    const before=meshes.map(o=>o.parent.rotation.toArray());
    a.animate(2,true,false);
    assert.ok(meshes.length<11);
    assert.notDeepEqual(meshes.map(o=>o.parent.rotation.toArray()),before);
  }
});

test("the four moving hooves produce separate strikes, never mid-air or at rest",()=>{
  for(const name of ["roeDeer","boar"]){
    const mount=buildAnimal(name), feet=new Set();
    mount.ride.on=true;
    for(let i=0;i<180;i++){
      mount.group.position.set(-165,102,-130+i/6);
      mount.ride.airborne=i>=90 && i<125;
      mount.animate(1+i/60,i<150,true);
      if(mount.ride.airborne || i>=150) assert.equal(mount.ride.strikes.length,0);
      for(const foot of mount.ride.strikes) feet.add(foot);
    }
    assert.equal(feet.size,4);
  }
});

test("the first flight frame cannot move behind the start of the spline",()=>{
  for (const [phase,river] of [[0,true],[-.12,false]]) {
    const fly=flightPath(0,0,phase,()=>1,river), bird=new THREE.Group();
    fly(0,bird);
    const start=bird.position.clone();
    fly(-.015,bird);
    assert.ok(start.equals(bird.position));
    fly(.016,bird);
    assert.ok(start.distanceTo(bird.position)>.1);
  }
});

test("leaving the yard does not change the shader inputs of empty woodland batches", async () => {
  const { woodlandDebris } = await loader.import("../app/lib/game/woodlandDebris.ts");
  const root = new THREE.Group();
  const update = woodlandDebris(root,"winter");
  const [leaves, stones] = root.children;
  const colors = root.children.map(mesh => {
    assert.equal(mesh.count,0);
    assert.ok(mesh.instanceColor);
    assert.equal(mesh.instanceColor.count,mesh.instanceMatrix.count);
    assert.equal(mesh.instanceColor.usage,THREE.DynamicDrawUsage);
    return mesh.instanceColor;
  });
  update(2,290.8);
  update(-8,287);
  update(480,-360);
  assert.ok(leaves.count > 0 && stones.count > 0);
  for (const [i,mesh] of root.children.entries()) {
    assert.equal(mesh.instanceColor,colors[i]);
    assert.ok(mesh.instanceColor.version > 0);
    assert.ok(mesh.instanceColor.getX(0) < 1);
  }
});
