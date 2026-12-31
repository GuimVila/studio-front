import test from "node:test";
import assert from "node:assert/strict";
import { classic, textiles, fabric, weaveWidth, weaveHeight } from "../app/lib/game/weaves.ts";
import { createJiti } from "jiti";
const { arrive, excursions, explored } = await createJiti(import.meta.url).import("../app/lib/game/excursions.ts");

test("one distinct knitted chart per excursion, including older visits and no compulsory order",()=>{
  const charts = new Set(), ids = new Set();
  const saved = explored(["unknown",...excursions.slice(1).map(t=>t.zone)]);
  assert.equal(saved.size,7);
  for (const t of excursions) {
    const design = fabric(t.zone);
    assert.equal(design,textiles[t.zone]);
    assert.ok(!ids.has(design.id));
    ids.add(design.id);
    assert.equal(design.rows.length,weaveHeight);
    assert.ok(design.rows.every(row=>row.length===weaveWidth && /^[0123]+$/.test(row)));
    assert.ok(design.sample.startsWith("data:image/svg+xml,"));
    assert.match(decodeURIComponent(design.sample),/<svg /);
    charts.add(design.rows.join("/"));
    if(saved.has(t.zone)) assert.equal(arrive(saved,t.x,t.z),undefined);
    else assert.equal(arrive(saved,t.x,t.z),t);
  }
  assert.equal(charts.size,8);
  assert.equal(fabric(),classic);
  assert.equal(fabric("unavailable"),classic);
  assert.equal(fabric("constructor"),classic);
});

test("the turntable fits in the visible area above or beside the controls",async()=>{
  const {fittingFrame}=await import("../app/lib/game/fittingRoom.ts");
  for (const [w,h,panel] of [[390,844,{left:0,top:312,width:390}],[1440,900,{left:1037,top:46,width:387}],[815,365,{left:421,top:12,width:374}]]){
    const v=fittingFrame(w,h,panel);
    assert.ok(v.x>1.6*v.scale && v.y>1.68*v.scale);
    assert.ok(panel.left ? v.x+1.6*v.scale<panel.left : v.y+1.68*v.scale<panel.top);
  }
});
