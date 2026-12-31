// Dev-server regression. Use a fresh Chrome context, never the player's save.
// node scripts/game-manual-view.mjs [port]
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({channel:"chrome",headless:true});
try {
  const page = await browser.newPage({viewport:{width:1366,height:768}});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(180000);
  await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("game-graphics","high"));
  await page.goto("http://127.0.0.1:"+Number(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(()=>window.__game.forest()?.group.visible);
  page.setDefaultTimeout(18000);
  const stand = (x,z,azimuth,distance) => page.evaluate(([x,z,a,d])=>{
    const g=window.__game;
    g.sky(13.66);
    g.hour(13.66);
    Object.assign(g.player,{x,z,y:g.heightAt(x,z),vy:0,grounded:true});
    g.cam(a,.54,d);
  },[x,z,azimuth,distance]);
  const settle = distance => page.waitForFunction(d=>{
    const g=window.__game, c=g.camera(), p=g.player;
    return Math.abs(Math.hypot(c.position.x-p.x,c.position.z-p.z)-d)<.02 && Math.abs(c.fov-50)<.06;
  },distance);

  await stand(-384.864,211.303,0,7);
  await settle(7);
  await page.mouse.move(620,367);
  await page.mouse.wheel(0,35);
  await settle(6.3);
  const run=page.locator(".game__run");
  await run.click();
  await page.keyboard.down("w");
  await page.waitForFunction(()=>window.__game.player.running);
  await page.evaluate(()=>{
    const g=window.__game, c=g.camera(), p=g.player;
    const values=window.viewSamples=[];
    function sample() {
      values.push([Math.hypot(c.position.x-p.x,c.position.z-p.z),c.fov]);
      if(values.length<55) requestAnimationFrame(sample);
    }
    sample();
  });
  await page.mouse.move(600,380);
  await page.mouse.down();
  await page.mouse.move(1140,380,{steps:10});
  await page.mouse.up();
  await page.waitForFunction(()=>window.viewSamples.length>=55);
  await page.keyboard.up("w");
  await run.click();
  await page.waitForFunction(()=>!window.__game.player.running);
  const samples=await page.evaluate(()=>window.viewSamples);
  const drift=Math.max(...samples.map(([d])=>Math.abs(d-6.3)));
  console.log("Orbit and sprint, maximum zoom drift (m)",drift);
  assert.ok(drift<.04);
  assert.ok(samples.every(([,fov])=>Math.abs(fov-50)<.06));

  // Approach under a low crown. The automatic camera would shorten to 4.85 m.
  await stand(-85.771,144.994,0,6.3);
  await settle(6.3);
  await page.waitForTimeout(1400);
  await settle(6.3);
  const stored=await page.evaluate(()=>{
    window.dispatchEvent(new Event("pagehide"));
    return localStorage.getItem("game-camera-distance");
  });
  assert.equal(Number(stored),6.3);
  console.log("Under branches and persisted",stored);

  await stand(506.8486554,109.0038198,-2.52055191,6.3);
  await page.evaluate(()=>window.__game.build.give(0,10,0));
  const stone=page.locator(".game__skip-button");
  await stone.waitFor();
  await stone.hover();
  await page.mouse.down();
  await page.mouse.move(135,400);
  await page.waitForFunction(()=>window.__game.skip.charge.value>0);
  if (process.env.GAME_CAPTURE_DIR) await page.screenshot({path:process.env.GAME_CAPTURE_DIR+"/saltirons.png"});
  await page.waitForFunction(()=>window.__game.skip.charge.value>=.84);
  await page.mouse.up();
  await page.waitForFunction(()=>window.__game.skip.stones.length===0 && window.__game.skip.best.value>0);
  const score=await page.evaluate(()=>[window.__game.skip.last(),window.__game.skip.best.value]);
  console.log("Power and bounces on the river",score);
  assert.ok(score[1]>=5);
  await page.keyboard.down("t");
  await page.waitForFunction(()=>window.__game.skip.charge.value>=.82);
  await page.keyboard.up("t");
  await page.waitForFunction(()=>window.__game.skip.stones.length>0);
  await page.waitForFunction(()=>!window.__game.skip.stones.length);
  // Surf downstream here and steer with keys, not a velocity override.
  await page.keyboard.press("v");
  await page.waitForFunction(()=>window.__game.surf.state());
  const side=()=>page.evaluate(()=>window.__game.surf.state().u);
  const initial=await side();
  await page.keyboard.down("d");
  await page.waitForFunction(start=>window.__game.surf.state().u>start+.9,initial);
  await page.keyboard.up("d");
  const right=await side();
  await page.keyboard.down("a");
  await page.waitForFunction(start=>window.__game.surf.state().u<start-.65,right);
  await page.keyboard.up("a");
  console.log("Across the river, launch → D → A",initial,right,await side());
  await page.keyboard.press("v");
  await page.waitForFunction(()=>!window.__game.surf.state());

  // Roll down from the hillside over the gallery at Llenguatge musical.
  const path=await page.evaluate(async()=>{
    const g=window.__game, p=g.player;
    const line=g.stationList().find(l=>l.zone==="llenguatge-musical");
    const [x,z]=line.point(.6,54), y=g.heightAt(line.x,line.z);
    Object.assign(p,{x,z,y:Math.max(g.heightAt(x,z),y+6.59),vy:0,grounded:true,dir:line.dir+Math.PI});
    g.roll.start();
    Object.assign(g.roll.state(),{vx:-14*line.sx,vz:-14*line.sz});
    const profile=[];
    for (let i=0;i<200;i++) {
      await new Promise(requestAnimationFrame);
      const along=line.along(p.x,p.z);
      const lateral=line.across(p.x,p.z)-.6;
      // Gravity can carry the ball off the rounded side before the portal.
      const stone=Math.abs(lateral)<=3.26 ? Math.max(4.19,3.33+Math.sqrt(3.26**2-lateral**2)) : null;
      profile.push([along,p.y-y,lateral,stone,p.grounded]);
      if (along<42) break;
    }
    return profile;
  });
  const onRoof=path.filter(([v,,,stone])=>v>=42 && stone!==null);
  const clearance=onRoof.map(([,height,,stone])=>height-stone);
  const min=Math.min(...clearance);
  if(min<-.01) console.log("Low point",onRoof[clearance.indexOf(min)],onRoof[0]);
  console.log("Vault, minimum clearance and exit",min,path.at(-1));
  assert.ok(path.at(-1)[0]<42);
  assert.ok(onRoof.length>4 && min>=-.01);
  assert.deepEqual(errors,[]);

} finally { await browser.close(); }
