// Run against the local dev server with Playwright and Chrome installed.
// Opens the catalogue before entering the house, deliberately warming Vue's
// cached result. Every step after the initial fixture uses game controls.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__game?.build && !window.__game.loading.value, null, { timeout: 180000 });
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  await page.evaluate(() => {
    const g = window.__game,
      x = -102.54,
      z = 247.2;
    g.devPut("cabin", x, z);
    delete g.build.sites.at(-1).owner;
    // A previous worksite is much closer to the door than the new bed.
    g.devPut("table", x + 1.91, z + 0.7);
    const table = g.build.sites.at(-1);
    delete table.owner;
    table.built = 0;
    g.refreshSite(table);
    g.build.give(24, 18, 22);
    Object.assign(g.player, { x, z: z + 6.6, y: g.heightAt(x, z + 6.6), grounded: true, vy: 0 });
    g.cam(0, 0.4, 6);
  });
  const button = page.locator(".game__plan-detail button");
  const open = async () => {
    await page.keyboard.press("b");
    await page.locator("#game-build [role=tab]").filter({ hasText: "Mobles" }).click();
    await page.locator(".game__plan-card").filter({ hasText: "Llit" }).click();
  };
  // Typing in any panel must not move the character underneath. Verify
  // both the open state and input after dismissal, not just key dispatch.
  const panel = page.locator(".game__overlay:visible, .game__map:visible");
  const position = () => page.evaluate(() => {
    const {x,z} = window.__game.player;
    return [x,z];
  });
  for (const key of ["l","b","m","h","i"]) {
    await page.keyboard.press(key);
    await panel.first().waitFor({state:"visible"});
    const before = await position();
    await page.keyboard.down("w");
    await page.evaluate(() => new Promise(resolve => {
      let frames = 8;
      function frame() { if (--frames) requestAnimationFrame(frame); else resolve(); }
      requestAnimationFrame(frame);
    }));
    await page.keyboard.up("w");
    const after = await position();
    assert.ok(Math.hypot(before[0]-after[0],before[1]-after[1]) < .02, key);
    await page.keyboard.press("Escape");
    await panel.first().waitFor({state:"hidden"});
  }
  await open();
  assert.ok(await button.isDisabled());
  await page.keyboard.press("Escape");
  await page.keyboard.down("w");
  await page.waitForFunction(() => window.__game.player.z < 249);
  await page.keyboard.up("w");
  await open();
  assert.ok(await button.isEnabled());
  await button.click();
  await page.waitForFunction(() => window.__game.place.at().snapped);
  await page.mouse.click(565, 263);
  const before = await page.evaluate(() => window.__game.place.at());
  await page.keyboard.press("ArrowRight");
  const after = await page.evaluate(() => window.__game.place.at());
  assert.ok(after.x > before.x + 0.1);
  await page.keyboard.press("r");
  await page.waitForFunction(() => window.__game.place.at().turn > 1.55);
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.build.siteNear.value?.bp === "bed");
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.build.sites.at(-1)?.built === 1);
  const materials = () => page.evaluate(() => window.__game.place.mats());
  const paid = await materials();
  const move = page.getByRole("button", { name: "Mou l’obra" });
  await move.click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  assert.deepEqual(await materials(), paid);
  await move.click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.build.siteNear.value?.bp === "bed");
  assert.deepEqual(await materials(), paid);
  assert.equal(await page.evaluate(() => window.__game.build.siteNear.value.built), 1);
  await page.keyboard.down("e");
  await page.waitForFunction(() => window.__game.build.sites.at(-1)?.built === 2);
  await page.keyboard.up("e");
  const bed = () =>
    page.evaluate(() => {
      const { x, z, rot, built, s } = window.__game.build.sites.find((b) => b.bp === "bed");
      return { x, z, rot, built, y: s.group.position.y };
    });
  assert.equal(await page.evaluate(() => window.__game.build.sites.find((st) => st.bp === "table").built), 0);
  const saved = await bed();
  const furnished = await materials();
  assert.deepEqual(furnished, { ...paid, b: paid.b - 3 });
  assert.ok(Math.abs(saved.rot - Math.PI / 2) < 0.01);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__game?.build.sites.some((b) => b.bp === "bed" && b.s), null, { timeout: 180000 });
  assert.deepEqual(await bed(), saved);
  // Even with a table still queued, both finished beds can be picked
  // independently. Furniture belonging to a visitor stays out of the list.
  await page.waitForFunction(() => window.__game.pp() && !window.__game.loading.value);
  await page.evaluate(() => {
    const g = window.__game;
    g.devPut("bed", -100.94, 245.4);
    delete g.build.sites.at(-1).owner;
    g.devPut("shelf", -104.4, 248.5);
  });
  const arrange = async () => {
    await page.keyboard.press("b");
    await page.getByRole("button", {name: "Mou els mobles"}).click();
    await page.waitForFunction(() => document.querySelectorAll(".game__move-target").length === 3);
    assert.equal(await page.getByRole("button", { name: /Mou Prestatge/ }).count(), 0);
    return page.getByRole("button", {name: "Mou Llit 2"});
  };
  const second = await arrange();
  await second.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__game.place.at().x > -101);
  await page.keyboard.press("Escape");
  assert.deepEqual(await bed(), saved);
  const target = await (await arrange()).boundingBox();
  assert.ok(target);
  await page.mouse.move(target.x + target.width / 2 + 9, target.y + target.height / 2);
  await page.mouse.down();
  const grip = await page.evaluate(()=>window.__game.place.at());
  await page.mouse.move(target.x + target.width / 2 + 10, target.y + target.height / 2);
  const afterOnePixel = await page.evaluate(()=>window.__game.place.at());
  assert.ok(Math.hypot(grip.x-afterOnePixel.x,grip.z-afterOnePixel.z)<.04);
  await page.mouse.move(851, 492, {steps: 8});
  assert.equal(await page.evaluate(() => window.__game.place.at().why), "Hi ha un altre moble al mig.");
  await page.mouse.move(854, 278, {steps: 8});
  await page.mouse.up();
  const moved = await page.evaluate(() => window.__game.place.at());
  assert.equal(moved.why, "");
  assert.ok(moved.x > -101 && moved.z < 245.3);
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.build.sites.filter(b => b.bp === "bed").length === 2);
  assert.deepEqual(await bed(), saved);
  assert.deepEqual(await materials(), furnished);
  // At a compact desktop size the old control tray covered the door.
  await page.setViewportSize({width:860,height:540});
  await open();
  await button.click();
  const tray = page.locator(".game__hud--furnish");
  await tray.waitFor();
  assert.ok((await tray.boundingBox()).x > 595);
  await page.mouse.click(508,291);
  await page.getByRole("button",{name:"Busca un lloc lliure"}).click({timeout:5000});
  assert.equal(await page.evaluate(()=>window.__game.place.at().why),"");
  assert.equal(await page.evaluate(()=>window.__game.build.sites.length),5);
  await page.keyboard.press("Escape");
  assert.deepEqual(await materials(),furnished);
  assert.deepEqual(await bed(),saved);
  await page.setViewportSize({width:1440,height:900});
  // Walk up to the outside of the wall next to the unfinished table.
  await page.evaluate(() => {
    const g = window.__game, x = -98.55, z = 247.9;
    Object.assign(g.player, {x, z, y:g.heightAt(x,z), grounded:true, vy:0});
  });
  await page.waitForFunction(() => !window.__game.build.siteNear.value);
  assert.equal(await page.getByRole("button", { name: "Mou l’obra" }).count(), 0);
  // Check that refreshing an unrelated site does not remove a wall,
  // and that removing the wall clears all its old samples.
  const walls = await page.evaluate(()=>{
    const g=window.__game, cabin=g.sites.find(o=>o.bp==="cabin");
    const table=g.sites.find(o=>o.bp==="table");
    // Probe at floor height. From the lower ground outside, the plinth
    // itself now blocks the approach even before the wall goes up.
    g.player.y = cabin.s.group.position.y + .48;
    const phases = [0,8,9,35,0,35];
    return phases.map(n=>{
      cabin.built=n;
      g.refreshSite(cabin);
      g.refreshSite(table);
      return g.hit(cabin.x+3.26,cabin.z);
    });
  });
  assert.deepEqual(walls,[false,false,true,true,false,true]);
  console.log("Picked the second bed by keyboard and drag without changing ownership or reaching through the wall.");
  console.log("Furniture unlocked on entry, adjusted, rotated, prioritised, moved part-built, completed and restored.");
} finally {
  await browser.close();
}
