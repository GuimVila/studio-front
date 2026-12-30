import test from "node:test";
import assert from "node:assert/strict";
import { passingSpot } from "../app/lib/game/animalSpace.ts";

test("the nearer shoulder clears even a mounted traveller and a broadside boar",()=>{
  for (const [dx,dz] of [[.1,0],[0,-.2],[-.04,-.04]]) {
    for(const sign of [-1,1]){
      const [x,z]=passingSpot(0,0,dx,dz,sign,()=>0,()=>true);
      assert.ok(sign*(x*dz-z*dx)/Math.hypot(dx,dz)>2.35);
      assert.ok(x*dx+z*dz>=0);
    }
  }
});

test("a boar can use the other shoulder but never cuts through a wall or a cliff",()=>{
  const flat=()=>2;
  const [x,z]=passingSpot(0,0,0,1,1,flat,u=>u<.6||u>.9);
  assert.ok(x<0 && z>0);
  assert.equal(passingSpot(0,0,0,1,1,x=>Math.abs(x)>.6?-4:1,()=>true),null);
  assert.equal(passingSpot(0,0,0,1,1,flat,x=>Math.abs(x)<.9),null);
  assert.equal(passingSpot(0,0,0,0,0,flat,()=>true),null);
});
