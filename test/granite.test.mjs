import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as THREE from "three";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const { surfaceHeight,waterSurfaceAt,worldPaths }=await loader.import("../app/lib/game/world3d.ts");
const { makeTors,fracture }=await loader.import("../app/lib/game/granite.ts");
const {root,solids}=makeTors(surfaceHeight);
root.updateMatrixWorld(true);
const ray=new THREE.Raycaster();
const up=(x,z)=>{
  ray.set(new THREE.Vector3(x,surfaceHeight(x,z)+.1,z), new THREE.Vector3(0,1,0));
  return ray.intersectObject(root,true)[0]?.distance??Infinity;
};

test("the path from Edició and the view through the cleft clear each buttress",()=>{
  const trail=worldPaths().find(t=>t.points.at(-1).x===470 && t.points.at(-1).y===360);
  const pts=trail.points.slice(-88).map(p=>[p.x,p.y]);
  for(let i=-40;i<=40;i++) for(const u of [-2,0,2]) pts.push(fracture.point(u,i*.5));
  for (const [x,z] of pts) {
    for(const [ox,oz,r] of solids) assert.ok(Math.hypot(x-ox,z-oz)>r+.65,'solid overlaps the trail at '+[x,z]);
    assert.ok(up(x,z)>6,'low clearance at '+[x,z]);
    assert.equal(waterSurfaceAt(x,z),null);
  }
  for(const [u,v] of [[0,0],[1,1],[-1,-1]]) assert.ok(up(...fracture.point(u,v))<13);
  assert.equal(up(...fracture.point(0,-12)),Infinity);
});
test("the outcrop is a single textured batch with footprints in the local collision grid",()=>{
  const rock=root.children.find(m=>m.userData.kind==="outcrop");
  assert.ok(rock.geometry.index.count<70000);
  assert.equal(rock.geometry.attributes.position.count,rock.geometry.attributes.color.count);
  assert.ok(solids.every(([x,z,r,h])=>r+.6<4 && Number.isFinite(x+z+h)));
  assert.ok(solids.length<150);
});

test("the crag martins clear the wedged slab and lift into both turns",async()=>{
  const {cragMartins}=await loader.import("../app/lib/game/cragMartins.ts");
  const flock=cragMartins((u,v)=>surfaceHeight(...fracture.point(u,v))-root.position.y),point=new THREE.Vector3();
  const surface=flock.mesh.geometry.attributes.position;
  const rock=root.children.find(m=>m.userData.kind==="outcrop");
  const down=new THREE.Vector3(0,-1,0);
  let under=0;
  for(let i=0;i<124;i++){
    flock.update(i*.13,true,0);
    for(let k=0;k<11;k++) {
      point.fromBufferAttribute(surface,k*26);
      assert.ok(point.length()<36 && point.y>2);
      if(Math.abs(point.z)<4) under++;
      root.localToWorld(point);
      assert.ok(point.y>surfaceHeight(point.x,point.z)+1.55);
      if(k===0 || i%6===0){
        ray.set(point,down);
        assert.equal(ray.intersectObject(rock,false).length,0,"flight over a ledge");
      }
    }
  }
  assert.ok(under>95);
  flock.update(15,false,0);
  assert.equal(flock.mesh.visible,false);
  flock.update(16,true,.9);
  assert.equal(flock.mesh.visible,false);
});
