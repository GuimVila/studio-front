import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// These catalogues live in a Vue page and in the Nuxt rendering layer.
// Check the public assets without spinning up WebGL in the unit tests.
function keys(file, types) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  return types.flatMap(type => {
    const definition = source.match(new RegExp(`type ${type}\\s*=([^;]+);`));
    assert.ok(definition, type);
    return [...definition[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  });
}

const versions = JSON.parse(readFileSync(new URL("../app/lib/game/previewVersions.json", import.meta.url), "utf8"));
for (const [group, ids, width, height] of [
  ["items", keys("../app/pages/resources/joc.vue", ["Item", "Dish", "Food"]), 160, 160],
  ["plans", keys("../app/lib/game/building.ts", ["BlueprintId"]), 288, 216],
]) {
  test(`all ${group} have full-resolution RGBA menu previews`, () => {
    assert.ok(ids.length > 0);
    for (const id of ids) {
      const url = new URL(`../public/game/previews/${group}/${id}.png`, import.meta.url);
      const png = readFileSync(url);
      assert.equal(versions[group + "/" + id], createHash("sha256").update(png).digest("hex").slice(0, 12), id);
      assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a", id);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], [width, height, 8, 6], id);
    }
  });
}

test("every advertised cost and building kit matches the real pieces", async (t) => {
  const { createJiti } = await import("jiti");
  const { fileURLToPath } = await import("node:url");
  const app = fileURLToPath(new URL("../app", import.meta.url));
  const loader = createJiti(import.meta.url, { alias: { "~": app } });
  const { BLUEPRINTS, buildStructure, defaultBuildMaterials, costOf } = await loader.import("../app/lib/game/building.ts");
  // Only the finish-line chequerboard needs a canvas. The geometry and
  // material counts still come from the full model constructors.
  const document = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  t.after(() => {
    if (document) globalThis.document = document;
    else delete globalThis.document;
  });
  const materials = defaultBuildMaterials();
  for (const { id } of BLUEPRINTS) {
    const { pieces } = buildStructure(id, materials);
    const total = { branch: 0, stone: 0, log: 0 };
    for (const { needs, qty } of pieces) total[needs] += qty;
    assert.deepEqual(costOf(id), total, id);
  }
});

test("the shelter opens toward its fire and seats every hearth stone on rotated slopes", async () => {
  const { createJiti } = await import("jiti");
  const { fileURLToPath } = await import("node:url");
  const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
  const { buildStructure, defaultBuildMaterials, SHELTER_FIRE, seatShelterFire, blueprintById } =
    await loader.import("../app/lib/game/building.ts");
  const {group,pieces}=buildStructure("shelter",defaultBuildMaterials());
  const walls=pieces.flatMap(piece=>piece.solid || []);
  assert.ok(walls.length>6);
  assert.ok(walls.some(([x,z,u,v])=>x*u<=0 && z<0 && v<0));
  for (const [x,z,u,v] of walls) {
    if (z>0 && v>0) assert.ok(x*u>0 && Math.min(Math.abs(x),Math.abs(u))>1.3);
  }
  assert.ok(blueprintById.shelter.clears);
  const height=(x,z)=>3+.12*x-.18*z+.008*x*z;
  const stones=group.children.filter(o=>o.userData.hearthStones).flatMap(o=>o.children);
  assert.equal(stones.length,9);
  group.position.set(6,4,8);
  for(const angle of [0,.73,Math.PI,Math.PI/2,0]){
    group.rotation.y=angle;
    seatShelterFire(group,height);
    for(const stone of stones){
      const p=stone.getWorldPosition(stone.position.clone());
      assert.ok(Math.abs(p.y-height(p.x,p.z)-.075)<1e-6);
    }
    const fire=group.localToWorld(group.position.clone().set(0,group.userData.fireY,SHELTER_FIRE));
    assert.ok(Math.abs(fire.y-height(fire.x,fire.z)-.08)<1e-6);
  }
});

test("unfinished walls only block masonry and fences only block posts until connected", async () => {
  const { createJiti } = await import("jiti");
  const { fileURLToPath } = await import("node:url");
  const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
  const { buildStructure, defaultBuildMaterials, blueprintById } = await loader.import("../app/lib/game/building.ts");
  const materials = defaultBuildMaterials();
  for (const id of ["wall", "wallMortar", "wallCapped", "fencePlank", "fenceTurned"]) {
    const { pieces, group } = buildStructure(id, materials);
    const half = blueprintById[id].half[0];
    if (id.startsWith("wall")) {
      assert.deepEqual(pieces[0].solid, [0, 0, -half, 0], id);
      assert.deepEqual(pieces[1].solid, [0, 0, half, 0], id);
    } else {
      assert.deepEqual(pieces[0].solid, [-half, 0, half].map(x => [x, 0, x, 0]), id);
      assert.deepEqual(pieces[1].solid, [-half, 0, half, 0], id);
    }
    let draws = 0;
    group.traverse(o => { if (o.isMesh) draws++; });
    assert.ok(draws <= 2 * pieces.length && draws >= pieces.length, id);
  }
});

test("the dry wall keeps its footing and an opaque core through all four courses", async () => {
  const { createJiti } = await import("jiti");
  const { fileURLToPath } = await import("node:url");
  const { Raycaster, Vector3 } = await import("three");
  const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
  const { buildStructure, defaultBuildMaterials } = await loader.import("../app/lib/game/building.ts");
  const { pieces, group } = buildStructure("wall", defaultBuildMaterials());
  assert.equal(pieces.length, 8);
  assert.ok(pieces.every(p => p.needs === "stone" && p.qty === 3));
  group.updateMatrixWorld(true);
  for (const sign of [-1, 1]) {
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -sign), 0, 2);
    for (let x = -23; x <= 23; x++) {
      for (const y of [-.04, .11, .26, .36, .48, .57, .71, .86]) {
        ray.ray.origin.set(x / 10, y, sign);
        assert.ok(ray.intersectObject(group).length, [sign, x, y].join(", "));
      }
    }
  }
});

test("discarded placement previews release their own buffers once and keep shared stairs and books", async () => {
  const { createJiti } = await import("jiti");
  const { fileURLToPath } = await import("node:url");
  const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
  const { buildStructure, defaultBuildMaterials, showPieces } = await loader.import("../app/lib/game/building.ts");
  const T = await import("three");
  const materials = defaultBuildMaterials();
  for (const id of ["cabin", "wall", "house", "pot", "bed", "shelf", "bridgeWood"]) {
    const preview = buildStructure(id, materials);
    const neighbour = buildStructure(id, materials);
    const shared = new Set(), owned = new Set(), released = [];
    neighbour.group.traverse(o => {
      if (o.isMesh) { shared.add(o.geometry); shared.add(o.material); }
    });
    preview.group.traverse(o => {
      if (o.isMesh && !shared.has(o.geometry)) owned.add(o.geometry);
    });
    const extra = new T.Mesh(new T.BoxGeometry(), materials.wood);
    preview.pieces[0].obj.add(extra);
    shared.add(extra.geometry);
    showPieces(preview, 0, "valid");
    const note = e => released.push(e.target);
    for (const res of [...shared, ...owned]) res.addEventListener("dispose", note);
    preview.dispose();
    preview.dispose();
    assert.ok(owned.size > 0);
    assert.equal(released.length, owned.size, id);
    assert.ok(released.every(g => owned.has(g)) && new Set(released).size === owned.size, id);
    for (const res of [...shared, ...owned]) res.removeEventListener("dispose", note);
  }
});
