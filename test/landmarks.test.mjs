import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { terrainStep } from "../app/lib/game/movement.ts";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const { surfaceHeight:height,waterSurfaceAt }=await loader.import("../app/lib/game/world3d.ts");
const { makeKeep,keep,jackdaws }=await loader.import("../app/lib/game/lookouts.ts");
const { makeCoffer,cacheSite,canOpenCache }=await loader.import("../app/lib/game/coffer.ts");

test("the hillfort has a continuous approach through both gates and no slope shortcuts",()=>{
  const {root,solids}=makeKeep(height);
  const {x,z}=keep;
  assert.ok(root.children.length<=5);
  for(let px=x-41;px<=x;px+=.125){
    const y=height(px,z);
    assert.equal(waterSurfaceAt(px,z),null);
    const [next]=terrainStep(px,z,px+.125,z,y,height);
    assert.equal(next,px+.125);
    for(const [sx,sz,r] of solids) assert.ok(Math.hypot(sx-px,sz-z)>r+.81);
  }
  for(const [px,pz,r,h] of solids){
    assert.ok(r>0 && h>0 && Number.isFinite(h));
    assert.equal(waterSurfaceAt(px,pz),null);
  }
  for(const child of root.children){
    const a=child.geometry.attributes.position;
    for(let i=0;i<a.count;i++) assert.ok(Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i)));
  }
});

test("birds leave the wall on approach, settle again and share one buffer",()=>{
  const {mesh,update}=jackdaws([4,3,7,5,4,5,4,5]);
  const position=mesh.geometry.attributes.position;
  update(1,70,0);
  assert.ok(position.getY(0)<5);
  update(2,15,0);
  update(6,13,0);
  assert.ok(position.getY(0)>12);
  update(34,90,0);
  assert.ok(position.getY(0)<5);
  update(35,90,1);
  assert.equal(mesh.visible,false);
  assert.equal(mesh.geometry.attributes.position,position);
});

test("supply cache needs feet at the opening, reloading skips the reveal",()=>{
  const {x,z}=cacheSite, y=height(x,z);
  assert.ok(canOpenCache(x-2,z,y,y));
  assert.equal(canOpenCache(x-3,z,y,y),false);
  assert.equal(canOpenCache(x,z,y+3,y),false);
  const {group,update}=makeCoffer(y,true);
  const lid=group.children.find(c=>c.isGroup);
  assert.ok(lid.rotation.x<-1.5);
  update(.001,5,true,false);
  assert.ok(lid.rotation.x<-1.5);
  update(1,140,true,false);
  assert.equal(group.visible,false);
});
