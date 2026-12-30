import test from "node:test";
import assert from "node:assert/strict";
import { placementMarks, grabStructure, suggestFurniture, entryBlocked, boxesOverlap, fitRoom } from "../app/lib/game/placement.ts";

const size = {w:6.75,d:8.1};

test("a bench fits a furnished cabin even when all eight initial positions are taken", () => {
  for (const rot of [0,.82,-1.7]) {
    const room = {x:-102.54,z:247.2,rot};
    const c = Math.cos(rot), s = Math.sin(rot);
    const item = (x,z,half) => ({x:room.x+c*x+s*z,z:room.z-s*x+c*z,rot,half});
    const half = [.95,.22];
    const objects = [item(0,0,[1.075,.653])];
    for (const u of [-2,0,2]) objects.push(item(u,-3.3,[.805,.235]));
    for (const x of [-2.05,2.05]) for (const z of [0,3.2]) objects.push(item(x,z,half));
    for (const goal of [room,item(0,3.2,half)]) {
      const spot = suggestFurniture(room,size,goal,half,objects);
      assert.ok(spot);
      const fit = fitRoom(room,size,spot,half,false);
      assert.ok(Math.hypot(spot.x-fit.x,spot.z-fit.z)<.001);
      assert.equal(entryBlocked(size.d,fit.lx,fit.lz,spot.rot-rot,half),false);
      for (const o of objects)
        assert.equal(boxesOverlap(spot.x,spot.z,spot.rot,half,o.x,o.z,o.rot,o.half,.016),false);
    }
  }
});

test("suggestions leave valid coordinates alone and never force a placement in a full room", () => {
  const room = {x:0,z:0,rot:0};
  const goal = {x:1.75,z:1.3,rot:Math.PI/4};
  assert.deepEqual(suggestFurniture(room,size,goal,[.7,.3],[]),goal);
  assert.equal(suggestFurniture(room,size,goal,[.7,.3],[{...room,half:[3.36,4]}]),null);
  assert.equal(suggestFurniture(room,size,goal,[5,6],[]),null);
});

test("a quarter turn is suggested only when the current orientation will not fit", () => {
  const room = {x:0,z:0,rot:0};
  const objects = [-1.7,1.7].map(x=>({...room,x,half:[1.2,3.99]}));
  const result = suggestFurniture(room,size,room,[.95,.22],objects);
  assert.deepEqual(result,{...room,rot:Math.PI/2});
});

test("an exterior grab keeps the original off-centre contact and comes back without drift", () => {
  const centre = {x:-106, z:239.1};
  const source = {x:0, y:-.6, z:-.8};
  const drag = grabStructure(centre, source, 10);
  // A reused ray and a moving preview should not change the original grip.
  source.y = -.8;
  centre.z = 230;
  const start = {x:0, y:-.6, z:-.8};
  const player = {x:-106, z:246};
  assert.deepEqual(drag(start, player, 14), {x:-106, z:239.1});
  assert.deepEqual(drag({x:.6, y:-.8, z:0}, player, 14), {x:-101.5, z:247.1});
  assert.deepEqual(drag(start, player, 14), {x:-106, z:239.1});
});

test("roof drags remain continuous across the horizon and bounded by the placement radius", () => {
  for (const sign of [-1,1]) {
    const drag = grabStructure({x:4,z:3}, {x:sign,y:0,z:0}, 12);
    const down = drag({x:sign, y:-.001, z:0}, {x:0,z:0}, 9);
    const up = drag({x:sign, y:.001, z:0}, {x:0,z:0}, 9);
    assert.ok(sign*(up.x-down.x)>0);
    assert.ok(Math.abs(up.x-down.x)<.1);
    const far = drag({x:sign*.8,y:.6,z:0}, {x:0,z:0}, 9);
    assert.ok(Math.abs(Math.hypot(far.x,far.z)-9)<1e-8);
    assert.deepEqual(drag({x:sign,y:0,z:0}, {x:0,z:0}, 9), {x:4,z:3});
  }
});

test("the ground marks enclose four wall corners and point into the actual door after rotating", () => {
  const marks = placementMarks(true);
  for (const x of [-1,1]) for (const z of [-1,1]) {
    assert.ok(marks.some((v,i)=>i%3===0 && v===x && marks[i+2]===z));
  }
  const [a,,bottom,b,,other,tip,,front] = marks.slice(-9);
  assert.equal(tip,0);
  assert.equal(a,-b);
  assert.equal(bottom,other);
  assert.ok(front>1 && front<bottom);
  for (const rot of [0,Math.PI/2,Math.PI,-Math.PI/2]) {
    const towardDoor = [Math.sin(rot)*(front-bottom), Math.cos(rot)*(front-bottom)];
    const outward = [Math.sin(rot),Math.cos(rot)];
    assert.ok(towardDoor[0]*outward[0]+towardDoor[1]*outward[1]<0);
  }
  assert.deepEqual(placementMarks(false).slice(-9),[-.16,0,1, .16,0,1, 0,0,1.27]);
});
