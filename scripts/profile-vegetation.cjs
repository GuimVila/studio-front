const { chromium } = require("playwright"),
  fs = require("node:fs"),
  os = require("node:os");
// Local Nuxt dev server, Chrome and Playwright. Example:
// node scripts/profile-vegetation.cjs /tmp/forest http://127.0.0.1:3000
// Output contains frame timestamps, callback duration and sampled asynchronous
// GPU timer results in ms. Collect video separately from all three passes.
const output = process.argv[2] || "profile-vegetation";
const url = new URL(
  "/resources/joc",
  process.argv[3] || "http://127.0.0.1:3000",
);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  throw Error("Use a local dev server");
const assert = require("node:assert/strict");
(async () => {
  let b = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--enable-webgl-developer-extensions",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log("ERROR", e.stack?.slice(0, 1200));
    });
    p.on("console", (m) => {
      if (m.type() === "error" || /WebGL.*(ERROR|INVALID)/.test(m.text())) {
        errors.push(m.text());
        console.log(m.text().slice(-1350));
      }
    });
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url().slice(0, 164));
    });
    p.setDefaultTimeout(180000);
    await p.addInitScript(() => {
      localStorage.setItem("game-graphics", "high");
      let s = 86546;
      Math.random = () =>
        (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    });
    await p.addInitScript(() => {
      const RealDate = Date;
      const t = RealDate.parse("2026-12-30T13:00:00Z");
      window.Date = class extends RealDate {
        constructor(...a) {
          if (a.length) super(...a);
          else super(t);
        }
        static now() {
          return t;
        }
      };
    });
    // Time the actual game callback. GPU queries are read only after completion.
    await p.addInitScript(() => {
      const original = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) =>
        original((t) => {
          const m = window.frames31;
          if (!m || !/=>\s*loop\(/.test(cb.toString())) return cb(t);
          const { gl, ext, pending } = m;
          if (ext && gl.getParameter(ext.GPU_DISJOINT_EXT)) {
            for (const q of pending) gl.deleteQuery(q);
            pending.length = 0;
            m.disjoint++;
          }
          if (ext)
            while (
              pending.length &&
              gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)
            ) {
              const q = pending.shift();
              m.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
              gl.deleteQuery(q);
            }
          const q =
            ext &&
            m.times.length % 5 === 0 &&
            pending.length < 12 &&
            gl.createQuery();
          if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          m.times.push(t);
          const start = performance.now();
          try {
            return cb(t);
          } finally {
            m.cpu.push(performance.now() - start);
            if (q) {
              gl.endQuery(ext.TIME_ELAPSED_EXT);
              pending.push(q);
            }
          }
        });
    });
    await p.goto(url.href, { waitUntil: "domcontentloaded" });
    for (let attempt = 0; attempt < 3; attempt++) {
      let stale = false;
      const onResponse = (r) => {
        if (r.status() === 504) stale = true;
      };
      p.on("response", onResponse);
      try {
        for (let j = 0; j < 230 && !stale; j++) {
          if (
            await p
              .evaluate(
                () =>
                  !!(
                    window.__game &&
                    !window.__game.loading.value &&
                    window.__game.pp()
                  ),
              )
              .catch(() => false)
          )
            break;
          if (j % 30 === 0) console.log("load", j);
          await p.waitForTimeout(1000);
        }
        if (
          !stale &&
          (await p
            .evaluate(
              () =>
                !!(
                  window.__game &&
                  !window.__game.loading.value &&
                  window.__game.pp()
                ),
            )
            .catch(() => false))
        )
          break;
        if (attempt === 2) throw new Error("dev setup");
        console.log("reloading Vite", stale);
        await p.waitForTimeout(2400);
        await p.reload({ waitUntil: "domcontentloaded" });
      } finally {
        p.off("response", onResponse);
      }
    }
    console.log("ready");
    await p.evaluate(() => {
      let g = window.__game;
      g.sky(14);
      g.hour(14);
    });
    await p.waitForTimeout(1200);
    await p.locator(".game__editor .game__btn--primary").click();
    await p.waitForTimeout(2000);
    await p.addStyleTag({
      content:
        "body *:not(:has(.game)):not(.game):not(.game *){visibility:hidden!important}",
    });

    const device = await p.evaluate(() => {
      let g = window.__game,
        gl = g.gl().getContext(),
        ext = gl.getExtension("WEBGL_debug_renderer_info");
      return [
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        g.level(),
        ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "anonymous",
      ];
    });
    console.log(device);
    const set = async (x, z, az, t, d, h = 14) => {
      await p.evaluate(
        ([x, z, a, t, d, h]) => {
          let g = window.__game;
          Object.assign(g.player, {
            x,
            z,
            y: g.axe.surfaceHeight(x, z),
            dir: a + Math.PI,
            vy: 0,
            grounded: true,
          });
          g.cam(a, t, d);
          g.sky(h);
          g.hour(h);
        },
        [x, z, az, t, d, h],
      );
      await p.waitForTimeout(2100);
    };
    const routes = [
      ["bosc", 480, -360, 1.08, 0.15, 7],
      ["prat", -17.8, 284.3, -2.62, 0.105, 7],
      ["riba", -6, 312, -1.67, 0.16, 6],
    ];
    const data = { device, errors, rows: [], load: os.loadavg() };
    for (const [name, ...args] of routes) {
      await set(...args);
      const row = await p.evaluate(async ([x, z, a]) => {
        const g = window.__game,
          gl = g.gl().getContext(),
          ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
        const m = (window.frames31 = {
          gl,
          ext,
          gpu: [],
          cpu: [],
          times: [],
          pending: [],
          disjoint: 0,
        });
        const place = (d) => {
          const px = x - Math.sin(a) * d,
            pz = z - Math.cos(a) * d;
          Object.assign(g.player, {
            x: px,
            z: pz,
            y: g.axe.surfaceHeight(px, pz),
            vy: 0,
            grounded: true,
          });
        };
        await new Promise((resolve) => {
          let start;
          function move(t) {
            start ??= t;
            const f = Math.min(2, (t - start) / 4000);
            place(24 * (1 - Math.abs(1 - f)));
            if (f < 2) requestAnimationFrame(move);
            else resolve();
          }
          requestAnimationFrame(move);
        });
        window.frames31 = null;
        for (const q of m.pending) gl.deleteQuery(q);
        return {
          times: m.times,
          gpu: m.gpu,
          cpu: m.cpu,
          ext: !!ext,
          disjoint: m.disjoint,
          gl: gl.getError(),
          level: g.level(),
        };
      }, args);
      const fps =
        (1000 * (row.times.length - 1)) / (row.times.at(-1) - row.times[0]);
      data.rows.push({ name, ...row, fps });
      console.log(name, fps, row.times.length, row.ext, row.gl, row.gpu.length);
      fs.writeFileSync(output + ".json", JSON.stringify(data));
    }
    if (!process.argv.includes("--no-video")) {
      const args = routes[1].slice(1);
      await set(...args);
      const clip = await p.evaluate(async ([x, z, a]) => {
        const g = window.__game,
          c = g.gl().domElement,
          stream = c.captureStream(30);
        const rec = new MediaRecorder(stream, {
          mimeType: "video/webm;codecs=vp9",
          videoBitsPerSecond: 9400000,
        });
        const chunks = [];
        rec.ondataavailable = (e) => chunks.push(e.data);
        const done = new Promise((resolve) => (rec.onstop = resolve));
        rec.start();
        await new Promise((resolve) => {
          let start;
          function move(t) {
            start ??= t;
            const f = Math.min(1, (t - start) / 8500),
              d = 28 * f,
              px = x - Math.sin(a) * d,
              pz = z - Math.cos(a) * d;
            Object.assign(g.player, {
              x: px,
              z: pz,
              y: g.axe.surfaceHeight(px, pz),
              vy: 0,
              grounded: true,
            });
            if (f < 1) requestAnimationFrame(move);
            else resolve();
          }
          requestAnimationFrame(move);
        });
        rec.stop();
        await done;
        stream.getTracks().forEach((t) => t.stop());
        const fd = new FileReader();
        return await new Promise((resolve) => {
          fd.onload = () => resolve(fd.result.split(",")[1]);
          fd.readAsDataURL(new Blob(chunks));
        });
      }, args);
      fs.writeFileSync(output + ".webm", Buffer.from(clip, "base64"));
    }
    assert.ok(data.rows.every((row) => row.times.length > 5 && !row.gl));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
