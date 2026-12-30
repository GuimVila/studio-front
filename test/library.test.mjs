import test from "node:test";
import assert from "node:assert/strict";
import { libraryBooks, shelfVolumes } from "../app/lib/game/homestead.ts";

test("the 244 issues fit without losing a find or binding the newest one",()=>{
  for (let n=0;n<=400;n++) {
    const colors=Array.from({length:n},(_,i)=>i%2?"#b14b32":"#1c5f70");
    const volumes=shelfVolumes(colors);
    assert.ok(volumes.length<=36);
    let next=0;
    for(const volume of volumes){
      assert.equal(volume.start,next);
      assert.equal(volume.color,colors[next]);
      next+=volume.count;
    }
    assert.equal(next,n);
    if(n) assert.equal(volumes.at(-1).count,1);
  }
});
test("a full shelf stays between the timber uprights and rests on the board surfaces",()=>{
  const mesh=libraryBooks(Array(244).fill("#6fb27a"));
  const p=mesh.geometry.attributes.position;
  const levels=[[.172,.533],[.597,.981],[1.045,1.448]];
  const touching=[false,false,false];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    assert.ok(Math.abs(x)<.7015 && z>-.172 && z<.22);
    const row=levels.findIndex(([lo,hi])=>y>=lo-1e-6&&y<hi);
    assert.notEqual(row,-1);
    if(Math.abs(y-levels[row][0])<1e-6)touching[row]=true;
  }
  assert.ok(touching.every(Boolean));
  assert.equal(mesh.material,mesh.userData.real);
  assert.equal(mesh.children.length,0);
  assert.ok(mesh.geometry.index.count<60000);
});
