// Run against the Nuxt dev server with node scripts/game-snow.mjs [port].
// Inspect contact shading on the same ridge from overhead and at foot level.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({channel:"chrome", headless:true});
try {
  const page = await browser.newPage({viewport:{width:1440,height:900}, deviceScaleFactor:1});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(150000);
  await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("game-graphics","high"));
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {waitUntil:"domcontentloaded"});
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForTimeout(1200);
  const pose = await page.evaluate(() => {
    const g=window.__game, rot=11*Math.PI/8;
    const x=-145+6.9*Math.sin(rot), z=-157+6.9*Math.cos(rot);
    g.hour(13);
    g.sky(13);
    Object.assign(g.player,{x,z,y:g.heightAt(x,z),dir:rot-Math.PI,grounded:true,vy:0});
    g.cam(rot,.23,7);
    g.startPlacing("cabin");
    return g.place.at();
  });
  assert.equal(pose.why,"");
  assert.ok(Math.abs(pose.x+145)<.01 && Math.abs(pose.z+157)<.01, JSON.stringify(pose));
  const actions = page.locator(".game__hud--actions");
  const near = actions.getByRole("button",{name:/Vista de prop/});
  await near.waitFor();
  // Read only the darkening term. The rock colour, moving shadows, character
  // clothing, exposure and sky are deliberately absent from the comparison.
  const darkPixels = async boxes => {
    await page.waitForTimeout(1800);
    return page.evaluate(boxes => {
      const g=window.__game, r=g.gl(), gl=r.getContext();
      let output;
      const render=r.render;
      r.render=function(scene) {
        const m=scene.material;
        if (m?.uniforms?.uFocal && m.uniforms.tSceneZ) output=m;
        return render.apply(this,arguments);
      };
      try { g.pp().render(); } finally { r.render=render; }
      if (!output?.uniforms.uDetail.value || gl.drawingBufferWidth!==1440 || gl.drawingBufferHeight!==900)
        throw Error("Run at 1440 × 900 on a device with postprocessing enabled");
      const source=output.fragmentShader;
      const marker="float l = dot(col";
      if (!source.includes(marker)) throw Error("Unknown output shader");
      try {
        output.fragmentShader=source.replace(marker,
          "gl_FragColor = vec4(vec3(obscurance(vUv,path)*2.),1.); return; " + marker);
        output.needsUpdate=true;
        g.pp().render();
        return boxes.map(([x,y,w,h])=>{
          const pixels=new Uint8Array(4*w*h);
          gl.readPixels(x,900-y-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          let dark=0;
          for(let i=0;i<pixels.length;i+=4) if (pixels[i]>18) dark++;
          return dark;
        });
      } finally {
        output.fragmentShader=source;
        output.needsUpdate=true;
      }
    },boxes);
  };
  const [aerial] = await darkPixels([[0,230,515,450]]);
  await near.click();
  const [side,feet] = await darkPixels([[0,354,380,315],[600,444,235,229]]);
  console.log({aerial,side,feet});
  // Previously over 30k and 13k dark pixels on two bare snow banks.
  assert.ok(aerial < 4000 && side < 1800);
  assert.ok(feet > 2500, "The character still needs contact shade");
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.sites.length===1,null,{timeout:5000});
  const day = await page.evaluate(() => {
    const g=window.__game, m=g.sites[0].s.plan;
    const day={r:m.color.r,opacity:m.opacity};
    g.sky(2);
    return day;
  });
  const night = await page.evaluate(() => {
    const g=window.__game, m=g.sites[0].s.plan;
    return {r:m.color.r,glow:m.emissive.b,gl:g.gl().getContext().getError()};
  });
  assert.ok(day.r < .08 && day.opacity > .2 && night.r > .4 && night.glow > .1);
  assert.equal(night.gl,0);
  assert.deepEqual(errors,[]);
  console.log({day,night});
} finally { await browser.close(); }
