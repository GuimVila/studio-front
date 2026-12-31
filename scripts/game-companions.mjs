// Dev-server regression. Everything stays in an isolated browser context.
// node scripts/game-companions.mjs [port] [optional directory for captures]
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({channel:"chrome",headless:true});
try {
  const page = await browser.newPage({viewport:{width:1366,height:768}});
  const errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  page.setDefaultTimeout(180000);
  await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
  await page.addInitScript(() => {
    localStorage.setItem("game-graphics","high");
    if (localStorage.getItem("game-survival-v1")) return;
    const x=-102.54,z=247.2,rot=.46;
    localStorage.setItem("game-survival-v1",JSON.stringify({
      builds:[{id:"gate",bp:"pen",x,z,rot,built:4}],
      pos:[x+Math.sin(rot)*5.8,z+Math.cos(rot)*5.8],health:100,bodyEnergy:100,
      pets:["boar","roeDeer","fox"],petNames:["Roc","Boira","Bruc"],following:-1,
      petPens:["gate","gate",""],penned:[["boar","gate"],["roeDeer","gate"],["goat","gate"],["goat","gate"]],
    }));
  });
  const button = name => page.getByRole("button",{name,exact:true});
  const save = () => page.evaluate(()=>JSON.parse(localStorage.getItem("game-survival-v1")));
  const shot = async name => {
    if (process.argv[3]) await page.screenshot({path:process.argv[3]+"/"+name+".jpg",quality:90});
  };
  const openPen = async () => {
    await page.waitForFunction(()=>window.__game.canPen.value?.st.id==="gate");
    await page.keyboard.press("k");
    await page.locator("#backpack-title").filter({hasText:"Tancat"}).waitFor();
  };
  await page.goto("http://127.0.0.1:"+Number(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__game?.build && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(()=>window.__game.pp() && window.__game.pets.value.length===3);
  page.setDefaultTimeout(16000);
  await page.evaluate(()=>{const g=window.__game;g.sky(13.66);g.hour(13.66);g.cam(.46,.29,7.6);});
  await openPen();
  await page.waitForTimeout(540);
  const spacing = await page.evaluate(()=>{
    const animals = window.__game.fauna.filter(f=>f.pen==="gate");
    return Math.min(...animals.flatMap(a=>animals.filter(b=>a!==b).map(b=>Math.hypot(a.x-b.x,a.z-b.z))));
  });
  assert.ok(spacing>1);
  await shot("tancat");
  await button("Surt amb Boira").click();
  assert.equal((await save()).following,1);
  assert.deepEqual((await save()).petPens,["gate","",""]);
  assert.equal((await save()).penned.length,3);
  await openPen();
  await button("Deixa-hi Boira i surt amb Roc").click();
  assert.equal((await save()).following,0);
  assert.deepEqual((await save()).petPens,["","gate",""]);
  await openPen();
  await button("Deixa’l al tancat").click();
  assert.equal((await save()).following,-1);
  assert.deepEqual((await save()).petPens,["gate","gate",""]);
  console.log("Stored, selected and exchanged named friends without releasing goats");
  await openPen();
  await button("Deixa sortir el ramat").click();
  await page.waitForFunction(()=>{
    const g=window.__game;
    return g.fauna.filter(f=>f.flock!==undefined && f.paid && !f.pen && Math.hypot(f.x+102.54,f.z-247.2)>4.4).length===2;
  });
  assert.equal((await save()).penned.length,2);
  console.log("Both goats passed the rotated gate");
  await page.keyboard.press("u");
  await page.locator(".game__companions li").filter({hasText:"Bruc"}).getByText("Crida",{exact:true}).click();
  await page.keyboard.press("u");
  await page.evaluate(()=>{
    const g=window.__game, a=g.player, fox=g.pets.value[2];
    // Set up a single forked branch on the open meadow.
    const x=-102.54,z=260;
    for(const c of g.axe.pickups) if(c.kind==="branch"||c.kind==="trunk") c.picked=true;
    Object.assign(a,{x,z:z+6.8,dir:0});
    g.drop("branch");
    Object.assign(a,{x,z,y:g.heightAt(x,z),vy:0,grounded:true,dir:0});
    Object.assign(fox,{x:x+2,z,obj:[x+2,z]});
    g.cam(Math.PI,.24,6.8);
  });
  await page.keyboard.press("u");
  await page.locator(".game__track").click();
  await page.keyboard.press("u");
  await button("Fes que torni").click();
  await page.keyboard.press("u");
  await button("Busca branques i troncs").click();
  await page.waitForFunction(()=>{
    const f=window.__game.pets.value[2];
    return Math.hypot(f.x+102.54,f.z-268)<1.2 && f.a.eat.on;
  });
  const count=(await save()).branches;
  await page.evaluate(()=>{
    const g=window.__game,x=-102.54,z=266.4;
    Object.assign(g.player,{x,z,y:g.heightAt(x,z),vy:0,grounded:true});
  });
  await page.waitForTimeout(600);
  await page.evaluate(()=>window.__game.cam(Math.PI-.6,.43,4.4));
  await page.waitForTimeout(500);
  await shot("rastre");
  await page.keyboard.press("e");
  assert.equal((await save()).branches,count+2);
  await page.keyboard.press("u");
  await button("Busca branques i troncs").waitFor();
  assert.equal(await page.locator(".game__backpack").evaluate(o=>o.scrollWidth>o.clientWidth+1),false);
  await page.setViewportSize({width:390,height:844});
  await button("Busca branques i troncs").waitFor();
  assert.equal(await page.locator(".game__backpack").evaluate(o=>o.scrollWidth>o.clientWidth+1),false);
  assert.deepEqual(errors,[]);
  console.log("Fox led to the real branch, waited, and E collected exactly twice the usual amount");
} finally {
  await browser.close();
}
