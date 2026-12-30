// Read the actual terrain program against a single bright leaf texel.
// This extreme input used to paint wet dirt in meadows with zero path weight.
// Run against the local dev server with node scripts/game-paths.mjs [port].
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
  const result = await page.evaluate(() => {
    const g = window.__game, T = g.previews.THREE, r = g.gl();
    let ground;
    g.scene().traverse(o => {
      if (o.userData.kind === "ground" && o.material?.isMeshStandardMaterial) ground = o.material;
    });
    if (!ground) throw Error("missing terrain material");
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1,1,1,-1,.1,180);
    camera.position.y = 2;
    camera.rotation.x = -Math.PI / 2;
    const target = new T.WebGLRenderTarget(1,1);
    const previous = r.getRenderTarget();
    const white = new T.DataTexture(new Uint8Array([255,255,255,0]),1,1);
    white.needsUpdate = true;
    const plane = new T.PlaneGeometry(2,2);
    plane.rotateX(-Math.PI/2);
    const weights = new T.BufferAttribute(new Float32Array(8),2);
    plane.setAttribute("weights",new T.BufferAttribute(new Float32Array(16),4));
    plane.setAttribute("weightsB",weights);
    const material = ground.clone();
    const mesh = new T.Mesh(plane,material);
    scene.add(mesh);
    let injected = false;
    material.onBeforeCompile = function(sh,renderer) {
      ground.onBeforeCompile.call(this,sh,renderer);
      sh.uniforms.tLeaf = {value:white};
      sh.uniforms.tRelief = {value:white};
      sh.uniforms.uRain = {value:1};
      sh.uniforms.uSnowCover = {value:0};
      const final = "diffuseColor.rgb *= c;";
      injected = sh.fragmentShader.includes(final);
      sh.fragmentShader = sh.fragmentShader.replace(final,
        "gl_FragColor = vec4(wPath, tread, wetFilm, 1.-faceRelief); return;");
    };
    material.customProgramCacheKey = () => "path-support-test";
    const draw = value => {
      for (let i=0;i<weights.count;i++) weights.setX(i,value);
      weights.needsUpdate = true;
      r.render(scene,camera);
      const b = new Uint8Array(4);
      r.readRenderTargetPixels(target,0,0,1,1,b);
      return Array.from(b);
    };
    try {
      r.setRenderTarget(target);
      const pixels = [0,.001,.01,.02,.03,.04,.5,1].map(draw);
      // Project a vertical face normal on the same test pixel. Distant
      // cliff relief should fade continuously, with no path underneath.
      const normals = plane.getAttribute("normal");
      for (let i=0;i<normals.count;i++) normals.setXYZ(i,1,0,0);
      normals.needsUpdate = true;
      const cliff = [5,45,75,105,125].map(distance => {
        camera.position.y = distance;
        return draw(1);
      });
      return {pixels, cliff, injected, error:r.getContext().getError()};
    } finally {
      r.setRenderTarget(previous);
      target.dispose();
      white.dispose();
      material.dispose();
      plane.dispose();
    }
  });
  console.log(result);
  assert.deepEqual(errors,[]);
  assert.equal(result.error,0);
  assert.ok(result.injected);
  assert.deepEqual(result.pixels[0],[0,0,0,255]);
  // No jump at the first positive weight, even under the brightest texel.
  assert.equal(result.pixels[1][1],0);
  const tread = result.pixels.map(v => v[1]);
  assert.ok(tread[2] > 0 && tread[2] < tread[4]);
  assert.deepEqual(result.pixels.map(v => v[2]),tread);
  assert.deepEqual(tread,tread.slice().sort((a,b)=>a-b));
  assert.deepEqual(result.pixels.at(-1),[255,255,255,255]);
  for (const [path,soil] of result.cliff) assert.equal(path+soil,0);
  const relief = result.cliff.map(p => 255-p[3]);
  assert.equal(relief[0],255);
  assert.equal(relief[1],255);
  assert.ok(relief[1]>relief[2] && relief[2]>relief[3] && relief[3]>0);
  assert.equal(relief[4],0);
} finally {
  await browser.close();
}
