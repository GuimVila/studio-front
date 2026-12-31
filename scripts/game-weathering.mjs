// Dev-only GPU check. Expose the UVs used by the real material, including
// the secondary patina and plaster layers. Each plane needs two independent
// axes, even upside down or at the boundary between two projections.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(180000);
  await page.addInitScript(() => localStorage.setItem("game-graphics","high"));
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {waitUntil:"domcontentloaded"});
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  const result = await page.evaluate(async () => {
    const g = window.__game, r = g.gl(), T = g.previews.THREE, gl = r.getContext();
    const { loadRealistic } = await import("/_nuxt/lib/game/realistic.ts");
    const { materials } = await loadRealistic(r, true);
    const target = new T.WebGLRenderTarget(32,32), orig = r.getRenderTarget();
    const s = new T.Scene(), camera = new T.OrthographicCamera(-.5,.5,.5,-.5,.1,10);
    const plane = new T.Mesh(new T.PlaneGeometry(1,1), materials.wood);
    s.add(plane);
    const records = [];
    try {
      r.setRenderTarget(target);
      for (const [kind, field] of [["wood","patina"], ["shutter0","scratch"], ["render","coat"], ["render","stain"]]) {
        const original = materials[kind], m = original.clone();
        m.customProgramCacheKey = () => "weathering-test-" + field;
        m.onBeforeCompile = (sh, renderer) => {
          original.onBeforeCompile(sh, renderer);
          const marker = "float " + field + " = texture2D(tTri,";
          const start = sh.fragmentShader.indexOf(marker);
          if (start < 0) throw new Error("Missing texture lookup for " + field);
          const name = sh.fragmentShader.slice(start + marker.length).split("*")[0];
          const stop = sh.fragmentShader.indexOf(";", start) + 1;
          sh.fragmentShader = sh.fragmentShader.slice(0, stop) +
            "gl_FragColor = vec4(" + name + " + vec2(.5),0.,1.); return;" +
            sh.fragmentShader.slice(stop);
        };
        plane.material = m;
        for (const axis of [[0,1,0],[0,-1,0],[1,0,0],[0,0,-1],[1,1,0],[1,1,1]]) {
          const normal = new T.Vector3(...axis).normalize();
          plane.quaternion.setFromUnitVectors(new T.Vector3(0,0,1), normal);
          camera.position.copy(normal).multiplyScalar(2);
          camera.quaternion.copy(plane.quaternion);
          r.render(s, camera);
          const a = new Uint8Array(32*32*4);
          r.readRenderTargetPixels(target,0,0,32,32,a);
          const diff = (offset, channel) => a[4*(8*32+8+offset)+channel] - a[4*(8*32+8)+channel];
          const area = Math.abs(diff(16,0)*diff(512,1)-diff(16,1)*diff(512,0));
          records.push({kind,field,axis,area});
        }
        m.dispose();
      }
    } finally {
      r.setRenderTarget(orig);
      target.dispose();
      plane.geometry.dispose();
    }
    return {records,error:gl.getError(),lost:gl.isContextLost()};
  });
  assert.deepEqual(errors,[]);
  console.log(result.records.length, "projections", JSON.stringify(result.records.filter(r => r.area < 8000)));
  assert.equal(result.error,0);
  assert.equal(result.lost,false);
  // A 16 px span maps to 128 byte levels per axis. The area retained by
  // the largest projection is at least 1/sqrt(3), before byte rounding.
  for (const r of result.records) assert.ok(r.area > 8000, JSON.stringify(r));
} finally {
  await browser.close();
}
