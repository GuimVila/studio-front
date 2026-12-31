import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import * as T from "three";
import {
  CABIN_HOME, STONE_HOME, homeGround, supportedHome, underpinHome, homeContact,
  fitEntrance, entranceProfile, stairArea, stairEnd, treadHeight, cabinHalf, STEP_RISE,
} from "../app/lib/game/homestead.ts";

const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { buildStructure, defaultBuildMaterials } = await loader.import("../app/lib/game/building.ts");
const { heightAt } = await loader.import("../app/lib/game/world3d.ts");
const close = (x, y) => assert.ok(Math.abs(x-y) < 1e-5, [x, y].join(" != "));

test("the rotated footing checks the full downhill side but ignores a hill outside it", () => {
  const x = 21, z = 378, rot = 3*Math.PI/8;
  const ground = homeGround(CABIN_HOME, x, z, rot, heightAt);
  close(ground.y, 12.57064766);
  assert.ok(ground.drop > 3.1);
  assert.equal(supportedHome(CABIN_HOME, ground), false);
  assert.equal(supportedHome(CABIN_HOME, homeGround(CABIN_HOME, 74, 47, Math.PI/8, heightAt)), true);
  // One pointed dip on the front, between adjacent samples of the old floor grid.
  const dip = (x,z) => -Math.max(0, 3 - Math.hypot(x-.8,z-4.25)*4);
  assert.equal(supportedHome(CABIN_HOME, homeGround(CABIN_HOME, 0,0,0,dip)), false);
  assert.equal(supportedHome(CABIN_HOME, homeGround(CABIN_HOME, 0,0,Math.PI/2,dip)), true);
});

test("saved plinths can be underpinned and moved back onto level soil without moving the sill", () => {
  for (const [id, plan, n] of [["cabin", CABIN_HOME, 6], ["house", STONE_HOME, 4]]) {
    const model = buildStructure(id, defaultBuildMaterials());
    const pieces = [];
    model.group.traverse(o => { if (o.name === "Buried footing") pieces.push(o); });
    assert.equal(pieces.length, n);
    const top = pieces.map(o => new T.Box3().setFromObject(o).max.y);
    const depth = 3.24;
    for (const drop of [depth, depth, .15]) {
      underpinHome(model.group, plan, drop);
      for (const [i, mesh] of pieces.entries()) {
        const bounds = new T.Box3().setFromObject(mesh);
        close(bounds.max.y, top[i]);
        close(bounds.min.y, -Math.max(drop+.1,plan.depth));
      }
    }
    model.dispose();
  }
});

test("the stone doorstep reaches the rendered floor, extends over the slope and keeps its original build stage", () => {
  const model = buildStructure("house", defaultBuildMaterials());
  const home = model.group, plan = STONE_HOME;
  const steps = home.getObjectByName("Entrance treads");
  assert.equal(steps.parent, model.pieces[plan.stairStage-1].obj);
  assert.equal(model.pieces.length, 35);
  const x = 64, z = 270, rot = Math.PI/2;
  const ground = homeGround(plan, x,z,rot,heightAt);
  assert.ok(supportedHome(plan, ground));
  const footprint = cabinHalf(home);
  home.position.set(x, ground.y, z);
  home.rotation.y = rot;
  const count = fitEntrance(home, heightAt, plan);
  assert.equal(count, 11);
  assert.deepEqual(entranceProfile(x, ground.y, z, rot, heightAt, plan), {treads:count,entryGap:false});
  assert.deepEqual(cabinHalf(home).map(v=>v.toFixed(5)), footprint.map(v=>v.toFixed(5)));
  const end = stairEnd(count, plan);
  const [cx,cz,,halfW,halfD] = stairArea(x,z,rot,count,plan);
  close(cz,z);
  assert.ok(cx + halfD >= x + end && halfW >= 1.4);
  assert.ok(ground.y + treadHeight(0,end,count,plan) - heightAt(x+end,z) <= .205);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0,-1,0));
  for (let i=0; i<count; i++) {
    const v = i ? plan.edge + (i-.5)*(end-plan.edge)/(count-1) : plan.edge - .12;
    ray.ray.origin.set(x+v,ground.y+1,z);
    const top = ray.intersectObject(steps)[0].point.y;
    close(top, ground.y + treadHeight(0,v,count,plan));
    close(top, ground.y + plan.floor - i*STEP_RISE);
  }
  assert.equal(fitEntrance(home, () => ground.y-.02, plan), 1);
  close(treadHeight(0,plan.edge,1,plan), plan.floor);
  model.dispose();
});

test("tall walls and stair sides stop a walker without obstructing the next tread or sliding parallel", () => {
  for (const home of [CABIN_HOME, STONE_HOME]) for (const rot of [0, Math.PI/2, -1.183]) {
    const site = {x: 17, z: 42, rot}, base = 6;
    const c = Math.cos(rot), s = Math.sin(rot);
    const at = (u,v) => [site.x + c*u + s*v, site.z - s*u + c*v];
    const hit = (u,v,nextU,nextV,lift,stage=home.floorStage) => {
      const [x,z] = at(u,v);
      return homeContact(home,stage,11,site,base,{x,z,y:base+lift},...at(nextU,nextV),.63);
    };
    const front = home.d/2 + home.lipZ + .63;
    const slide = hit(3,front+.04,3.09,front-.05,-1.45);
    const expected = at(3.09, front);
    close(slide[0],expected[0]);
    close(slide[1],expected[1]);
    assert.equal(hit(3,front+.04,3.09,front-.05,home.floor),null);
    assert.equal(hit(3,front+.04,3.09,front-.05,-1.45,0),null);
    assert.ok(hit(2,home.edge,1.8,home.edge,-1.3));
    assert.equal(hit(2,home.edge,1.8,home.edge,home.floor),null);
    for(let i=1;i<=10;i++) {
      const v = stairEnd(i,home);
      assert.equal(hit(0,v+.05,0,v-.05,home.floor-i*STEP_RISE),null);
    }
  }
});

test("the three finished roofs cut away independently, reuse the fade and release only their copies", async () => {
  const { roofCutaway,showPieces }=await loader.import("../app/lib/game/building.ts");
  for (const id of ["cabin","tileCabin","house"]) {
    const home=buildStructure(id,defaultBuildMaterials());
    showPieces(home,home.pieces.length,"site");
    const roof=roofCutaway(home);
    const roots=home.pieces.filter(p=>p.obj.userData.roof).map(p=>p.obj);
    const meshes=[];
    for (const root of roots) root.traverse(o=>{ if(o.isMesh) meshes.push(o); });
    assert.ok(meshes.length>0,id);
    const mesh=meshes[0], solid=mesh.material;
    let disposed=0;
    solid.addEventListener("dispose",()=>disposed++);
    roof.set(.28);
    const copy=mesh.material;
    assert.notEqual(copy,solid);
    assert.ok(copy.transparent);
    close(copy.opacity,solid.opacity*.72);
    assert.equal(copy.depthWrite,false);
    roof.set(1);
    assert.ok(roots.every(o=>!o.visible));
    roof.set(.7);
    assert.equal(mesh.material,copy);
    close(copy.opacity,solid.opacity*.3);
    roof.set(0);
    assert.ok(roots.every(o=>o.visible));
    assert.equal(mesh.material,solid);
    roof.set(.2);
    assert.equal(mesh.material,copy);
    let freed=0;
    copy.addEventListener("dispose",()=>freed++);
    roof.dispose();
    assert.equal(freed,1);
    assert.equal(disposed,0);
    assert.equal(mesh.material,solid);
    home.dispose();
  }
});
