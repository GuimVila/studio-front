// Dev-only Chrome regression. Compare against a native point light on the
// very same frame. The readbacks are for this test only, never for play.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(150000);
  await page.addInitScript(() => localStorage.setItem("game-graphics","high"));
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {waitUntil:"domcontentloaded"});
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.evaluate(() => {
    const g = window.__game;
    g.sky(21);
    g.hour(21);
  });
  await page.waitForTimeout(2800);
  const result = await page.evaluate(() => {
    const g = window.__game, gl = g.gl().getContext(), bank = g.siteLights;
    const frame = () => {
      const pixels = new Uint8Array(gl.drawingBufferHeight * gl.drawingBufferWidth * 4);
      g.pp().render();
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    };
    const count = () => {
      bank.prepare(g.scene(), g.camera());
      return bank.siteCount.value;
    };
    frame();
    const compilations = gl.compileShader;
    let compiles = 0;
    gl.compileShader = function(shader) {
      compiles++;
      compilations.call(gl,shader);
    };
    const {x,z} = g.player;
    const start = count();
    for (let i=0; i<8; i++) g.devPut("lanternPost", x+300+i*4, z-2);
    frame();
    const far = count();
    g.devPut("lanternPost", x+1.6, z-2);
    const lamp = g.sites.at(-1).s.group.getObjectByProperty("isPointLight",true);
    const live = frame(), near = count();
    gl.compileShader = compilations;
    lamp.visible = false;
    const dark = frame();
    lamp.visible = true;
    bank.remove(lamp);
    const normal = frame();
    bank.add(lamp);
    let lit = 0, off = 0;
    for (let i=0;i<live.length;i+=4) {
      if (Math.abs(live[i]-dark[i])>2) lit++;
      if (Math.max(...[0,1,2].map(c=>Math.abs(live[i+c]-normal[i+c])))>2) off++;
    }
    return {start,far,near,lit,off,compiles,error:gl.getError()};
  });
  console.log(result);
  assert.deepEqual(errors,[]);
  assert.equal(result.error,0);
  assert.equal(result.far,result.start);
  assert.equal(result.near,result.start+1);
  assert.ok(result.lit > 10000);
  assert.ok(result.off < 100);
  assert.equal(result.compiles,0);
} finally {
  await browser.close();
}
