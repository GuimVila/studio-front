// Dev only. From studio-front run node scripts/game-fishing-rack.mjs [port] [capture prefix].
// Walk from the courtyard, cast with an empty inventory, land a trout
// using the tension gauge and verify the reward on reload.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [width, height] of [[1440,900], [390,844]]) {
    const touch=width<500;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch});
    const errors=[];
    page.on("pageerror",err=>errors.push(err.message));
    page.setDefaultTimeout(150000);
    const shot=async label=>{
      if(process.argv[3]) await page.screenshot({path:process.argv[3]+"-"+width+"-"+label+".jpg",quality:94});
    };
    await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
    await page.addInitScript(()=>localStorage.setItem("game-graphics",innerWidth<500?"auto":"high"));
    await page.goto("http://127.0.0.1:"+Number(process.argv[2]||3100)+"/resources/joc",{waitUntil:"domcontentloaded"});
    const ready=async()=>page.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
    await ready();
    await page.locator(".game__editor .game__btn--primary").click();
    await page.waitForTimeout(1150);
    const status=async()=>page.evaluate(()=>{
      const g=window.__game, rack=g.scene().getObjectByName("Fishing rack");
      const data=JSON.parse(localStorage.getItem("game-survival-v1")||"{}");
      return {x:g.player.x,z:g.player.z,rod:data.rod,branches:data.branches,trout:data.pantry?.trout,cm:data.journal?.longest?.Truita,
        gear:rack?.getObjectByName("Spare rod")?.visible,gl:g.gl().getContext().getError()};
    });
    await page.evaluate(()=>{
      const g=window.__game;
      g.sky(13.66);g.hour(13.66);
      Object.assign(g.player,{x:2.05,z:290.8,y:g.heightAt(2.05,290.8),vy:0,grounded:true});
      g.cam(2.6955,.12,10.1);
    });
    await page.waitForFunction(()=>window.__game.forest()?.group.visible);
    await page.waitForTimeout(2100);
    console.log("start",width,await status());
    await shot("farm");
    await page.keyboard.down("w");
    try {
      await page.waitForFunction(()=>window.__game.player.z>310.47,null,{timeout:16000});
    } finally {await page.keyboard.up("w");}
    await page.waitForTimeout(730);
    const first=await status();
    console.log("on foot",width,first);
    await shot("bank");
    assert.ok(first.z<313 && first.gear);
    const button=page.getByRole("button",{name:/Agafa la canya/});
    await button.waitFor({timeout:4000});
    if(touch) await button.tap();
    else await page.keyboard.press("p");
    const cdp=await page.context().newCDPSession(page);
    const f=page.locator(".game__fish");
    await f.waitFor({timeout:4000});
    const reel=page.getByRole("button",{name:"Estira",exact:true});
    if(touch)await reel.waitFor({timeout:4000});
    const pad=touch ? await reel.boundingBox() : null;
    if(touch)assert.ok(pad,"the reel control should be available on touch screens");
    const pull=async held=>{
      if(!touch)return held?page.keyboard.down("p"):page.keyboard.up("p");
      await cdp.send("Input.dispatchTouchEvent",{type:held?"touchStart":"touchEnd",
        touchPoints:held?[{x:pad.x+pad.width/2,y:pad.y+pad.height/2,id:4}]:[]});
    };
    await page.waitForTimeout(1090);
    await shot("float");
    const now=await status();
    assert.ok(now.rod && !now.gear && now.branches===0);
    await page.getByText(/^Pica!/).waitFor({timeout:11000});
    await pull(true);
    let held=true, high=0, releases=0;
    try {
      // Exercise the same resistance with both controls. The real tension,
      // line distance, landing and save still depend on pressing and releasing.
      await page.evaluate(() => {
        const fish = window.__game.fish.state();
        if (fish?.phase !== "fight") throw Error("The strike missed the bite");
        fish.pull = .46;
        fish.nextPull = Infinity;
      });
      for(let i=0;i<320;i++) {
        await page.waitForTimeout(70);
        const t=await f.evaluate(el=>el.textContent.includes("Una truita!")?-1:
          parseFloat(el.querySelector(".game__fish-bar i")?.style.width||"0"),undefined,{timeout:1600});
        if(t===-1)break;
        high=Math.max(high,t);
        if(held && t>63) {await pull(false);held=false;releases++;}
        else if(!held && t<25) {await pull(true);held=true;}
      }
    } finally {if(held)await pull(false);}
    await page.waitForTimeout(730);
    const catchView=await page.evaluate(()=>{
      const g=window.__game, trout=g.scene().getObjectByName("Landed trout");
      if(!trout?.visible)return null;
      const end=z=>trout.position.clone().set(0,0,z).applyMatrix4(trout.matrixWorld).project(g.camera());
      const head=end(-.18), tail=end(.24);
      const rect=document.querySelector(".game__fish").getBoundingClientRect();
      return {margin:rect.top-(1-Math.min(head.y,tail.y))*innerHeight*.5,
        height:Math.abs(head.y-tail.y)*innerHeight*.5,
        side:Math.max(Math.abs(head.x),Math.abs(tail.x)),top:Math.max(head.y,tail.y)};
    });
    const cm=(await status()).cm;
    assert.ok(cm>=18&&cm<=46);
    assert.match(await f.innerText(),new RegExp(cm+" cm"));
    await shot("trout");
    console.log("catch",width,catchView);
    assert.ok(catchView && catchView.side<.92 && catchView.top<.83 && catchView.margin>10,
      "the whole catch should be visible above the fishing controls");
    assert.ok(catchView.height>=40,"keep enough pixels to distinguish the fish from the riverbank");
    console.log("reel",width,{high,releases},await status());
    assert.ok(high>10 && releases>0);
    await f.waitFor({state:"hidden",timeout:5000});
    await page.reload({waitUntil:"domcontentloaded"});
    await ready();
    const back=await status();
    assert.equal(back.cm,cm);
    console.log("reload",width,back);
    assert.ok(back.rod && back.gear===false && back.branches===0 && back.trout===1 && back.gl===0);
    if(!touch) {
      // A wall that predates the rack keeps the ground. Its construction
      // controls must not hide the alternative one-branch fishing action.
      await page.addInitScript(()=>localStorage.setItem("game-survival-v1",JSON.stringify({
        pos:[-5.8,312],branches:3,builds:[{id:"old",bp:"wall",x:-3.82,z:310.05,rot:-.29,built:1}],
      })));
      await page.reload({waitUntil:"domcontentloaded"});
      await ready();
      const craft=page.getByRole("button",{name:/Fes-te una canya/});
      await craft.waitFor({timeout:4000});
      assert.equal((await status()).gear,undefined);
      await shot("wall");
      await craft.click();
      await f.waitFor({timeout:3000});
      await page.keyboard.press("p");
      const data=await page.evaluate(()=>JSON.parse(localStorage.getItem("game-survival-v1")));
      console.log("wall",data.builds,data.branches,data.rod);
      assert.ok(data.rod && data.branches===2);
      assert.deepEqual(data.builds,[{id:"old",bp:"wall",x:-3.82,z:310.05,rot:-.29,built:1}]);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {await browser.close();}
