import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { rim,rimWind,windTerrace } from "../app/lib/game/windTerrace.ts";
import { mistBow,bowCosines } from "../app/lib/game/mistBow.ts";
import * as THREE from "three";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {surfaceHeight:h,waterSurfaceAt, builtNear}=await loader.import("../app/lib/game/world3d.ts");

test("terrace follows the actual terrain grid with an open approach and fixed rail feet",()=>{
  const {solids,root,update}=windTerrace();
  for(let i=0;i<60;i++) {
    const x=rim.x-12+i*.25,z=rim.z+Math.min(0,(x-rim.x+2)*.39);
    assert.ok(Math.abs(h(x,z)-h(x-.25,z))<.22);
    assert.equal(waterSurfaceAt(x,z),null);
    if(i>31) assert.ok(builtNear(x,z));
    assert.ok(solids.every(([u,v,r])=>Math.hypot(u-x,v-z)>r+.56));
  }
  for(const [x,z] of solids) assert.ok(Math.abs(h(x,z)-rim.y)<.002);
  const pivot=root.children[0];
  const [front,back]=pivot.children;
  update(1,.03,rim);
  assert.ok(front.rotation.z>0 && back.rotation.z<0);
  assert.equal(rimWind(rim.x,rim.z,12,1),0);
  assert.ok(rimWind(rim.x,rim.z,rim.y,1)>.55);
});

test("mist shades one batch of droplets relative to the sun instead of a fixed arch",()=>{
  const {mesh,update}=mistBow(1,2,3,new THREE.Texture());
  const dir=new THREE.Vector3(.5,.4,.9).normalize();
  update(1,.5,.4,dir);
  assert.equal(mesh.geometry.index.count,6*34);
  assert.ok(mesh.material.uniforms.uDir.value.equals(dir));
  assert.equal(mesh.material.uniforms.uLight.value,.4);
  assert.deepEqual(bowCosines.map(v=>Math.round(Math.acos(v)*180/Math.PI)),[42,41,40]);
});
