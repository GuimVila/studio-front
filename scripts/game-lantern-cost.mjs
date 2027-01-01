// Fixed field, 6-post, charcoal camp, snow well or mill scene, same quality, camera position and hour on both revisions.
// node scripts/game-lantern-cost.mjs PORT [output-file-prefix] [--mill|--well|--trail|--camp|--fires|--fields] [--paired]
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const fields = process.argv.includes('--fields');
const fires = process.argv.includes("--fires");
const camp = process.argv.includes("--camp");
const trail = process.argv.includes("--trail");
const atWell = camp || trail || process.argv.includes("--well");
const station = camp ? [191.32,-600.03] : trail ? [471.5,-363.9] : [482,-359.5];
const atMill = process.argv.includes("--mill");
const dest = process.argv.slice(3).find((arg) => !arg.startsWith("--"));
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on("pageerror", (e) => console.log("error", e.message.slice(0, 200)));
  p.setDefaultTimeout(280000);
  await p.addInitScript(([mill,well,station,fires,fields]) => {
    localStorage.setItem("game-graphics", "high");
    const builds = mill || well ? [] : fields ? Array.from({length:6}, (_, i) => ({
      id: 'field' + i, bp: 'field', built: 4, rot: 0,
      x: -102.5 + (i % 2 === 0 ? -3.2 : 3.2), z: 246.8 - 4.7 * (i >> 1),
      field: { width: 5, rows: i % 2 ? ['flax','carrot','carrot','flax'] : ['wheat','wheat','wheat','wheat'] },
      ripeAt: Date.now()-60000,
    })) : Array.from({ length: 6 }, (_, i) => ({
      id: "lamp" + i,
      bp: fires ? "torch" : "lanternPost",
      x: -102.5 + (i % 2 === 0 ? -2 : 2),
      z: 247.2 - 5.3 * (i >> 1),
      rot: i % 2 === 0 ? 0 : Math.PI,
      built: 2,
    }));
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        pets: [],
        builds,
        pos: well ? station : mill ? [16,338.3] : [-102.5, 249.6],
        following: -1,
        health: 100,
        bodyEnergy: 100,
      }),
    );
  },[atMill,atWell,station,fires,fields]);
  await p.goto(
    "http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  console.log("page");
  await p.waitForFunction(
    () => window.__game?.build && !window.__game.loading.value,
  );
  console.log("loaded");
  await p.locator(".game__editor .game__btn--primary").click();
  await p.waitForFunction(() => window.__game.pp());
  await p.waitForTimeout(1400);

  const measures = {};
  for (const hour of [13, 22]) {
    let data = await p.evaluate(async ([h,mill,well,station,camp,fires,fields]) => {
      const g = window.__game,
        x = well ? station[0] : mill ? 16 : -102.5,
        z = well ? station[1] : mill ? 338.3 : 249.6;
      g.sky(h);
      g.hour(h);
      g.weather(null);
      g.snow(0);
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
        dir: Math.PI,
      });
      if(fields) g.cam(0,.41,7.6);
      else if(camp) g.cam(Math.atan2(.80,.60),.145,6.6);
      else if(well) g.cam(Math.atan2(-12,-5),.22,7);
      else if(mill) g.cam(-1.08,0.16,5.3);
      else g.cam(0.06, 0.24, 5.3);
      const wait = () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => resolve(performance.now())),
        );
      for (let i = 0; i < 120; i++) await wait();
      const attrs = [];
      if (fires) {
        for (const site of g.build.sites) {
          site.fire.group.traverse(o => {
            if (o.isPoints) attrs.push(...Object.values(o.geometry.attributes));
          });
        }
        if (g.build.sites.length !== 6 || !attrs.length) throw Error("Expected six active fires");
      }
      const revisions = () => attrs.reduce((n,a) => n + a.version,0);
      const start = revisions();
      const frameSamples = [],
        windows = [];
      for (let i = 0; i < 6; i++) {
        let a = await wait(),
          t0 = a;
        for (let n = 0; n < 128; n++) {
          let b = await wait();
          frameSamples.push(b - a);
          a = b;
        }
        windows.push(+(128000 / (a - t0)).toFixed(2));
      }
      let meshes = 0,
        tris = 0,
        lit = 0;
      const roots = camp ? [g.scene().getObjectByName("Charcoal camp")] : well ? [g.scene().getObjectByName("Pou de neu")] : mill ? [g.scene().getObjectByName("Water-powered sawmill")] : g.build.sites.map(s=>s.s.group);
      let sprayVersion;
      for (const obj of roots)
        obj.traverseVisible((o) => {
          if (mill && o.isPoints && o.geometry.attributes.position.count===84)
            sprayVersion = o.geometry.attributes.position.version;
          if (o.isMesh) {
            meshes++;
            tris +=
              (o.isInstancedMesh ? o.count : 1) * (o.geometry.index?.count ??
                o.geometry.attributes.position.count) / 3;
          }
          if (o.isPointLight && o.intensity > 0.001) lit++;
        });
      const gl = g.gl().getContext(),
        ext = gl.getExtension("WEBGL_debug_renderer_info");
      frameSamples.sort((a, b) => a - b);
      return {
        windows,
        meanFPS: +(
          (1000 * frameSamples.length) /
          frameSamples.reduce((a, b) => a + b, 0)
        ).toFixed(2),
        medianMs: +frameSamples[384].toFixed(2),
        p95: +frameSamples[729].toFixed(2),
        particleWrites: fires ? revisions()-start : undefined,
        sprayVersion,
        meshes,
        lit,
        tris,
        level: g.level(),
        size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        night: g.sky(h).night,
        frameSamples,
      };
    }, [hour,atMill,atWell,station,camp,fires,fields]);
    const { frameSamples, ...result } = data;
    console.log(hour, result);
    if (frameSamples.length !== 768 || data.level !== 0 || !data.meshes || (atMill && data.sprayVersion===undefined))
      throw new Error("Unexpected sampling configuration");
    measures[hour] = data;
    if (!dest) continue;
    await writeFile(dest + ".json", JSON.stringify(measures));
    await p.screenshot({ path: dest + hour + ".jpg", quality: 95 });
  }
  // Paired run: alternate individual rows and completed batches without
  // changing time of day, crop geometry, simulation, resolution or camera.
  if(fields && process.argv.includes("--paired")){
    const result=await p.evaluate(async()=>{
      const g=window.__game;
      const fields=g.build.sites.map(s=>{
        const root=s.s.group;
        const batch=root.getObjectByName("Finished field");
        if(!batch)throw Error("Expected a mature field");
        return mode=>{
          for(const row of root.children)row.visible=row===batch?mode:!mode;
        };
      });
      const wait=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
      const data={};
      for(const h of [13,22]){
        g.sky(h);g.hour(h);g.weather(null);g.snow(0);
        const series=[[],[]],samples=[[],[]];
        for(const mode of [0,1,1,0,1,0,0,1,0,1,1,0]){
          fields.forEach(toggle=>toggle(Boolean(mode)));
          for(let i=0;i<30;i++)await wait();
          let a=await wait(),t0=a;
          for(let i=0;i<128;i++){let b=await wait();samples[mode].push(b-a);a=b}
          series[mode].push(+(128000/(a-t0)).toFixed(2));
        }
        if(g.level()!==0 || g.gl().getContext().drawingBufferWidth!==1280)throw Error("level changed");
        data[h]=samples.map((v,i)=>{
          v.sort((a,b)=>a-b);
          return {meanFPS:+(768000/v.reduce((a,b)=>a+b)).toFixed(2),medianMs:+v[384].toFixed(2),p95:+v[729].toFixed(2),windows:series[i]};
        });
      }
      fields.forEach(toggle=>toggle(true));
      return data;
    });
    console.log("paired",JSON.stringify(result));
    if(dest)await writeFile(dest+"-paired.json",JSON.stringify(result));
  }
  if(fields && dest){
    await p.evaluate(async()=>{
      const g=window.__game;
      const [x,z]=g.places().find(s=>s.id==='fonaments/1').pos;
      g.sky(13);g.hour(13);g.weather(null);g.snow(0);
      Object.assign(g.player,{x:x+9.3,z:z+13.8,y:g.heightAt(x+9.3,z+13.8),grounded:true,vy:0,dir:Math.PI});
      g.cam(.18,.15,5.6);
      for(let i=0;i<180;i++)await new Promise(r=>requestAnimationFrame(r));
    });
    await p.screenshot({path:dest+'-masia.jpg',quality:94});
  }
} finally {
  await browser.close();
}
