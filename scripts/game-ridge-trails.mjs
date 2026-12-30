// Dev only. From studio-front run node scripts/game-ridge-trails.mjs 3183 /tmp/lookout
import { createRequire } from "node:module";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const { chromium }=createRequire(import.meta.url)("playwright");
const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {lookoutRoutes,worldPaths}=await loader.import("../app/lib/game/world3d.ts");
const routes=lookoutRoutes();
const tag=process.argv[3];
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  page.setDefaultTimeout(150000);
  await page.addInitScript(()=>localStorage.setItem("game-graphics","high"));
  await page.goto("http://127.0.0.1:"+(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(()=>window.__game.forest()?.group.visible);
  const shot=async n=>{if(tag) await page.screenshot({path:tag+"-"+n+".jpg",quality:90})};
  // Place the player at the crossroads once. Walk both ways, steering
  // with the camera. Never jump, climb, or bypass a blocked segment.
  const failed=[];
  async function reset(){
    await page.evaluate(()=>{
      const g=window.__game;
      g.sky(14);g.hour(14);g.cam(0,.15,6);
      Object.assign(g.player,{x:-280,z:-40,y:g.heightAt(-280,-40),vy:0,grounded:true});
    });
    await page.waitForTimeout(1400);
  }
  await reset();
  await shot("start");
  const crossing=worldPaths().find(path=>path.track && path.points[0].x===-280 &&
    path.points[0].y===-40 && path.points[1].x>-280);
  for (const id of ["crossing",8,4,7,1,3,2,0,9,6,5]) {
    const path=id==="crossing" ? crossing.points.slice(0,44) : routes.get("disseny-de-so/"+id);
    const points=path.map(p=>[p.x,p.y]);
    for (const back of [false,true]) {
      if(back) points.reverse();
      // Reproduce a boar standing broadside across the final descent.
      // Set up the animal once and let the normal movement loop handle it.
      if(back && id===8) await page.evaluate(()=>{
        const f=window.__game.fauna.find(f=>f.a.species==="boar"&&!f.pet);
        window.testBoar=f;
        Object.assign(f,{x:-277.15,z:-37.15,house:[-277.15,-37.15],obj:[-277.15,-37.15],radius:0});
        f.a.group.rotation.y=3*Math.PI/4;
      });
      const label=id+(back?"-back":"-up");
      const heading=Math.atan2(points[0][0]-points[1][0],points[0][1]-points[1][1]);
      await page.evaluate(a=>{window.__game.cam(a,.13,6);window.__game.hour(14)},heading);
      await page.waitForTimeout(320);
      await page.keyboard.down("w");
      let result;
      try {
        result=await page.evaluate(async path=>{
          const g=window.__game,q=g.player;
          let i=1,best=Infinity,count=0,wet=0,closest=Infinity;
          for(let t=0;t<1800;t++){
            const [u,v]=path[i];
            const d=Math.hypot(u-q.x,v-q.z);
            if(d<(i===path.length-1 ? .35 : .72)){
              i++;best=Infinity;count=0;
              if(i===path.length)break;
              continue;
            }
            if(d<best-.03){best=d;count=0}
            else if(++count>90)break;
            const boar=window.testBoar;
            if(boar)closest=Math.min(closest,Math.hypot(q.x-boar.x,q.z-boar.z));
            if(g.waterSurfaceAt(q.x,q.z)!==null) wet++;
            g.cam(Math.atan2(q.x-u,q.z-v),.13,6);
            await new Promise(requestAnimationFrame);
          }
          return {i,closest,x:q.x,y:q.y,z:q.z,total:path.length,wet,error:g.gl().getContext().getError()};
        },points);
      } finally {await page.keyboard.up("w")}
      console.log(label,JSON.stringify(result));
      assert.equal(result.error,0);
      if(result.i!==points.length) {
        failed.push(label);
        await shot("blocked-"+label);
        await reset();
        break;
      }
      assert.equal(result.wet>0, id===1, label);
      if(back && id===8){
        assert.ok(result.closest>=1.24 && result.closest<1.28);
        await shot("pass");
        await page.evaluate(()=>{delete window.testBoar});
      }
      if(!back){
        await page.evaluate(()=>window.__game.cam(0,-.08,7));
        await page.waitForTimeout(580);
        await shot(label);
      }
    }
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failed,[]);
} finally {await browser.close()}
