// Dev only. From studio-front run node scripts/game-river-camera.mjs [port].
// Midday crossing and a free turn to look along the far bank.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [width, height] of [[1440,900], [390,844]]) {
    const touch = width < 500;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(150000);
    await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
    await page.addInitScript(() => localStorage.setItem("game-graphics", innerWidth < 500 ? "auto" : "high"));
    await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {waitUntil:"domcontentloaded"});
    await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
    await page.locator(".game__editor .game__btn--primary").click();
    await page.waitForFunction(() => window.__game.forest()?.group.visible);
    async function place(x,z) {
      await page.evaluate(([x,z]) => {
        const g = window.__game;
        g.sky(13.66);
        g.hour(13.66);
        Object.assign(g.player,{ x,z,y:g.heightAt(x,z),vy:0,grounded:true });
        g.cam(2.6955,.12,10.1);
      }, [x,z]);
    }
    const waitView = (angle, distance) => page.waitForFunction(([angle,distance]) => {
      const g = window.__game, c = g.camera().position, p = g.player;
      return Math.hypot(c.x-p.x-Math.sin(angle)*distance,c.z-p.z-Math.cos(angle)*distance)<.04;
    }, [angle,distance], {timeout:14000});
    if (!touch) {
      await place(-9.59,319.64);
      await waitView(2.6955,10.1);
      // Read the same moment with and without the blur contribution.
      // Keep direct specular highlights, but avoid flooding the swimmer.
      const result = await page.evaluate(() => {
        const g = window.__game, r = g.gl(), gl = r.getContext(), pp = g.pp();
        const original = r.renderBufferDirect;
        let bloom;
        r.renderBufferDirect = function(camera,scene,geometry,mat,obj,group) {
          if (mat.uniforms?.uBloom) bloom = mat.uniforms.uBloom;
          return original.call(this,camera,scene,geometry,mat,obj,group);
        };
        try { pp.render(); } finally { r.renderBufferDirect = original; }
        const src = bloom.value;
        function read() {
          pp.render();
          const pixels = new Uint8Array(172*126*4);
          gl.readPixels(634,405,172,126,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          let light = 0;
          for(let i=0;i<pixels.length;i+=4) light += (pixels[i]+pixels[i+1]+pixels[i+2])/3;
          return light*4/pixels.length;
        }
        try {
          const lit = read();
          bloom.value = null;
          return {lit, base:read(), error:gl.getError()};
        } finally { bloom.value = src; }
      });
      console.log("swimmer",result);
      assert.ok(result.lit > result.base && result.lit-result.base < 30);
      assert.equal(result.error,0);
    }
    const cdp = await page.context().newCDPSession(page);
    const finger = (type,x) => cdp.send("Input.dispatchTouchEvent",{
      type, touchPoints: x == null ? [] : [{x, y:390, id:1}],
    });
    async function turn(forward, reach, name) {
      const x = touch ? 96 : 428, dx = touch ? 160 : 320;
      const from = forward ? x : x+dx, to = forward ? x+dx : x;
      if (touch) {
        await finger("touchStart",from);
        for(let i=1;i<=12;i++) await finger("touchMove",from+(to-from)*i/12);
      } else {
        await page.mouse.move(from,390);
        await page.mouse.down();
        await page.mouse.move(to,390,{steps:12});
      }
      // A resting hand must not leave the camera trapped inside the tree.
      const angle = forward ? 1.5755 : 2.6955, distance = forward ? reach : 10.1;
      await waitView(angle,distance);
      if (touch && forward && reach < 4) {
        // Keep the character between the screen edges on a narrow phone.
        await page.waitForFunction((reach) => {
          const c = window.__game.camera();
          return 2 * reach * c.aspect * Math.tan(c.fov * Math.PI / 360) >= 2.1;
        },reach,{timeout:3500});
      }
      if (forward && process.argv[3]) await page.screenshot({
        path: process.argv[3]+"-"+width+"-"+name+".jpg", quality:90,
      });
      if(touch) await finger("touchEnd");
      else await page.mouse.up();
      await page.waitForTimeout(380);
      await waitView(angle,distance);
    }
    for (const [x,z,reach,name] of [
      [-16,333.072,4.85,"near"],[-17.1,335.272,3.4,"far"],
      [-16.255314754,333.586739,4.85,"bank"],[-16.3185,333.7091,4.85,"ford"],
    ]) {
      await place(x,z);
      await waitView(2.6955,10.1);
      console.log(width,name);
      await turn(true,reach,name);
      await turn(false,reach,name);
    }
    if (!touch) {
      await turn(true,4.85,"before-wheel");
      await page.mouse.wheel(0,45);
      await waitView(1.5755,3.95);
    }
    // Walk sideways without waiting at individual trees. A stationary turn
    // test alone misses the camera lag during this short crossing.
    await place(-17.1,330);
    await page.evaluate(()=>window.__game.cam(1.5755,.12,10.1));
    await page.waitForTimeout(2000);
    await page.keyboard.down("a");
    try {
      const reaches = await page.evaluate(async () => {
        const g = window.__game, p = g.player, c = g.camera().position;
        const distances = [], start = performance.now();
        while (p.z < 338 && performance.now()-start < 12000) {
          if (p.z >= 333.5) distances.push(Math.hypot(c.x-p.x,c.z-p.z));
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        return { count:distances.length, max:Math.max(...distances), end:p.z };
      });
      console.log(width,"moving",reaches);
      assert.ok(reaches.end >= 338 && reaches.count > 3 && reaches.max < 6.6);
    } finally { await page.keyboard.up("a") }
    console.log(width,"turn, hold, clear, return OK");
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {
  await browser.close();
}
