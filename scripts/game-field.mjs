// Run with the local Nuxt server and Playwright installed. Only advance
// calendar time; animation, interaction and rendering run on the game clock.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
});
const errors = [];
const shot = async (name) => {
  if (process.argv[3] && process.argv[3] !== "--sun")
    await page.screenshot({
      path: process.argv[3] + "/" + name + ".jpg",
      quality: 94,
    });
};
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message.slice(0, 200));
});
page.on("console", (m) => {
  if (m.type() === "error") console.error(m.text().slice(0, 180));
});
// Add --sun to exercise the mixed plot and the hive instead of the loom.
const sun = process.argv.includes("--sun");
const base = Date.parse("2026-12-30T13:00:00Z");
const clock = (ms) => page.clock.setFixedTime(new Date(base + ms));
const save = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")));
const press = (name) => page.getByRole("button", { name });
const stand = async (x, z, az = 0.48, d = 6) => {
  await page.evaluate(
    ([x, z, az, d]) => {
      const g = window.__game;
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
        dir: Math.PI,
      });
      g.cam(az, 0.44, d);
    },
    [x, z, az, d],
  );
  await page.waitForTimeout(1400);
};
async function enter(first) {
  page.setDefaultTimeout(360000);
  const r = await page.goto(
    "http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  assert.ok(r.ok());
  console.log("loaded page");
  await page.waitForFunction(
    () => window.__game?.build && !window.__game.loading.value,
  );
  console.log("loaded world");
  if (first) await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  await page.evaluate(() => {
    const g = window.__game;
    g.sky(13.66);
    g.hour(13.66);
    g.weather(null);
    g.snow(0);
  });
  page.setDefaultTimeout(65000);
  await page.waitForTimeout(1600);
}
try {
  await clock(0);
  await page.addInitScript((sun) => {
    if (
      location.hostname !== "127.0.0.1" ||
      localStorage.getItem("game-survival-v1")
    )
      return;
    localStorage.setItem("game-graphics", "high");
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        builds: sun
          ? [
              {
                id: "hive",
                bp: "hive",
                x: -98.52,
                z: 246.6,
                rot: 0,
                built: 3,
                ripeAt: Date.now() + 90000,
              },
            ]
          : [
              { id: "oven", bp: "campfire", x: -95, z: 249, rot: 0, built: 3 },
              { id: "loom", bp: "loom", x: -100, z: 257, rot: 0, built: 2 },
            ],
        pos: [-102.54, 249.6],
        health: 75,
        bodyEnergy: 70,
        branches: 24,
        bucketFull: true,
      }),
    );
  }, sun);
  await enter(true);
  const cell = (i) => page.locator('[data-field-cell="' + i + '"]');
  const tab = page.getByRole("tab", { name: "Camps" });
  await page.keyboard.press("b");
  await tab.tap();
  assert.ok(
    await page
      .locator('select[aria-label="Conreu del rengle 1"] option[value="flax"]')
      .evaluate((o) => o.disabled && o.textContent.includes("Per descobrir")),
  );
  assert.ok(
    await page
      .locator(
        'select[aria-label="Conreu del rengle 1"] option[value="sunflower"]',
      )
      .evaluate((o) => o.disabled),
  );
  await page.locator("#game-build .game__close").tap();
  if (sun) {
    const [x, z] = await page.evaluate(
      () => window.__game.places().find((p) => p.id === "fonaments/1").pos,
    );
    await stand(x + 9.7, z + 12, 0, 5.8);
    await shot("masos");
    assert.ok(!(await save()).granary?.sunSeed);
    await page.keyboard.down("w");
    try {
      await page.waitForFunction(
        () =>
          JSON.parse(localStorage.getItem("game-survival-v1")).granary?.sunSeed,
      );
    } finally {
      await page.keyboard.up("w");
    }
    await stand(x + 10.18, z + 6.85, -0.22, 4.35);
    await shot("llavors");
    console.log("sunflowers unlocked on foot");
  } else {
    await stand(-278.15885, -192.01349);
    assert.equal((await save()).granary.seed, true);
    await stand(-276.45, -192.01349, 0.15, 5);
    await shot("lli");
    console.log("found seeds");
  }
  await stand(-102.54, 249.6);
  await page.keyboard.press("b");
  await tab.tap();
  await cell(19).dragTo(cell(0));
  assert.equal(
    await page.locator("[data-field-cell][aria-pressed=true]").count(),
    20,
  );
  await cell(12).tap();
  await cell(0).tap();
  assert.equal(
    await page.locator("[data-field-cell][aria-pressed=true]").count(),
    9,
  );
  await page
    .getByLabel("Conreu del rengle 3")
    .selectOption(sun ? "sunflower" : "flax");
  await page.waitForTimeout(1600);
  await shot("plànol");
  await press(/Tria el lloc/).tap();
  await page.waitForTimeout(1200);
  const at = () => page.evaluate(() => window.__game.place.at());
  if ((await at()).why) await press(/Busca/).first().tap();
  await press(/Col·loca-ho aquí/).waitFor();
  const loc = await at();
  console.log(loc);
  await press(/Col·loca-ho aquí/).tap();
  await stand(loc.x + 1.65, loc.z + 2.45, 0.07, 7.3);
  await page.keyboard.down("e");
  await page.waitForFunction(
    () => window.__game.build.sites.find((s) => s.bp === "field")?.built === 3,
  );
  await page.keyboard.up("e");
  await page.waitForTimeout(1800);
  const site = async () => (await save()).builds.find((s) => s.bp === "field");
  assert.deepEqual((await site()).field, {
    width: 3,
    rows: ["wheat", "carrot", sun ? "sunflower" : "flax"],
  });
  assert.equal((await save()).branches, 18);
  await shot("sembrat");
  await press(/Rega l’hort/).tap();
  assert.equal((await site()).ripeAt, base + 90000);
  console.log("built and watered");
  await clock(90001);
  await press(/Cull el camp/).waitFor();
  await page.waitForTimeout(3900);
  await shot("madur");
  if (sun) {
    await stand(-98.52, 248.21, 0.66, 5.6);
    await press(/Recull dos pots de mel/).waitFor();
    await page.waitForFunction(()=>window.__game.build.sites.find(s=>s.id==="hive").s.group.getObjectByName("Sunflower honey").visible);
    await shot("abelles");
    await page.keyboard.press("e");
    await press(/Recull dos pots de mel/).waitFor({ state: "hidden" });
    assert.equal((await save()).pantry.honey, 2);
    await stand(loc.x + 1.24, loc.z + 2.42, -0.45, 5.9);
    await press(/Canvia la sembra/).tap();
    await page.getByLabel("Conreu del rengle 3").selectOption("wheat");
    await press(/Cull i torna a sembrar/).tap();
    assert.equal((await save()).pantry.pips, 3);
    assert.deepEqual((await site()).field.rows, ["wheat", "carrot", "wheat"]);
    await page.keyboard.press("i");
    await press(/Grapats de pipes/).tap();
    await shot("pipes");
    await page.locator(".game__slot[aria-pressed=true]").waitFor();
    await page
      .getByRole("button", { name: "Menja", exact: true })
      .filter({ visible: true })
      .last()
      .tap();
    await page.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("game-survival-v1")).pantry.pips === 2,
    );
    console.log("ate sunflower seeds and rotated");
    await enter(false);
    assert.equal((await save()).granary.sunSeed, true);
    assert.equal((await save()).pantry.pips, 2);
    assert.equal((await save()).pantry.honey, 2);
    await clock(270005);
    await stand(-98.52, 248.21, 0.66, 5.6);
    assert.equal(await page.evaluate(()=>window.__game.build.sites.find(s=>s.id==="hive").s.group.getObjectByName("Sunflower honey").visible),false);
    await press(/Recull la mel/).tap();
    assert.equal((await save()).pantry.honey, 3);
    console.log("ordinary yield restored after replant and reload");
  } else {
    await press(/Canvia la sembra/).tap();
    await page.getByLabel("Conreu del rengle 1").selectOption("carrot");
    await press(/Cull i torna a sembrar/).tap();
    assert.deepEqual((await site()).field.rows, ["carrot", "carrot", "flax"]);
    assert.deepEqual((await save()).granary, {
      wheat: 3,
      carrot: 3,
      flax: 3,
      seed: true,
      sunSeed: false,
      linen: false,
    });
    await stand(-95, 251);
    await press(/Fes pa/).tap();
    assert.equal((await save()).pantry.bread, 1);
    await stand(-100, 259);
    await press(/Teixeix una bufanda/).tap();
    assert.equal((await save()).granary.linen, true);
    await page.waitForTimeout(1400);
    await shot("bufanda");
    console.log("rotated crops, baked and wove");
    await enter(false);
    await stand(loc.x, loc.z + 2.5);
    assert.equal((await save()).granary.wheat, 1);
    assert.equal((await save()).granary.linen, true);
    assert.equal((await site()).field.rows[0], "carrot");
    await clock(270001);
    await press(/Cull el camp/).tap();
    assert.equal((await save()).granary.carrot, 9);
    assert.equal((await save()).granary.flax, 3);
    const goat = await page.evaluate(() => {
      const f = window.__game.fauna.find(
        (a) => a.flock !== undefined && !a.pen,
      );
      return [f.x, f.z];
    });
    await stand(goat[0], goat[1] + 4);
    await press(/Guia el ramat/).tap();
    assert.equal((await save()).granary.carrot, 8);
    await page.waitForFunction(() =>
      window.__game.fauna.some(
        (a) =>
          a.flock !== undefined &&
          Math.hypot(
            a.x - window.__game.player.x,
            a.z - window.__game.player.z,
          ) < 3.3,
      ),
    );
    console.log("guided a herd");
  }
  assert.deepEqual(errors, []);
  console.log("reload, next cycle");
} catch (e) {
  console.log(
    await page
      .evaluate(() => document.body.innerText.slice(-680))
      .catch(() => ""),
  );
  await shot("diagnosi");
  throw e;
} finally {
  await browser.close();
}
