// Run with the local Nuxt dev server, Chrome and Playwright installed.
// From studio-front, run node scripts/game-previews.mjs [port] after model changes.
// The WebGL readbacks and PNG encoding run here, outside the player's frame loop.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const port = Number(process.argv[2] || 3100);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => localStorage.setItem("game-graphics", "high"));
  await page.goto(`http://localhost:${port}/resources/joc`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__game?.previews && !window.__game.loading.value, null, { timeout: 180000 });
  await page.evaluate(() => {
    const game = window.__game;
    game.weather(null);
    game.snow(0);
    game.sky(14);
    game.hour(14);
  });
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.scene().environment);
  const { costs, ...pictures } = await page.evaluate(() => {
    const game = window.__game, renderer = game.gl(), scene = game.scene();
    const { THREE, pickup, items, plans } = game.previews;
    let seed = 86546;
    Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    function renderPictures(keys, make, w, h, view) {
      const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      const scl = new THREE.Scene();
      scl.environment = scene.environment;
      scl.environmentIntensity = 0.5;
      scl.add(new THREE.HemisphereLight("#f4efe2", "#4a4236", 2.2));
      const sun = new THREE.DirectionalLight("#fff1dc", 2.8);
      sun.position.set(2, 4, 3);
      scl.add(sun);
      const cam = new THREE.PerspectiveCamera(30, w / h, 0.01, 200);
      const px = new Uint8Array(w * h * 4);
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const cx = cv.getContext("2d");
      const out = {};
      const previous = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
      for (const k of keys) {
        const m = make(k);
        // Studio lighting already illuminates the wood in the catalogue.
        if (k === "lanternPost") m.getObjectByProperty("isPointLight",true).visible = false;
        scl.add(m);
        m.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(m);
        // Home foundations extend underground to meet a slope. Frame just
        // the part visible on level ground, including the entrance steps.
        const clipped=k==="house" || k==="cabin" || k==="tileCabin" || k==="woodshed" || k==="oven" || k==="icebox" || k==="watchFire";
        const planes=renderer.clippingPlanes;
        if(clipped) {
          box.min.y=0;
          renderer.clippingPlanes=[new THREE.Plane(new THREE.Vector3(0,1,0),0)];
        }
        const c = box.getCenter(new THREE.Vector3());
        const r = Math.max(0.05, box.getSize(new THREE.Vector3()).length() / 2);
        const d = (r / Math.sin(THREE.MathUtils.degToRad(15))) * view.fill;
        cam.position.set(c.x + d * Math.sin(view.az) * Math.cos(view.el), c.y + d * Math.sin(view.el), c.z + d * Math.cos(view.az) * Math.cos(view.el));
        cam.lookAt(c);
        // Long, angled items have an off-centre silhouette in perspective.
        // Frame their projected vertices with seven percent padding per side.
        const fitSilhouette = k === "trunk" || k === "branch" || k === "lanternPost";
        if (fitSilhouette) {
          cam.updateMatrixWorld();
          const bounds = new THREE.Box2(), v = new THREE.Vector3(), xy = new THREE.Vector2();
          m.traverse(o => {
            if (!o.isMesh) return;
            const pos = o.geometry.getAttribute("position");
            for (let i=0; i<pos.count; i++) {
              v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).project(cam);
              bounds.expandByPoint(xy.set(v.x, v.y));
            }
          });
          const middle = bounds.getCenter(new THREE.Vector2());
          const scale = bounds.getSize(xy);
          const span = Math.max(scale.x, scale.y) / 1.72;
          cam.setViewOffset(w,h,w*(1+middle.x-span)/2,h*(1-middle.y-span)/2,w*span,h*span);
        }
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scl, cam);
        if (fitSilhouette) cam.clearViewOffset();
        renderer.clippingPlanes=planes;
        renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
        const img = cx.createImageData(w, h);
        for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
        cx.clearRect(0, 0, w, h);
        cx.putImageData(img, 0, 0);
        if (!px.some((x, i) => i % 4 === 3 && x > 0)) throw new Error("Empty preview for " + k);
        out[k] = cv.toDataURL("image/png").split(",")[1];
        scl.remove(m);
      }
      renderer.setRenderTarget(previous);
      renderer.setClearColor(color, alpha);
      rt.dispose();
      return out;
    }
    const costs = {};
    const result = {
      costs,
      items: renderPictures(items, k => {
        const model = pickup(k);
        // Show the cut face of the log and the silhouette of the fork.
        model.rotation.y += k === "trunk" ? -.04 : k === "branch" ? -.18 : .6;
        return model;
      }, 160, 160, { az: .69, el: .52, fill: 1.05 }),
      plans: renderPictures(plans, id => {
        const { group, pieces } = game.build.structure(id);
        const total = { branch: 0, stone: 0, log: 0 };
        for (const { needs, qty } of pieces) total[needs] += qty;
        costs[id] = total;
        return group;
      }, 288, 216, { az: .75, el: .42, fill: .92 }),
    };
    const gl = renderer.getContext();
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error("WebGL error while rendering the previews");
    return result;
  });
  await writeFile("app/lib/game/buildCosts.json", JSON.stringify(costs, null, 2) + "\n");
  const versions = {};
  for (const [kind, entries] of Object.entries(pictures)) {
    const dir = resolve("public/game/previews", kind);
    await mkdir(dir, { recursive: true });
    for (const [key, data] of Object.entries(entries)) {
      if (!/^[a-zA-Z0-9_-]+$/.test(key)) throw new Error("Invalid preview name");
      const bytes = Buffer.from(data, "base64");
      versions[kind + "/" + key] = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
      await writeFile(resolve(dir, key + ".png"), bytes);
    }
    console.log(`Rendered ${Object.keys(entries).length} ${kind}`);
  }
  await writeFile("app/lib/game/previewVersions.json", JSON.stringify(versions, Object.keys(versions).sort(), 2) + "\n");
} finally {
  await browser.close();
}
