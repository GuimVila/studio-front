// Local Nuxt dev server. Run node scripts/game-sawmill.mjs PORT [captures].
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
});
const errors = [];
const take = async (name) => {
  if (process.argv[3])
    await page.screenshot({
      path: join(process.argv[3], name + ".jpg"),
      quality: 95,
    });
};
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (/Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(m.text());
});
const button = (name) => page.getByRole("button", { name });
const saved = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")));
const aim = async (x, z, az = 0, dist = 6) => {
  await page.evaluate(
    ([x, z, az, d]) => {
      const g = window.__game;
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        dir: Math.PI,
        vy: 0,
        grounded: true,
        goal: null,
      });
      g.cam(az, 0.24, d);
    },
    [x, z, az, dist],
  );
  await page.waitForTimeout(1400);
};
const hour = async (h) =>
  page.evaluate((h) => {
    const g = window.__game;
    g.weather(null);
    g.snow(0);
    g.sky(h);
    g.hour(h);
  }, h);
async function open(first) {
  page.setDefaultTimeout(300000);
  await page.goto(
    "http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForFunction(
    () => window.__game?.build && !window.__game.loading.value,
  );
  if (first) await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  console.log("world loaded");
  await hour(22);
  page.setDefaultTimeout(28000);
}
const plan = page
  .locator(".game__plan-card")
  .filter({ hasText: "Camí de taulons" });
const panel = page.locator("dialog.saw");
const key = (k) => page.keyboard.press(k);
try {
  await page.addInitScript(() => {
    if (localStorage.getItem("game-survival-v1")) return;
    localStorage.setItem("game-graphics", "high");
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        pos: [-102.54, 249.6],
        pets: [],
        following: -1,
        builds: [],
        logs: 2,
        health: 100,
        bodyEnergy: 100,
      }),
    );
  });
  await open(true);
  await hour(13);
  await key("b");
  await plan.tap();
  assert.ok(await button(/Tria el lloc/).isDisabled());
  await key("Escape");
  console.log("locked");
  await aim(19.95, 335.74, -1.02, 4.6);
  await take("banc");
  await button(/Serra el tauló/).waitFor();
  await key("e");
  await panel.waitFor();
  await take("tall");
  assert.ok(
    await panel.evaluate(
      (el) =>
        Math.abs(
          el.getBoundingClientRect().left * 2 + el.offsetWidth - innerWidth,
        ) < 3,
    ),
  );
  if (await button(/Ajust manual/).isVisible()) {
    await page.waitForFunction(() => {
      const cursor = document.querySelector("dialog.saw svg>g:last-child");
      const x = cursor.transform.baseVal.getItem(0).matrix.e;
      return Math.abs(x - (24 + 552 * 0.24)) < 26;
    });
    await key("e");
    await panel.getByText(/1 \/ 3 talls/).waitFor();
    console.log("moving tooth");
  }
  await key("Escape");
  await panel.waitFor({ state: "detached" });
  assert.ok(!(await saved()).sawBest);
  console.log("cancelled");
  await button(/Serra el tauló/).tap();
  await panel.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  const manual = button(/Ajust manual/);
  if (await manual.isVisible()) await manual.tap();
  // Read the drawn tooth, without touching the game state.
  const cursor = () =>
    panel
      .locator("svg>g")
      .last()
      .evaluate((g) => (g.transform.baseVal.getItem(0).matrix.e - 24) / 552);
  const moveTo = async (mark) => {
    let steps = Math.round((mark - (await cursor())) / 0.04);
    for (let i = 0; i < Math.abs(steps); i++)
      await key(steps < 0 ? "ArrowLeft" : "ArrowRight");
  };
  await moveTo(0.95);
  await key("e");
  assert.match(await panel.innerText(), /Més a l’esquerra/);
  await page.waitForTimeout(510);
  assert.ok(!(await saved()).sawBest);
  for (const [i, target] of [0.24, 0.52, 0.8].entries()) {
    await moveTo(target);
    if (i === 1) {
      await take("vertical");
      assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth));
      await button(/^Talla/).tap();
    } else await key("e");
    await page.waitForTimeout(525);
  }
  const score = (await saved()).sawBest;
  console.log("score", score);
  assert.equal(score, 300);
  await page.setViewportSize({ width: 1366, height: 768 });
  await take("premi");
  await button(/Veure el plànol/).tap();
  assert.equal(await plan.getAttribute("aria-pressed"), "true");
  assert.ok(await button(/Tria el lloc/).isEnabled());
  await key("Escape");
  await aim(-102.54, 249.6, 0.48, 6);
  await key("b");
  await plan.tap();
  await button(/Tria el lloc/).tap();
  await button(/Col·loca-ho aquí/).waitFor();
  const loc = await page.evaluate(() => window.__game.place.at());
  console.log("placement", loc);
  assert.equal(loc.why, "");
  await button(/Col·loca-ho aquí/).tap();
  await aim(loc.x, loc.z + 1.95);
  await page.keyboard.down("e");
  await page.waitForFunction(() =>
    window.__game.build.sites.some(
      (s) => s.bp === "boardwalk" && s.built === 2,
    ),
  );
  await page.keyboard.up("e");
  await page.waitForTimeout(1100);
  assert.equal((await saved()).logs, 0);
  await aim(loc.x - 1, loc.z + 3.1, -0.28, 4);
  await page.evaluate(() => window.__game.cam(-0.28, 0.56, 4.7));
  await page.waitForTimeout(1300);
  await take("cami");
  await open(false);
  assert.equal((await saved()).sawBest, score);
  assert.ok(
    await page.evaluate(() =>
      window.__game.build.sites.some(
        (s) => s.bp === "boardwalk" && s.built === 2,
      ),
    ),
  );
  await key("b");
  await plan.tap();
  assert.ok(await button(/Tria el lloc/).isEnabled());
  assert.deepEqual(errors, []);
  console.log("unlocked, built and persisted");
} catch (e) {
  console.error(e, errors);
  await take("diagnosi");
  throw e;
} finally {
  await browser.close();
}
