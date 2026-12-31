// Dev only. From studio-front run node scripts/game-ridge-companion.mjs 3183 /tmp/verge
import { createRequire } from "node:module";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const { chromium }=createRequire(import.meta.url)("playwright");
const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {worldPaths,pathDistance}=await loader.import("../app/lib/game/world3d.ts");
const tag=process.argv[3];
const mounted=process.argv.includes("--mounted");
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  page.setDefaultTimeout(150000);
  await page.addInitScript(()=>{
    localStorage.setItem("game-graphics","high");
    localStorage.setItem("game-survival-v1",JSON.stringify({pos:[-280,-40],pets:["roeDeer"],following:0}));
  });
  await page.goto("http://127.0.0.1:"+(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(()=>window.__game.forest()?.group.visible);
  const shot=async n=>{if(tag) await page.screenshot({path:tag+"-"+n+".jpg",quality:90})};
  await page.waitForFunction(()=>window.__game.pets.value.length===1);
  await page.evaluate(()=>{window.__game.sky(14);window.__game.hour(14)});
  await page.waitForFunction(()=>window.__game.axe.pickups.length===36);
  const stones=await page.evaluate(()=>window.__game.axe.pickups.filter(c=>c.kind==="stone").map(c=>{
    const mesh=c.m;
    mesh.geometry.computeBoundingBox();
    const {min,max}=mesh.geometry.boundingBox;
    return {x:c.x,z:c.z,ratio:(max.y-min.y)/(max.x-min.x)};
  }));
  assert.ok(stones.length);
  for(const stone of stones){
    const {x,z,ratio}=stone;
    assert.ok(ratio<.65,"hover must not round the stone");
    if (x>=-348 && x< -199 && z>=-110 && z<17) assert.ok(pathDistance(x,z)>=1.65);
  }
  console.log("initial stones",stones.length);
  if(mounted){
    await page.waitForFunction(()=>window.__game.canMount.value);
    await page.keyboard.press("r");
    await page.waitForFunction(()=>window.__game.pets.value[0].a.ride.on);
  }
  const failed=[];
  const crossing=worldPaths().find(path=>path.track && path.points[0].x===-280 &&
    path.points[0].y===-40 && path.points[1].x>-280);
  // Walk up and down along both verges with a companion, turning around
  // on the trail rather than resetting either character between attempts.
  for(const side of [1,-1]){
    const track=crossing.points.slice(0,44);
    const points=track.map((p,i)=>{
      const a=track[Math.max(0,i-1)], b=track[Math.min(track.length-1,i+1)];
      const dir=b.clone().sub(a).normalize();
      const off=side*Math.min(1.05,i*.25,(track.length-1-i)*.25);
      return [p.x+off*dir.y,p.y-off*dir.x];
    });
    for(const back of [false,true]){
      if(back) points.reverse();
      const label=(side>0?"left":"right")+(back?"-back":"-up");
      const heading=Math.atan2(points[0][0]-points[1][0],points[0][1]-points[1][1]);
      await page.evaluate(a=>{window.__game.cam(a,.13,6);window.__game.hour(14)},heading);
      await page.waitForTimeout(320);
      await page.keyboard.down("w");
      let result;
      try {
        result=await page.evaluate(async path=>{
          const g=window.__game,q=g.player;
          const deer=g.pets.value[0];
          let i=1,best=Infinity,count=0,wet=0,closest=Infinity,farthest=0,maxStep=0;
          let lastX=deer.x,lastZ=deer.z,low=0,high=0,strikes=0;
          const rider=deer.a.ride.on;
          const contacts=new Map();
          let loaded=0,slip=0,slides=0;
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
            if(rider){
              const {ride}=deer.a;
              if(!ride.on || !ride.seat || ride.airborne)throw Error("lost saddle contact");
              low=Math.min(low,ride.pitch);
              high=Math.max(high,ride.pitch);
              strikes+=ride.strikes.length;
              deer.a.group.updateMatrixWorld(true);
              for(const foot of ride.strikes){
                const m=foot.matrixWorld.elements;
                contacts.set(foot,{x:m[12],z:m[14],moved:false});
              }
              for(const [foot,start] of contacts){
                const m=foot.matrixWorld.elements;
                if(m[5]/deer.a.group.scale.y<1-1e-8){contacts.delete(foot);continue}
                if(ride.strikes.includes(foot))continue;
                const drift=Math.hypot(m[12]-start.x,m[14]-start.z);
                if(drift>.05 && !start.moved){slides++;start.moved=true}
                slip=Math.max(slip,drift);
                loaded++;
              }
            }
            // Check the whole torso, including the two rounded ends.
            const yaw=deer.a.group.rotation.y, sx=Math.sin(yaw), sz=Math.cos(yaw);
            const dx=q.x-deer.x, dz=q.z-deer.z, dPet=Math.hypot(dx,dz);
            const offset=Math.max(-.52,Math.min(.52,dx*sx+dz*sz));
            closest=Math.min(closest,Math.hypot(dx-offset*sx,dz-offset*sz));
            farthest=Math.max(farthest,dPet);
            maxStep=Math.max(maxStep,Math.hypot(deer.x-lastX,deer.z-lastZ));
            lastX=deer.x;lastZ=deer.z;
            if(g.waterSurfaceAt(q.x,q.z)!==null) wet++;
            g.cam(Math.atan2(q.x-u,q.z-v),.13,6);
            await new Promise(requestAnimationFrame);
          }
          return {i,rider,low,high,strikes,slip,slides,loaded,closest,farthest,maxStep,x:q.x,y:q.y,z:q.z,total:path.length,wet,error:g.gl().getContext().getError()};
        },points);
      } finally {await page.keyboard.up("w")}
      console.log(label,JSON.stringify(result));
      assert.equal(result.error,0);
      await shot(label);
      assert.equal(result.wet,0);
      assert.equal(result.rider,mounted);
      if(mounted){
        assert.ok(result.strikes>15 && result.farthest<.001);
        assert.ok(result.loaded>20,"sample the stance phase");
        assert.ok(result.slip<.05,"a planted hoof moved more than five centimetres");
        assert.ok(back ? result.high>.32 : result.low<-.32);
      }
      if(result.i!==points.length || result.maxStep>=2 || result.farthest>20 || (!mounted && result.closest < .63+.43-1e-6)){
        failed.push(label);
        break;
      }
    }
  }
  if(mounted){
    // At a cliff the walking eye would sit inside the saddle. Ride into
    // both walls, turn in place and verify the orbit returns on the way out.
    for(const [x,z,label] of [[-588,339,"salt"],[-630,337,"flanc"]]){
      await page.evaluate(([x,z])=>{
        const g=window.__game;
        Object.assign(g.player,{x,z,y:g.heightAt(x,z),vy:0,grounded:true});
        g.cam(0,.12,8.4);
      },[x,z]);
      await page.waitForTimeout(1400);
      const walk=async ms=>{
        await page.keyboard.down("w");
        try {await page.waitForTimeout(ms)} finally {await page.keyboard.up("w")}
        await page.waitForTimeout(730);
      };
      await walk(3300);
      await page.evaluate(()=>window.__game.cam(Math.PI*.475,.12,6));
      await page.waitForTimeout(1700);
      await shot(label+"-side");
      await page.evaluate(()=>window.__game.cam(Math.PI,.12,8.4));
      await page.waitForTimeout(1900);
      const state=()=>page.evaluate(()=>{
        const g=window.__game,ride=g.pets.value[0].a.ride;
        const seat=ride.seat.getWorldPosition(new g.previews.THREE.Vector3());
        return {z:g.player.z,vis:g.state().vis,mounted:ride.on,pitch:ride.pitch,
          above:g.camera().position.y-seat.y,error:g.gl().getContext().getError()};
      });
      const wall=await state();
      console.log(label,wall);
      await shot(label+"-turn");
      assert.ok(wall.z>z-9 && wall.z<z-5 && Math.abs(wall.pitch)<.32);
      assert.ok(wall.mounted && !wall.vis && wall.above>.7 && wall.above<1 && !wall.error);
      await walk(1610);
      const out=await state();
      assert.ok(out.z>wall.z+6 && out.vis && out.mounted && !out.error);
    }
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failed,[]);
} finally {await browser.close()}
