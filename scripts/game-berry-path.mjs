// Dev only. node scripts/game-berry-path.mjs 3183 /tmp/berries
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless:true });
try {
  const page = await browser.newPage({ viewport: {width:1440,height:900} });
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  page.setDefaultTimeout(150000);
  await page.addInitScript(()=>localStorage.setItem("game-graphics","high"));
  // Reproduce a starting area without fruit. Skip only the random food
  // roll, keeping the real loading, placement, shading and rendering paths.
  let patched = false;
  await page.route("**/pages/resources/joc.vue*", async route=>{
    const response = await route.fetch(), js = await response.text();
    const body = js.replace("if (food) {","if (false && food) {");
    if (body !== js) patched = true;
    await route.fulfill({response,body});
  });
  await page.goto("http://127.0.0.1:"+(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
  assert.ok(patched);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(()=>window.__game.forest()?.group.visible);
  await page.evaluate(()=>{
    const g=window.__game;
    g.sky(14);g.hour(14);g.cam(-1.05,.68,10);
    Object.assign(g.player,{x:-258,z:-52.7,y:g.heightAt(-258,-52.7),grounded:true,vy:0});
  });
  await page.waitForTimeout(2000);
  const proof=await page.evaluate(()=>{
    const g=window.__game, gl=g.gl().getContext(), items=g.axe.pickups;
    const origin={x:g.player.x,z:g.player.z,dir:g.player.dir};
    const crops=["strawberryTree","blackberry","strawberry"];
    const first=items.filter(o=>crops.includes(o.kind)).length;
    const spawn=(kind,x,z)=>{
      const n=items.length;
      Object.assign(g.player,{x,z:z-1.2,dir:0});
      try {g.drop(kind)} finally {Object.assign(g.player,origin)}
      return items.length===n ? null : items.at(-1).m;
    };
    const stairs=crops.map(kind=>!!spawn(kind,-257.4,-53.1));
    const visible=new Set(), roots=[];
    const render=g.gl().renderBufferDirect, compile=gl.compileShader;
    let compiles=0, cropDraw=false;
    const parts=new Map();
    gl.compileShader=function(shader){
      if(cropDraw)compiles++;
      return compile.call(this,shader);
    };
    g.gl().renderBufferDirect=function(camera,scene,geometry,mat,obj,group){
      cropDraw=parts.has(obj);
      if(cropDraw && camera===g.camera())visible.add(parts.get(obj));
      try{return render.call(this,camera,scene,geometry,mat,obj,group)}
      finally{cropDraw=false}
    };
    try {
      for(const [i,[x,z]] of [[-257,-49],[-259.5,-55.5],[-257.5,-48.5]].entries()){
        const root=spawn(crops[i],x,z);
        roots.push(!!root);
        root?.traverse(o=>parts.set(o,i));
      }
      g.pp().render();
    } finally {
      gl.compileShader=compile;
      g.gl().renderBufferDirect=render;
    }
    return {first,stairs,roots,visible:visible.size,compiles,error:gl.getError(),lost:gl.isContextLost()};
  });
  console.log(proof);
  assert.deepEqual(proof,{first:0,stairs:[false,false,false],roots:[true,true,true],visible:3,compiles:0,error:0,lost:false});
  assert.deepEqual(errors,[]);
  if(process.argv[3])await page.screenshot({path:process.argv[3]+"-stairs.jpg",quality:93});
} finally { await browser.close() }
