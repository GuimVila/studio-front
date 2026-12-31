// Dev only. From studio-front run node scripts/game-shelters.mjs [port].
// Enter from the slope, walk into the corner, turn and exit on foot.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { Raycaster, DoubleSide, Vector3 } from "three";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const { caves, surfaceHeight }=await loader.import("../app/lib/game/world3d.ts");
const { rockShelter }=await loader.import("../app/lib/game/rockShelter.ts");
const { chromium }=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({channel:"chrome",headless:true});

try {
  for (const [width,height] of [[1440,900],[390,844]]) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<500});
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(150000);
    await page.addInitScript(()=>localStorage.setItem("game-graphics",innerWidth<500?"auto":"high"));
    await page.goto("http://127.0.0.1:"+Number(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
    await page.locator(".game__editor .game__btn--primary").click();
    const walk=async(key,ms)=>{
      await page.keyboard.down(key);
      try { await page.waitForTimeout(ms); }
      finally { await page.keyboard.up(key); }
      await page.waitForTimeout(1000);
    };
    const pose=()=>page.evaluate(()=>{
      const g=window.__game,{x,y,z}=g.player;
      return {x,y,z,eye:g.camera().position.toArray(),visible:g.state().vis,error:g.gl().getContext().getError()};
    });
    for(const [cx,side,angle] of [[-51,"a",Math.PI/2],[66,"d",Math.PI]]) {
      const room=caves().find(c=>c.x===cx);
      const {group}=rockShelter(room,surfaceHeight);
      group.updateMatrixWorld(true);
      const mesh=group.children[0];
      mesh.material.side=DoubleSide;
      await page.evaluate(c=>{
        const g=window.__game,x=c.x+8.1*c.fx,z=c.z+8.1*c.fz;
        g.sky(13);
        g.hour(13);
        Object.assign(g.player,{x,z,y:g.heightAt(x,z),grounded:true,vy:0});
        g.cam(c.dir,.05,6.3);
      },room);
      await page.waitForTimeout(2000);
      await walk("w",2400);
      await page.evaluate(a=>window.__game.cam(a,.05,6.3),angle);
      await walk(side,900);
      const corner=await pose();
      const depth=p=>(p.x-room.x)*room.fx+(p.z-room.z)*room.fz;
      assert.ok(depth(corner)<-1,"reached the rear");
      assert.ok(Math.abs((corner.x-room.x)*room.fz-(corner.z-room.z)*room.fx)>.7,"reached a flank");
      assert.ok(corner.visible);
      const eye=new Vector3(...corner.eye);
      for(const offset of [-.54,0,.54]) {
        const point=new Vector3(corner.x+offset*room.fz,corner.y+1.08,corner.z-offset*room.fx);
        const dir=point.sub(eye);
        const distance=dir.length();
        const ray=new Raycaster(eye,dir.normalize(),0,distance);
        assert.equal(ray.intersectObject(mesh).length,0,"both shoulders visible");
      }
      await page.evaluate(a=>window.__game.cam(a+Math.PI,.05,6.3),angle);
      await page.waitForTimeout(1600);
      const back=await pose();
      assert.equal(back.visible,false);
      assert.ok(Math.hypot(back.x-back.eye[0],back.z-back.eye[2])<.01);
      await walk("w",2400);
      const exit=await pose();
      assert.ok(depth(exit)>8 && exit.visible,"ordinary view restored");
      assert.equal(corner.error|back.error|exit.error,0);
      console.log(width,cx,"corner",depth(corner),"exit",depth(exit));
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {
  await browser.close();
}
