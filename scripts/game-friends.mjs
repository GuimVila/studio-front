// Dev-only, isolated tabs. BroadcastChannel exercises game logic, not Reverb.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel:"chrome", headless:true });
try {
  const ctx=await browser.newContext({viewport:{width:860,height:540}});
  const errors=[];
  const open=async(hour, health)=>{
    const p=await ctx.newPage();
    p.on("pageerror", e=>errors.push(e.message));
    p.setDefaultTimeout(155000);
    await p.addInitScript(h=>{
      Object.defineProperty(window,"localStorage",{value:window.sessionStorage});
      localStorage.setItem("game-survival-v1",JSON.stringify({health:h,bodyEnergy:65}));
    },health);
    await p.goto("http://127.0.0.1:"+Number(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
    await p.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
    await p.locator(".game__editor .game__btn--primary").click();
    await p.evaluate(h=>{window.__game.hour(h); window.__game.sky();},hour);
    p.setDefaultTimeout(18000);
    return p;
  };
  const host=await open(23,73), guest=await open(14,62);
  await host.evaluate(()=>{
    const g=window.__game;
    g.devPut("bed",2,290.8,0);
    delete g.sites[0].owner;
    // The host built on a site where a tree still exists in the guest's save.
    g.devPut("cabin",-117.54,247.2,0);
    delete g.sites[1].owner;
    window.__localRoom("roomA",11,"Pau",11);
    g.network.loggedIn=()=>true;
  });
  await guest.evaluate(()=>window.__localRoom("roomA",22,"Núria",11));
  await guest.waitForFunction(()=>window.__game.hour()>22 && window.__game.sites.length===2);
  await guest.waitForFunction(()=>window.__game.houseTrees().length>0);
  const covered=await guest.evaluate(()=>{
    const g=window.__game;
    return g.houseTrees().map(t=>({key:t.key,missing:g.missingTrees.has(t.key)}));
  });
  assert.ok(covered.length && covered.every(t=>t.missing));
  console.log("Guest plot",covered);
  const state=p=>p.evaluate(()=>{
    const g=window.__game;
    return {hour:g.hour(),health:g.state().health,gl:g.gl().getContext().getError()};
  });
  const checkClock=async label=>{
    const [a,b]=await Promise.all([state(host),state(guest)]);
    console.log(label,a,b);
    assert.ok(Math.abs(a.hour-b.hour)<.12);
    assert.equal(a.gl+b.gl,0);
    return [a,b];
  };
  await checkClock("joined at night");
  await guest.evaluate(()=>{
    const g=window.__game,x=3.1,z=290.8;
    Object.assign(g.player,{x,z,y:g.heightAt(x,z),vy:0,grounded:true});
  });
  await guest.getByRole("button",{name:/Dorm fins/}).click();
  await guest.waitForFunction(()=>window.__game.state().health===100);
  await host.waitForFunction(()=>window.__game.hour()<14);
  await guest.waitForTimeout(2600);
  const [a,b]=await checkClock("guest advanced dawn");
  assert.equal(a.health,73);
  assert.equal(b.health,100);
  await guest.evaluate(()=>{window.send=window.__game.network.send;window.__game.network.send=()=>{};});
  await host.locator('button[aria-controls="game-menu"]').click();
  await host.getByText("Juga amb amics",{exact:true}).click();
  const start=host.getByRole("button",{name:"Comença un fet i amagar"});
  await host.getByText("Absent",{exact:true}).waitFor();
  assert.ok(await start.isDisabled());
  await guest.evaluate(()=>{window.__game.network.send=window.send;});
  await host.getByText("Jugant",{exact:true}).waitFor();
  assert.ok(await start.isEnabled());
  await guest.evaluate(()=>{window.__localRoom("roomB",22,"Núria",22);window.__game.hour(19);});
  await guest.waitForTimeout(750);
  assert.ok((await state(guest)).hour>=19);
  assert.equal(await guest.evaluate(()=>window.__game.sites.length),0);
  await guest.waitForFunction(keys=>keys.every(k=>!window.__game.missingTrees.has(k)),covered.map(t=>t.key));
  console.log("Guest trees restored on exit");
  assert.deepEqual(errors,[]);
  console.log("The guest returned, then changed rooms without carrying over the bed or clock.");
} finally {
  await browser.close();
}
