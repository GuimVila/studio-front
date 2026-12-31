import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { findTrail, specialties } from "../app/lib/game/companions.ts";

const player = { x:0, z:0 }, pet = { x:0, z:-2 };
const flat = () => 1;
const branch = (z, extra = {}) => ({ kind:"branch", x:0, z, ...extra });

test("tracking goes around the player, stops beside a real find and never collects it", () => {
  for (const [species, { finds }] of Object.entries(specialties)) {
    const target = Object.freeze({ kind:finds[0], x:0, z:9 });
    const items = [target, {...target,z:15}, {...target,z:5,picked:true}, {...target,z:6,flies:.01},
      {...target,z:7,kind:"unknown"}, {...target,z:1}];
    const route = findTrail(species,.55,pet,player,items,flat);
    assert.equal(route.target,target);
    assert.ok(route.via);
    assert.ok(Math.abs(route.stop[0])>.8);
    assert.equal(route.stop[1],target.z);
    assert.equal(target.picked,undefined);
  }
});

test("avoid water, walls and sharp drops, including on the far side of the stop", () => {
  for (const blocked of [null, 8, -8]) {
    const ground = (x,z) => z>4 && z<5 ? blocked : 0;
    const other = branch(-11);
    assert.equal(findTrail("fox",.5,pet,player,[branch(8),other],ground).target,other);
  }
  assert.equal(findTrail("fox",.5,pet,player,[branch(8)], (x,z) => z===8 && Math.abs(x)<.3 ? null : 0),null);
  assert.equal(findTrail("fox",.5,pet,player,[branch(42)],flat),null);
  assert.equal(findTrail("fox",.5,{x:10,z:0},player,[branch(8)],flat),null);
  assert.equal(findTrail("goat",.5,pet,player,[branch(8)],flat),null);
});

test("a pen still builds in four independent stages, with an open gate and at most 12 draw calls", async () => {
  const loader = createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
  const { buildStructure, defaultBuildMaterials, showPieces } = await loader.import("../app/lib/game/building.ts");
  const structure = buildStructure("pen", defaultBuildMaterials());
  const { pieces } = structure;
  assert.equal(pieces.length,4);
  for (const [i,piece] of pieces.entries()) {
    assert.equal(piece.needs,"branch");
    assert.equal(piece.qty,4);
    assert.equal(piece.solid.length,4);
    showPieces(structure,i+1,"site");
    let meshes=0;
    piece.obj.traverse(o => {
      if (!o.isMesh) return;
      meshes++;
      assert.ok(o.castShadow && o.receiveShadow);
    });
    assert.ok(meshes>=1 && meshes<=3);
    assert.ok(piece.obj.visible);
  }
  const first = pieces[0].solid[0], last = pieces[3].solid.at(-1);
  assert.ok(first[2] < first[0] && last[0] > last[2]);
  assert.ok(last[2]-first[0] >= 1.9 && first[1] > 3 && last[3] > 3);
  structure.dispose();
});

test("each post follows its own elevation after rotating and moving the pen, without drift", async () => {
  const loader = createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
  const { buildStructure, defaultBuildMaterials, seatPen } = await loader.import("../app/lib/game/building.ts");
  const structure = buildStructure("pen", defaultBuildMaterials());
  const { group, pieces } = structure;
  const posts = pieces.flatMap(p=>p.solid.map(s=>s.slice(0,2)));
  posts.push(pieces.at(-1).solid.at(-1).slice(2));
  const coords = [];
  group.traverse(o=>{
    if (!o.isMesh) return;
    const pos = o.geometry.getAttribute("position");
    for (let i=0;i<pos.count;i++) {
      const dx=pos.getX(i), dz=pos.getZ(i);
      const d = ([x,z])=>(x-dx)**2+(z-dz)**2;
      coords.push({ pos,i,base:pos.getY(i),post:posts.reduce((a,b)=>d(a)<d(b)?a:b) });
    }
  });
  let calls=0;
  const height=(x,z)=>.16*x+.08*z+Math.sin(z)*.13;
  const sample=(x,z)=>{calls++;return height(x,z);};
  for (const [x,z,r] of [[5,7,.6],[-4,3,-2],[5,7,.6]]) {
    calls=0;
    seatPen(group,x,z,r,sample);
    seatPen(group,x,z,r,sample);
    assert.equal(calls,18);
    for(const {pos,i,base,post:[u,v]} of coords) {
      const ground=height(x+u*Math.cos(r)+v*Math.sin(r),z+v*Math.cos(r)-u*Math.sin(r));
      assert.ok(Math.abs(group.position.y+pos.getY(i)-ground-base)<1e-5);
    }
  }
  structure.dispose();
});
