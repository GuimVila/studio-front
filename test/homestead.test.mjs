import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { fitRoom, boxesOverlap, roomArm } from "../app/lib/game/placement.ts";
import { makeBed, cabinBase, CABIN_FLOOR } from "../app/lib/game/homestead.ts";

const materials = {
  planks: new T.MeshStandardMaterial(),
  rock: new T.MeshStandardMaterial(),
  masonry: new T.MeshStandardMaterial(),
};
test("rotated bed fits every corner without crossing a rotated wall", () => {
  const size = { w: 6.75, d: 8.1 };
  for (const rot of [0, 0.9, -1.7])
    for (const turn of [0, Math.PI / 2, 0.27]) {
      const room = { x: 22, z: -18, rot },
        half = [0.898, 1.346];
      for (const x of [-30, 70])
        for (const z of [-55, 65]) {
          const target = { x, z, rot: rot + turn };
          const fit = fitRoom(room, size, target, half, true);
          assert.ok(fit.held);
          const again = fitRoom(room, size, { ...fit, rot: target.rot }, half, false);
          assert.ok(Math.hypot(fit.x - again.x, fit.z - again.z) < 1e-8);
          for (const a of [-half[0], half[0]])
            for (const b of [-half[1], half[1]]) {
              assert.ok(Math.abs(fit.lx + a * Math.cos(turn) + b * Math.sin(turn)) < size.w / 2 - 0.3);
              assert.ok(Math.abs(fit.lz + b * Math.cos(turn) - a * Math.sin(turn)) < size.d / 2 - 0.3);
            }
        }
    }
});
test("a bench fits next to the bed, but not through it", () => {
  const overlap = (x) => boxesOverlap(0, 0, 0, [0.9, 1.35], x, 0, Math.PI / 2, [0.95, 0.2], 0.016);
  assert.equal(overlap(1.13), false);
  assert.equal(overlap(0.97), true);
});
test("six foundation stages support the floor and a three-draw bed with a sculpted pillow", () => {
  const stages = cabinBase(materials, 6.75, 8.1);
  assert.equal(stages.length, 6);
  for (const s of stages) assert.ok(new T.Box3().setFromObject(s).min.y < -1);
  const boards = stages.at(-1).children.at(-1);
  const pos = boards.geometry.getAttribute("position");
  let top = -Infinity;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 2) top = Math.max(top, pos.getY(i));
  assert.ok(Math.abs(top - CABIN_FLOOR) < 1e-5);
  const { frame, bedding } = makeBed(materials);
  assert.ok(Math.abs(new T.Box3().setFromObject(frame).min.y) < 0.001);
  assert.equal(bedding.children.length, 2);
  const linen = bedding.children[0].geometry.getAttribute("position");
  const heights = new Set();
  for (let i = 0; i < linen.count; i++) if (linen.getY(i) > 0.77) heights.add(linen.getY(i).toFixed(3));
  assert.ok(heights.size > 40);
});

test("bringing a new local weave home changes the cover without changing the model or the guest blanket", async () => {
  const { travelCover } = await import("../app/lib/game/homestead.ts");
  const { textiles } = await import("../app/lib/game/weaves.ts");
  const quilt = travelCover();
  const original = quilt([]);
  const first = quilt([textiles.fonaments]);
  const data = first.map.image.data.slice();
  assert.notEqual(first, original);
  const second = quilt([textiles.fonaments, textiles.mescla]);
  assert.equal(first, second);
  assert.notDeepEqual(data, second.map.image.data);
  const version = second.map.version;
  assert.equal(quilt([textiles.fonaments, textiles.mescla]).map.version, version);
  assert.equal(makeBed(materials).bedding.getObjectByName("Woven blanket").material, original);
});

test("roof panels remain one build stage with no individual shingle draws", async () => {
  const { roofPanel, countryFurniture } = await import("../app/lib/game/homestead.ts");
  for (const id of ["table", "bench", "shelf"]) {
    const piece = countryFurniture(materials, id);
    assert.ok(piece.isMesh);
    assert.ok(Math.abs(new T.Box3().setFromObject(piece).min.y) < 0.001);
  }
  for (const tiled of [false, true]) {
    const roof = roofPanel({ ...materials, roof: new T.MeshStandardMaterial() }, 1, 5, 4.7, 0.58, 1.1, 2.275, tiled);
    let draws = 0;
    roof.traverse((o) => {
      if (o.isMesh) draws++;
    });
    assert.equal(draws, tiled ? 2 : 1);
    assert.ok(roof.userData.roof);
  }
});

test("the rotated cabin reaches downhill soil with matching visible and walkable steps", async () => {
  const { fitEntrance, treadHeight, stairEnd, STEP_RISE } = await import("../app/lib/game/homestead.ts");
  const home = new T.Group();
  home.add(...cabinBase(materials, 6.75, 8.1));
  const mesh = home.getObjectByName("Entrance treads");
  const flat = mesh.geometry;
  home.position.set(13, 2.02, 39);
  home.rotation.y = Math.PI / 2;
  const soil = (x) => 2 - (x - 13) * .1;
  const n = fitEntrance(home, soil);
  assert.ok(n > 3 && n < 15);
  assert.notEqual(mesh.geometry, flat);
  const end = stairEnd(n);
  const last = treadHeight(0, end, n);
  assert.ok(2.02 + last - soil(13 + end) <= .205);
  assert.equal(treadHeight(0, end + .02, n), null);
  assert.equal(treadHeight(1.6, end, n), null);
  mesh.geometry.computeBoundingBox();
  assert.ok(Math.abs(mesh.geometry.boundingBox.max.z - end) < .001);
  for (let j = 1; j <= n; j++) {
    assert.ok(Math.abs(treadHeight(0, stairEnd(j) - .01, n) - (CABIN_FLOOR - (j-1)*STEP_RISE)) < 1e-5);
  }
  assert.equal(fitEntrance(home, () => 2), 3);
  assert.equal(mesh.geometry, flat);
});

test("room camera lifts over the near wall, including in rotated and oblique views", () => {
  const size = { w: 10, d: 8 };
  for (const rot of [0, Math.PI / 2, -.82]) {
    const room = { x: 17, z: -11, rot };
    const arm = (x, z, angle) => roomArm(room, size,
      room.x + x * Math.cos(rot) + z * Math.sin(rot),
      room.z - x * Math.sin(rot) + z * Math.cos(rot), rot + angle);
    assert.equal(arm(0, 0, 0), 1);
    assert.equal(arm(0, 3.5, 0), .3);
    assert.equal(arm(0, 3.5, Math.PI), 1);
    assert.equal(arm(-4.6, 0, -Math.PI / 2), .3);
    const reach = arm(0, 2, 0);
    assert.ok(reach > .5 && reach < .6);
    assert.ok(arm(0, 2, Math.PI / 4) > reach);
    assert.ok(arm(4, 2, Math.PI / 4) < reach);
  }
});

test("a downhill entrance has no high last ledge, overlaps its clearing and stays inside its original plot", async () => {
  const { fitEntrance, treadHeight, stairEnd, STEP_RISE, TOP_EDGE } = await import("../app/lib/game/homestead.ts");
  const home = new T.Group();
  home.add(...cabinBase(materials, 6.75, 8.1));
  const mesh = home.getObjectByName("Entrance treads");
  const x = -85.77, z = 138.09, y = 16;
  home.position.set(x,y,z);
  for (const rot of [0, Math.PI/2, -1.27, Math.PI]) {
    const s = Math.sin(rot), c = Math.cos(rot);
    home.rotation.y = rot;
    const soil = (a,b) => y - .72 - .177 * ((a-x)*s + (b-z)*c);
    const n = fitEntrance(home, soil);
    const end = stairEnd(n);
    const lift = y + treadHeight(0,end,n) - soil(x + end*s,z + end*c);
    assert.ok(lift <= .205, "last step " + lift + " m above ground");
    assert.ok(n > 15 && end < 9.68 && !home.userData.entryGap);
    mesh.geometry.computeBoundingBox();
    assert.ok(Math.abs(mesh.geometry.boundingBox.max.z - end) < .001);
    for(let i = 1; i < n; i++) {
      const centre = TOP_EDGE + (i - .5) * (end - TOP_EDGE) / (n - 1);
      const top = CABIN_FLOOR - i * STEP_RISE;
      assert.ok(Math.abs(treadHeight(0,centre,n) - top) < .0001);
      const ray = new T.Raycaster(new T.Vector3(0,3,centre),new T.Vector3(0,-1,0));
      const hit = ray.intersectObject(mesh,false)[0];
      assert.ok(hit && Math.abs(hit.point.y-top)<.0001);
    }
    assert.equal(treadHeight(0,end+.01,n), null);
  }
  fitEntrance(home, () => y-5);
  assert.ok(home.userData.entryGap);
  fitEntrance(home, () => y-.02);
  assert.equal(home.userData.entryGap,false);
});

test("stairs reserve space in front of the actual door and never behind it", async () => {
  const { stairArea, stairEnd } = await import("../app/lib/game/homestead.ts");
  const { cleared } = await import("../app/lib/game/plantPatches.ts");
  const x=-85.77,z=138.09;
  for(const rot of [0, Math.PI/2, -1.27, Math.PI]) {
    const s=Math.sin(rot), c=Math.cos(rot);
    const crosses=(u,v,n) => cleared(x+v*s+u*c,z+v*c-u*s,[stairArea(x,z,rot,n)],0);
    for (const n of [3,9,15,19]) {
      assert.ok(crosses(1.38,stairEnd(n),n));
      assert.ok(!crosses(0,stairEnd(n)+.2,n));
      assert.ok(!crosses(0,-stairEnd(n),n));
      assert.ok(!crosses(1.7,5,n));
    }
    assert.ok(crosses(-1.25,8.8,15));
    assert.ok(!crosses(-1.25,8.8,3));
  }
});

test("the plot camera sections foreground trees, keeping the trunk and leaving the walking model intact", async t => {
  const { abovePlot, trunkSection } = await import("../app/lib/game/trunkSection.ts");
  const { treeModel } = await import("../app/lib/game/treeModel.ts");
  t.mock.method(T.TextureLoader.prototype,"load",()=>new T.Texture());
  const { Tree } = await import("@dgreenheck/ez-tree");
  for (const species of ["holmOak", "fir", "beech"]) for (const variant of [0,1]) {
    const tree = treeModel(Tree,species,variant,"winter");
    const scale = ({holmOak:6,fir:11,beech:9})[species] / new T.Box3().setFromObject(tree).getSize(new T.Vector3()).y;
    const geo = tree.branchesMesh.geometry;
    const before = geo.attributes.position.array.slice();
    const cut = trunkSection(geo,scale,tree.options.branch.sections[0]);
    assert.deepEqual(geo.attributes.position.array,before);
    assert.ok(cut.index.array.every(i=>i<cut.attributes.position.count));
    assert.ok(cut.index.count < geo.index.count/5);
    cut.computeBoundingBox();
    const height = cut.boundingBox.max.y * scale;
    assert.ok(height > .6 && height < 2.6, species + " " + height);
    const mesh = new T.Mesh(cut,new T.MeshBasicMaterial());
    const centre = cut.boundingBox.getCenter(new T.Vector3());
    const ray = new T.Raycaster(centre.setY(4/scale),new T.Vector3(0,-1,0));
    assert.ok(ray.intersectObject(mesh).length,"closed stem");
  }
  for(const a of [-1.23,0,Math.PI/2,Math.PI]){
    const s = Math.sin(a), c = Math.cos(a);
    assert.ok(abovePlot(s*11,c*11,s,c,5.5));
    assert.ok(!abovePlot(-s*11,-c*11,s,c,5.5));
    assert.ok(!abovePlot(c*10,-s*10,s,c,5.5));
  }
});

test("the first saved cabin loaded cannot impose its staircase depth on future builds", async () => {
  const { cabinHalf, fitEntrance, entranceProfile } = await import("../app/lib/game/homestead.ts");
  const home = new T.Group();
  home.add(...cabinBase(materials, 6.75, 8.1));
  home.position.set(33,8,7);
  home.rotation.y = 1.53;
  const before = cabinHalf(home);
  assert.ok(before[0]>3.2 && before[1]>4 && before[1]<4.8);
  const height = x => 7.24 - (x-33)*.17;
  const test = entranceProfile(33,8,7,1.53,height);
  assert.ok(test.treads>15 && !test.entryGap);
  assert.equal(fitEntrance(home,height),test.treads);
  assert.deepEqual(cabinHalf(home),before);
  assert.deepEqual(home.position.toArray(),[33,8,7]);
  assert.equal(home.rotation.y,1.53);
});

test("plot suggestions are bounded, start at the requested pose and scan along the river on either bank", async () => {
  const { plotCandidates } = await import("../app/lib/game/placement.ts");
  for (const rot of [0,Math.PI/2,-1.23]) {
    const goal = Object.freeze({ x:61, z:-159, rot });
    const land = Array.from(plotCandidates(goal,false));
    assert.deepEqual(land[0],goal);
    assert.ok(land.length < 1500);
    let last = 0;
    for(const trial of land) {
      const d = Math.hypot(trial.x-goal.x,trial.z-goal.z);
      assert.ok(d>=last-1e-6 && d<=6.0001);
      assert.ok(Math.abs(Math.sin(2*(trial.rot-rot)))<1e-6);
      if (d>last+.01) assert.equal(trial.rot,rot);
      last = d;
    }
    const river = [...plotCandidates(goal,true)];
    assert.equal(river.length,64);
    for(const [i,t] of river.entries()) {
      assert.equal(t.rot,rot);
      const x=t.x-goal.x,z=t.z-goal.z;
      const along=x*Math.sin(rot)+z*Math.cos(rot);
      assert.ok(Math.abs(x*Math.cos(rot)-z*Math.sin(rot)) < 1e-6);
      assert.ok(Math.abs(along - (i%2 ? 1 : -1)*(Math.floor(i/2)+1)*.25) < 1e-6);
    }
  }
});

test("the cutaway opens progressively on the steps, never behind the house", async()=>{
  const {doorwayMix}=await import("../app/lib/game/placement.ts");
  for (const rot of [0,1.2,-2.62]) for(const size of [{w:6.75,d:8.1},{w:9.45,d:10.8}]) {
    const room={x:22,z:7,rot};
    const mix=(u,v)=>doorwayMix(room,size,room.x+u*Math.cos(rot)+v*Math.sin(rot),room.z-u*Math.sin(rot)+v*Math.cos(rot));
    let last=0;
    for(let i=30;i>=-10;i--){
      const m=mix(0,size.d/2+i/10);
      assert.ok(m>=last && m-last<.07);
      last=m;
    }
    assert.equal(last,1);
    assert.equal(mix(0,-size.d/2-.2),0);
    assert.equal(mix(2,size.d/2+.1),0);
    assert.equal(mix(size.w/2+.07,0),0);
  }
});
