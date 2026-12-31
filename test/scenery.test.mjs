import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import * as THREE from "three";
import { plantPatches, plantWindow, cleared, plants } from "../app/lib/game/plantPatches.ts";
import { cellWindow, plantScatter } from "../app/lib/game/plantScatter.ts";
import { ForestDepth } from "../app/lib/game/forestDepth.ts";

const { frameScenery, releaseInstanceBuffers, SUN_LAYER } = await createJiti(import.meta.url).import("../app/lib/game/frameScenery.ts");

const terrain = {
  surfaceHeight: (x, z) => 15 + x * 0.1 - z * 0.02,
  waterSurfaceAt: () => null,
  pathDistance: () => 99,
  riverDistance: () => 99,
  builtNear: () => false,
  woodedAt: () => 0,
};

test("the stone support slope comes from the same three vertices as its height", async () => {
  const { surfaceGrid } = await import("../app/lib/game/surfaceGrid.ts");
  let reads = 0;
  const sample = surfaceGrid((x,z) => { reads++; return x===0 && z===0 ? 6 : 0; });
  const face = { slopeSquared: -1 };
  assert.equal(sample(-1.5,-1.5,face),0);
  assert.equal(face.slopeSquared,0);
  assert.equal(sample(-.5,-.5,face),3);
  assert.equal(face.slopeSquared,18);
  assert.equal(reads,4);
});

test("vegetation uses exact terrain triangles across negative coordinates, wraps and teleports", async () => {
  const { surfaceGrid } = await import("../app/lib/game/surfaceGrid.ts");
  let samples = 0;
  const h = (x,z) => 11.9 + Math.cos(x*.17)*Math.sin(z*.43)*18 + z*.02;
  const sample = surfaceGrid((x,z) => { samples++; return h(x,z); });
  const previous = (x,z) => {
    const a = Math.floor(x/2)*2, b = Math.floor(z/2)*2;
    const u = (x-a)*.5, v = (z-b)*.5;
    return u+v <= 1
      ? (1-u-v)*h(a,b) + u*h(a+2,b) + v*h(a,b+2)
      : (u+v-1)*h(a+2,b+2) + (1-v)*h(a+2,b) + (1-u)*h(a,b+2);
  };
  for (const [x,z] of [[0,0],[.5,.25],[.5,1.5],[1.75,1.625],[.3,.7]]) {
    assert.equal(sample(x,z), previous(x,z));
  }
  assert.equal(samples,4);
  for (const step of [0,128,-128,512,-896,0]) {
    for (let i=0; i<1250; i++) {
      const x = step - 8.25 + 12*Math.sin(i), z = -step + .375 + 21*Math.cos(i/17);
      assert.equal(sample(x,z),previous(x,z));
    }
  }
});

test("the forest floor remembers empty cells but rechecks corners as they enter the circle", () => {
  let queries = 0;
  const sample = cellWindow(5,(i,j,x,z) => {
    queries++;
    if (Math.hypot(i-x,j-z)>2) return undefined;
    return i>0 ? null : [i,j];
  });
  assert.equal(sample(2,2,0,0),undefined);
  assert.equal(sample(2,2,1,1),null);
  assert.equal(sample(2,2,1.5,1.5),null);
  assert.equal(queries,2);
  assert.deepEqual(sample(-3,-3,-3,-3),[-3,-3]);
  assert.deepEqual(sample(-3,-3,-2,-2),[-3,-3]);
  assert.equal(queries,3);
  assert.equal(sample(2,2,1,1),null);
  assert.equal(queries,4);
});

test("large plant grids preserve order, height and fading across corners, caps and long rides", () => {
  const land = {
    heightAt: (x,z) => 4 + .25*x - .5*z,
    builtNear: (x,z) => x > 0 && z < 0 && x < 5,
    waterSurfaceAt: (x,z) => Math.abs(z) < 1 ? 12 : null,
  };
  const radius = 15;
  for (const limit of [7,1500]) {
    let queries = 0;
    const make = () => plantScatter(land,1.7,radius,limit,.91,1,() => { queries++; return .83; });
    const grid = make();
    const read = (sample, x, z) => {
      const entries = [];
      const n = sample(x,z,(index,p,size) => {
        assert.equal(index, entries.length);
        assert.equal(p.y,land.heightAt(p.x,p.z));
        assert.ok(!land.builtNear(p.x,p.z));
        const water = land.waterSurfaceAt(p.x,p.z);
        assert.ok(water === null || p.y >= water+.05);
        const d = Math.hypot(p.x-x,p.z-z);
        assert.ok(d <= radius);
        const t = Math.min(1, (radius-d)/9);
        if (limit === 1500) assert.equal(size,p.size*Math.max(.001,t*t*(3-2*t)));
        assert.ok(size>0 && size<=p.size);
        entries.push([p.x,p.y,p.z,p.turn,p.pick,size]);
      });
      assert.equal(n, entries.length);
      assert.ok(limit === 7 ? n === 7 : n > 40);
      return entries;
    };
    const start = read(grid,0,0);
    queries = 0;
    assert.deepEqual(read(grid,0,0),start);
    assert.equal(queries,0);
    for (const [x,z] of [[5.2,5.1],[-1.95,6.6],[-7,-18],[91,35],[-510,507],[0,0]]) {
      assert.deepEqual(read(grid,x,z),read(make(),x,z));
    }
  }
});

test("a full shrub batch keeps its nearest roots on all sides while crossing the beech woods", () => {
  const land = { heightAt: () => 0, builtNear: () => false, waterSurfaceAt: () => null };
  const make = max => plantScatter(land,4.6,60,max,.5,11,()=>1);
  const shrubs = make(170), all = make(900);
  let previous;
  for (let x=436; x<540; x+=2) {
    const current = new Map(), expected = [];
    all(x,-440,(_,p)=>expected.push(Math.hypot(p.x-x,p.z+440)));
    expected.sort((a,b)=>a-b);
    const n = shrubs(x,-440,(_,p,size)=>{
      const d=Math.hypot(p.x-x,p.z+440);
      assert.ok(d<=expected[169]);
      if (d<30) assert.equal(size,p.size);
      if (previous && !previous.has(p.x)) {
        assert.ok(d>35);
        assert.ok(size < p.size*.45);
      }
      current.set(p.x,size);
    });
    assert.equal(n,170);
    previous=current;
  }
});

test("the understory reuses terrain queries but responds to new floors, radius changes and travel", () => {
  for (const winter of [false, true]) {
    let queries = 0;
    const local = plantWindow({ ...terrain, surfaceHeight: (x,z) => {
      queries++;
      return terrain.surfaceHeight(x,z);
    } }, winter);
    const check = (x,z,r,boxes=[]) => {
      const expected = plantPatches(terrain,x,z,r,boxes,winter);
      assert.deepEqual(local(x,z,r,boxes), expected);
      return expected.length;
    };
    const total = check(0,0,18);
    const initial = queries;
    assert.ok(initial >= total && total > 0);
    assert.ok(check(0,0,18,[[0,0,.4,6,6]]) < total);
    assert.equal(check(0,0,18), total);
    assert.equal(queries, initial);
    check(-1.9,.4,18);
    assert.ok(queries - initial < initial / 3);
    for (const [x,z,r] of [[-42,30,18],[482,-366,18],[-119,-91,14],[0,0,10],[0,0,18]]) check(x,z,r);
  }
});

test("walking between patch cells keeps each overlapping plant in place", () => {
  const a = plantPatches(terrain, 0, 0, 18, [], false),
    b = plantPatches(terrain, -3.3, 1.42, 14, [], false);
  const coords = (ps) =>
    ps
      .filter((p) => Math.hypot(p.x, p.z) < 9)
      .map(({ distance, ...p }) => p)
      .sort((a, b) => a.x - b.x);
  assert.ok(coords(a).length > 20);
  assert.deepEqual(coords(a), coords(b));
  assert.ok(a.every((p, i) => p.y === terrain.surfaceHeight(p.x, p.z) && (i === 0 || p.distance >= a[i - 1].distance)));
});
test("shade, riverbanks and open meadows have different species and seasonal flowering", () => {
  const woods = plantPatches({ ...terrain, woodedAt: () => 1 }, 0, 0, 20, [], false);
  const bank = plantPatches({ ...terrain, riverDistance: () => 4 }, 0, 0, 20, [], false);
  const meadow = (winter) => plantPatches(terrain, 0, 0, 20, [], winter).filter((p) => p.kind === "dandelion_01");
  assert.ok(woods.some((p) => p.kind === "dead_tree_trunk"));
  assert.ok(!woods.some((p) => p.kind === "dandelion_01"));
  assert.deepEqual(new Set(bank.map((p) => p.kind)), new Set(["nettle_plant", "fern_02"]));
  assert.ok(meadow(false).length > meadow(true).length);
});
test("plant roots avoid water, paths, settlements and rotated player-built floors", () => {
  const boxes = [[5, 2, Math.PI / 2, 4, 1]];
  assert.equal(cleared(5, 5, boxes), true);
  assert.equal(cleared(8, 2, boxes), false);
  const scene = {
    ...terrain,
    builtNear: (x) => x < 0,
    pathDistance: (_, z) => Math.abs(z),
    waterSurfaceAt: (x) => (x > 11 ? 99 : null),
  };
  const a = plantPatches(scene, 0, 0, 18, boxes, false);
  assert.ok(
    a.length > 0 && a.every((p) => p.x >= 0 && p.x <= 11 && Math.abs(p.z) >= 2.27 && !cleared(p.x, p.z, boxes)),
  );
});
test("turning around restores culled trees and keeps colours and shadow counts intact", () => {
  const main = new THREE.PerspectiveCamera(54, 1, 0.1, 80),
    mirror = main.clone(),
    group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshBasicMaterial(), 4);
  group.add(mesh);
  for (let i = 0; i < 4; i++) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, [10, -9, 12, -6][i]));
    mesh.setColorAt(i, new THREE.Color(i + 1, 0, 0));
  }
  for (const facing of [-1, 1, -1]) {
    main.lookAt(0, 0, facing);
    main.updateMatrixWorld();
    frameScenery(main, undefined, undefined, group);
    assert.equal(mesh.count, 4);
    mesh.onBeforeRender(null, null, main);
    assert.equal(mesh.count, 2);
    for (let j = 0; j < mesh.count; j++) {
      const m = new THREE.Matrix4(),
        c = new THREE.Color();
      mesh.getMatrixAt(j, m);
      mesh.getColorAt(j, c);
      assert.equal(Math.sign(m.elements[14]), facing);
      assert.equal(m.elements[14], [10, -9, 12, -6][c.r - 1]);
    }
    mesh.onAfterRender();
    assert.equal(mesh.count, 4);
    mesh.onBeforeRender(null, null, mirror);
    assert.equal(mesh.count, 4);
    mesh.onAfterRender();
  }
});
test("distant trees retain their slots, tint and transform through fog, chopping and deferred draws", async () => {
  const { distantTrees } = await import("../app/lib/game/distantTrees.ts");
  const n = 1024;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), n);
  const source = Array.from({length:n}, (_,i) => new THREE.Matrix4().makeTranslation(i, i/4, -i));
  const colors = source.map((_,i) => new THREE.Color(i/n,.5,1));
  const batch = distantTrees(mesh, source, colors);
  const gpu = [new Float32Array(n*16), new Float32Array(n*3)];
  const attrs = [mesh.instanceMatrix, mesh.instanceColor];
  const update = ids => {
    for (const id of ids) batch.include(id);
    batch.finish();
    assert.equal(mesh.count, ids.length);
  };
  const draw = ids => {
    attrs.forEach((attr,k) => {
      assert.ok(attr.updateRanges.length <= 8);
      for (const {start,count} of attr.updateRanges) gpu[k].set(attr.array.subarray(start,start+count),start);
      attr.clearUpdateRanges();
    });
    const seen = new Set();
    for (let i=0; i<ids.length; i++) {
      const id = gpu[0][i*16+12];
      assert.deepEqual(gpu[0].subarray(i*16,i*16+16),Float32Array.from(source[id].elements));
      assert.equal(gpu[1][i*3],colors[id].r);
      seen.add(id);
    }
    assert.deepEqual(seen,new Set(ids));
  };
  const all = source.map((_,i) => i);
  update(all); draw(all);
  const version = mesh.instanceMatrix.version;
  update(all.slice().reverse());
  assert.equal(mesh.instanceMatrix.version,version);
  const chopped = all.filter(i => i !== 4);
  update(chopped);
  assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:64,count:16}]);
  draw(chopped);
  source[50].elements[5] = .94;
  batch.invalidate(50);
  update(chopped);
  assert.equal(mesh.instanceMatrix.updateRanges[0].count,16);
  draw(chopped);
  for (let k=0; k<48; k++) {
    const ids = all.filter(i => ((i * 97 + k * 31) % n) < ((k * 307) % n));
    update(k % 2 ? ids : ids.reverse());
    if (k % 3 === 2) draw(ids);
  }
  update([]); draw([]);
  update(all); draw(all);
});

test("the river extends the visible prefix without changing the main eye, shadow or colours", () => {
  const eye = new THREE.PerspectiveCamera(54, 1, .1, 80), mirror = eye.clone();
  const group = new THREE.Group(), light = new THREE.DirectionalLight();
  light.position.set(0, 20, .001);
  const geo = new THREE.SphereGeometry(.2, 12, 10);
  geo.computeBoundingBox();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), 6);
  mesh.userData.treeBounds = geo.boundingBox;
  mesh.castShadow = true;
  const places = [[0,-3], [-9,0], [0,4], [8,0], [0,-9], [0,10]];
  places.forEach(([x,z], i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x,0,z));
    mesh.setColorAt(i, new THREE.Color(i+1, 0, 0));
  });
  group.add(mesh);
  const view = (cam,x,z) => {
    cam.lookAt(x,0,z);
    cam.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  };
  const main = view(eye,0,-1);
  const draw = (cam, frustum, wanted) => {
    assert.ok(mesh.intersectsFrustum(frustum));
    mesh.onBeforeRender(null,null,cam);
    const seen = [];
    for (let i=0; i<mesh.count; i++) {
      const id = mesh.instanceColor.getX(i)-1;
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i,m);
      assert.deepEqual([m.elements[12],m.elements[14]],places[id]);
      seen.push(id);
    }
    assert.deepEqual(seen.sort(), wanted);
    mesh.onAfterRender();
    assert.equal(mesh.count, places.length);
  };
  for (const [x,z,wanted] of [[0,1,[0,2,4,5]], [1,0,[0,3,4]], [-1,0,[0,1,4]], [0,1,[0,2,4,5]]]) {
    frameScenery(eye, light, undefined, group);
    const caster = mesh.children[0];
    const before = caster.instanceMatrix.array.slice();
    const reflected = view(mirror,x,z);
    draw(mirror, reflected, wanted);
    const version = mesh.instanceMatrix.version;
    draw(mirror, reflected, wanted);
    assert.equal(mesh.instanceMatrix.version,version);
    draw(eye,main,[0,4]);
    assert.deepEqual(caster.instanceMatrix.array,before);
  }
});

test("valley models are self-contained glTF with packed PBR maps and bounded geometry", () => {
  for (const kind of [...plants, "wooden_bucket_01", "wooden_crate_01", "wooden_axe_02"]) {
    const b = readFileSync(new URL("../public/game/models/valley/" + kind + ".glb", import.meta.url));
    assert.equal(b.toString("ascii", 0, 4), "glTF");
    assert.equal(b.readUInt32LE(4), 2);
    assert.equal(b.readUInt32LE(8), b.length);
    const size = b.readUInt32LE(12),
      doc = JSON.parse(b.toString("utf8", 20, 20 + size));
    assert.equal(doc.buffers[0].byteLength + size + 28, b.length);
    assert.equal(doc.images.length, 3);
    for (const { bufferView } of doc.images) {
      const ofs = doc.bufferViews[bufferView].byteOffset + size + 28;
      assert.equal(b.toString("ascii", ofs + 8, ofs + 12), "WEBP");
    }
    for (const mesh of doc.meshes) {
      const faces = doc.accessors[mesh.primitives[0].indices].count / 3;
      assert.ok(faces > 0 && faces < 6600);
    }
  }
});

test("shadow batches keep offscreen casters but reject distant rocks", () => {
  const main = new THREE.PerspectiveCamera(54, 1, .1, 80), light = new THREE.DirectionalLight();
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 24, 16), new THREE.MeshBasicMaterial(), 3);
  mesh.castShadow = true;
  group.add(mesh);
  for(const [i,z] of [-7,2,25].entries()) mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(0,0,z));
  light.position.set(0,20,.001);
  frameScenery(main,light,undefined,group);
  const caster = mesh.children[0];
  assert.ok(caster.castShadow && caster.layers.test(light.shadow.camera.layers));
  assert.ok(!caster.layers.test(main.layers));
  assert.equal(caster.count,1); // only z=2 lies inside the sun's +/-5 m square
  assert.equal(caster.instanceMatrix.array[14],2);
  mesh.onBeforeRender(null,null,main);
  assert.equal(mesh.count,1);
  mesh.onAfterRender();
  assert.equal(mesh.count,3);
});

test("canopy has nonuniform light, finite normals and a cheaper middle distance", async () => {
  const {shapeCanopy}=await import("../app/lib/game/canopy.ts");
  const g=new THREE.BufferGeometry(),pts=[];
  for(let i=0;i<5;i++) {
    for(let j=0;j<2;j++) {
      for(const [x,y] of [[-1,1],[-1,0],[1,0],[1,1]])pts.push(j?0:x,i+y,j?x:0);
    }
  }
  g.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));
  g.setAttribute("normal",new THREE.Float32BufferAttribute(pts,3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({length:80}, (_,i)=>i),2));
  const mid=shapeCanopy(g,false,true);
  for (const attr of Object.values(mid.attributes)) assert.equal(attr.count,20);
  for (let j=0;j<5;j++) {
    for (let k=0;k<4;k++) {
      const i=j*8+(j%2)*4+k;
      for (const side of [0,4]) {
        const a = new THREE.Vector3().fromBufferAttribute(g.attributes.sprayEnd, j*8+side+k);
        const b = new THREE.Vector3().fromBufferAttribute(mid.attributes.position, j*4+k);
        assert.ok(a.equals(b));
        const vertex = j * 8 + side + k;
        const fold = g.attributes.sprayFold;
        const retained = side === (j%2) * 4;
        assert.equal(fold.getW(vertex), retained ? 0 : 1);
        assert.equal(mid.attributes.sprayFold.getW(j*4+k), 0);
        const dst = new THREE.Vector3().fromBufferAttribute(mid.attributes.normal, j*4+k);
        const end = new THREE.Vector3().fromBufferAttribute(retained ? g.attributes.normal : fold, vertex);
        assert.ok(end.distanceTo(dst) < .007);
      }
      assert.equal(mid.attributes.uv.getX(j*4+k),g.attributes.uv.getX(i));
      assert.equal(mid.attributes.color.getZ(j*4+k),g.attributes.color.getZ(i));
    }
  }
  assert.equal(mid.index.count,5*6);
  assert.ok(Array.from(g.getAttribute("normal").array).every(Number.isFinite));
  assert.ok(new Set(g.getAttribute("color").array).size>5);
});

test("the grass window retains visible blades across wrap seams and culls empty mountains",async()=>{
  const {meadowView,meadowBatch}=await import("../app/lib/game/meadowView.ts");
  const geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute("aOff",new THREE.InstancedBufferAttribute(new Float32Array([0,72,0,0,0,18,0,0]),4));
  const origin=new THREE.Vector2(-160,-160),terrain=new Float32Array(160*160*2);
  const cull=meadowView(terrain,160,origin,[meadowBatch(geo)]);
  const camera=new THREE.PerspectiveCamera(56,1,.1,80);
  const center=new THREE.Vector2(0,0);
  camera.position.y=.6;
  camera.updateMatrixWorld();
  cull(camera,center,1);
  assert.equal(geo.instanceCount,0);
  for(let i=1;i<terrain.length;i+=2)terrain[i]=1;
  for(const s of [-1,1,-1]){
    camera.lookAt(0,0,s*18);
    camera.updateMatrixWorld();
    cull(camera,center,1);
    assert.equal(geo.instanceCount,1);
    assert.equal(geo.getAttribute("aOff").getY(0),s===1?18:72);
  }
});

test("sparse meadow uploads keep the exact visible tufts across turns and deferred draws", async () => {
  const { meadowBatch } = await import("../app/lib/game/meadowView.ts");
  const geo = new THREE.InstancedBufferGeometry();
  const source = [], cells = Array.from({ length: 800 }, () => []);
  for (let i = 0; i < 16000; i++) {
    const cell = i * 139 % 800;
    cells[cell].push(i);
    source.push((cell % 20 + .5) * 4.5, (Math.floor(cell / 20) % 20 + .5) * 4.5, cell < 400 ? 0 : .08, i);
  }
  const off = new THREE.InstancedBufferAttribute(new Float32Array(source), 4);
  geo.setAttribute("aOff", off);
  const update = meadowBatch(geo), active = new Uint8Array(800), gpu = new Float32Array(source.length);
  const draw = (density) => {
    const wanted = cells.flatMap((ids, i) => active[i] ? ids.slice(0, Math.round(ids.length * density)) : []);
    assert.equal(geo.instanceCount, wanted.length);
    assert.ok(off.updateRanges.length <= 12);
    for (const {start, count} of off.updateRanges) {
      gpu.set(off.array.subarray(start, start + count), start);
    }
    off.clearUpdateRanges();
    const seen = new Set();
    for (let i = 0; i < geo.instanceCount; i++) {
      const id = gpu[4*i+3];
      seen.add(id);
      for (let k = 0; k < 4; k++) assert.equal(gpu[4*i+k], Math.fround(source[4*id+k]));
    }
    assert.equal(seen.size, wanted.length);
    assert.ok(wanted.every(id => seen.has(id)));
  };
  active.fill(1);
  update(active, 1);
  draw(1);
  active[3] = 0;
  update(active, 1);
  assert.ok(off.updateRanges.reduce((n, r) => n + r.count, 0) < source.length / 10);
  draw(1);
  for (let frame = 0; frame < 72; frame++) {
    const density = [1, .6, .25, 0, .8, 1][Math.floor(frame / 12)];
    for (let i = 0; i < 10; i++) active[(frame * 23 + i * 19) % 800] ^= 1;
    update(active, density);
    if (frame % 3 === 2) draw(density);
  }
  active.fill(0);
  update(active, 1);
  draw(1);
});

test("the farmhouse only occludes objects completely behind solid walls", async () => {
  const { FarmOcclusion } = await import("../app/lib/game/farmOcclusion.ts");
  const cover = new FarmOcclusion();
  const house = new THREE.Vector3(-3, 10, 4);
  const sphere = (offset, radius) => new THREE.Sphere(house.clone().add(offset), radius);
  for (const axis of ["x", "z"]) {
    for (const sign of [-1, 1]) {
      const along = (meters, y = 3) => new THREE.Vector3(0, y, 0).setComponent(axis === "x" ? 0 : 2, sign * meters);
      cover.update(house.clone().add(along(12)), house);
      assert.equal(cover.hidesSphere(sphere(along(-10), .7)), true);
      assert.equal(cover.hidesSphere(sphere(along(9), .2)), false);
      assert.equal(cover.hidesSphere(sphere(along(-10, 16), 5)), false);
      const b = new THREE.Box3().setFromCenterAndSize(house.clone().add(along(-8)), new THREE.Vector3(1, 1, 1));
      assert.equal(cover.hidesBox(b), true);
      b.max.y += 15;
      assert.equal(cover.hidesBox(b), false);
      cover.update(house);
      assert.equal(cover.hidesSphere(sphere(along(-10), 1)), false);
    }
  }
});

test("lamp range checks guard local lights without editing Three.js or the sun", async () => {
  const before = THREE.ShaderChunk.lights_fragment_begin;
  const { surfaceLights } = await import("../app/lib/game/surfaceLight.ts");
  assert.equal(THREE.ShaderChunk.lights_fragment_begin, before);
  for (const lamp of ["pointLight", "spotLight"]) {
    assert.ok(surfaceLights.includes(lamp + ".distance <= 0.0"));
  }
  const sun = "#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )";
  assert.ok(surfaceLights.endsWith(before.slice(before.indexOf(sun))));
});

test("landscape lighting leaves water normals alone and skips only opaque fog on ground", async () => {
  const { surfaceLights, landscapeLights, groundLights } = await import("../app/lib/game/surfaceLight.ts");
  assert.equal(landscapeLights.match(/dot\(geometryNormal, toLamp\)/g)?.length, 2);
  assert.ok(!surfaceLights.includes("dot(geometryNormal, toLamp)"));
  assert.ok(landscapeLights.includes("if (any(notEqual(directLight.color"));
  assert.ok(!landscapeLights.includes("hiddenByFog"));
  assert.ok(groundLights.includes("vec4(fogColor, 1.)"));
  assert.ok(groundLights.includes("textureLod( dfgLUT"));
});

test("slope maps keep the exact image and filtering without changing shared tangent normals", async () => {
  const { surfaceRG } = await import("../app/lib/game/surfacePbr.ts");
  const original = new THREE.Texture({ width: 2048, height: 2048 });
  original.wrapS = original.wrapT = THREE.RepeatWrapping;
  original.anisotropy = 8;
  original.repeat.set(2, 3);
  const xy = surfaceRG(original);
  assert.equal(xy.source, original.source);
  assert.equal(xy.format, THREE.RGFormat);
  assert.equal(original.format, THREE.RGBAFormat);
  assert.ok(xy.version > 0);
  for (const key of ["type", "flipY", "colorSpace", "anisotropy", "wrapS", "wrapT", "generateMipmaps", "minFilter", "magFilter"]) {
    assert.equal(xy[key], original[key]);
  }
  assert.deepEqual(xy.repeat, original.repeat);
});

test("the shared wave clock matches both float shader cycles across resets and long sessions", async () => {
  const { waterClock } = await import("../app/lib/game/surfacePbr.ts");
  const clock = new THREE.Vector4();
  const f = Math.fround;
  const fract = x => f(x - Math.floor(x));
  for (const t of [0, 0.01667, 1, 1.99999988, 2, 2.000001, 3.9999997, 4, 4.000001, 4321.091, 86401.57]) {
    const ph = fract(f(f(t) * 0.25));
    assert.equal(waterClock(clock, t), clock);
    assert.deepEqual(clock.toArray().map(f), [f(t), f(ph * 4), f(fract(f(ph + .5)) * 4), Math.abs(f(ph * 2 - 1))]);
  }
  assert.deepEqual(waterClock(clock, 0).toArray(), [0, 0, 2, 1]);
  assert.deepEqual(waterClock(clock, 2).toArray(), [2, 2, 0, 0]);
});

test("water specialises only its fixed optical constants and keeps the full BRDF", async () => {
  const { fixedWaterOptics, waterOptics } = await import("../app/lib/game/surfacePbr.ts");
  const source = THREE.ShaderLib.physical.fragmentShader;
  const compiled = fixedWaterOptics(source);
  for (const [name, value] of Object.entries(waterOptics)) {
    assert.ok(source.includes(`uniform float ${name};`));
    assert.ok(compiled.includes(`const float ${name} = float(${value});`));
  }
  assert.ok(compiled.includes("const vec3 specularColor = vec3(1.0);"));
  for (const part of ["uniform float opacity;", "#include <lights_physical_fragment>", "#include <normal_fragment_maps>",
    "#include <clearcoat_normal_fragment_begin>", "#include <lights_fragment_maps>", "clearcoatSpecularIndirect"]) {
    assert.ok(compiled.includes(part), part);
  }
  assert.equal(THREE.ShaderLib.physical.fragmentShader, source);
});

test("only fixed dielectric masks from decoded images use a shared RG upload", async () => {
  const { fixedDielectric } = await import("../app/lib/game/surfacePbr.ts");
  const previous = Object.getOwnPropertyDescriptor(globalThis, "ImageBitmap");
  class Bitmap {}
  Object.defineProperty(globalThis, "ImageBitmap", { value: Bitmap, configurable: true });
  try {
    const t = new THREE.Texture(new Bitmap());
    const make = (texture, extra = {}) => {
      const m = new THREE.MeshStandardMaterial({ roughnessMap: texture, metalnessMap: texture, ...extra });
      fixedDielectric(m);
      return m;
    };
    const leaves = make(t, { aoMap: t });
    assert.equal(leaves.roughnessMap.format, THREE.RGFormat);
    assert.equal(leaves.roughnessMap, leaves.aoMap);
    assert.equal(leaves.roughnessMap, leaves.metalnessMap);
    assert.equal(leaves.roughnessMap.source, t.source);
    assert.equal(t.format, THREE.RGBAFormat);
    const rocks = make(t);
    assert.equal(rocks.roughnessMap, leaves.roughnessMap);
    assert.equal(rocks.aoMap, null);
    assert.equal(make(t, { metalness: .1 }).roughnessMap, t);
    assert.equal(make(t, { aoMap: t.clone() }).roughnessMap, t);
    const bytes = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    assert.equal(make(bytes).roughnessMap, bytes);
    t.colorSpace = THREE.SRGBColorSpace;
    assert.equal(make(t).roughnessMap, t);
  } finally {
    if (previous) Object.defineProperty(globalThis, "ImageBitmap", previous);
    else delete globalThis.ImageBitmap;
  }
});

test("PBR only reuses an identical packed texture and keeps the original shader hooks", async () => {
  const { fixedDielectric } = await import("../app/lib/game/surfacePbr.ts");
  const texture = new THREE.Texture();
  const compile = material => {
    const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    const original = material.onBeforeCompile;
    material.onBeforeCompile = function(sh, renderer) {
      original.call(this, sh, renderer);
      sh.fragmentShader += "// vegetation";
    };
    material.customProgramCacheKey = () => "leaf";
    fixedDielectric(material);
    const key = material.customProgramCacheKey();
    fixedDielectric(material);
    assert.equal(material.customProgramCacheKey(), key);
    material.onBeforeCompile(shader, {});
    assert.ok(shader.fragmentShader.endsWith("// vegetation"));
    return { key, source: shader.fragmentShader };
  };
  const maps = { roughnessMap: texture, aoMap: texture, metalnessMap: texture };
  const packed = compile(new THREE.MeshStandardMaterial(maps));
  assert.ok(packed.source.includes("const float metalnessFactor = 0."));
  assert.ok(packed.source.includes("texelRoughness.r"));
  assert.ok(packed.source.includes("computeSpecularOcclusion"));
  assert.ok(packed.source.includes("#include <lights_physical_fragment>"));
  const secondUV = texture.clone();
  secondUV.channel = 1;
  const separate = compile(new THREE.MeshStandardMaterial({ ...maps, aoMap: secondUV }));
  assert.notEqual(separate.key, packed.key);
  assert.ok(separate.source.includes("#include <aomap_fragment>"));
  for (const mat of [new THREE.MeshStandardMaterial({ ...maps, metalness: .1 }), new THREE.MeshPhysicalMaterial(maps)]) {
    const { key, source } = compile(mat);
    assert.equal(key, "leaf");
    assert.ok(source.includes("#include <metalnessmap_fragment>"));
  }
});

test("one fruit cluster preserves seeds, materials and shared geometry on pickup", async () => {
  const { mergeStatic } = await import("../app/lib/game/performance.ts");
  const owner = new THREE.Group(), group = new THREE.Group(), scene = new THREE.Scene();
  scene.add(owner);
  owner.add(group);
  const seed = new THREE.SphereGeometry(.02, 6, 4);
  const materials = ["#d63917","#ffe268"].map(color => new THREE.MeshPhysicalMaterial({color}));
  let disposed = 0, freed = 0;
  seed.addEventListener("dispose", () => disposed++);
  for (let i=0; i<10; i++) {
    const m = new THREE.Mesh(seed, materials[i % 2]);
    m.position.x = i - 5;
    m.castShadow = true;
    group.add(m);
  }
  mergeStatic(group, Infinity, owner);
  assert.equal(group.children.length, 2);
  assert.ok(group.children.every(m=>m.castShadow && m.geometry.index.count === seed.index.count * 5));
  for (const mesh of group.children) mesh.geometry.addEventListener("dispose", () => freed++);
  scene.remove(owner);
  assert.equal(disposed, 0);
  assert.equal(freed, 2);
});

test("small batches can repopulate after being empty and retain their mirror and shadow transforms", () => {
  const eye = new THREE.PerspectiveCamera(54, 1, .1, 80), light = new THREE.DirectionalLight();
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.25, 8, 6).toNonIndexed(), new THREE.MeshBasicMaterial(), 2);
  mesh.count = 0;
  mesh.castShadow = true;
  group.add(mesh);
  light.position.set(0,20,.001);
  frameScenery(eye, light, undefined, group);
  assert.equal(mesh.intersectsFrustum(new THREE.Frustum()), false);
  mesh.count = 2;
  for (const [i,z] of [2,-17].entries()) mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0,0,z));
  mesh.instanceMatrix.needsUpdate = true;
  frameScenery(eye, light, undefined, group);
  assert.equal(mesh.intersectsFrustum(new THREE.Frustum()), true);
  mesh.onBeforeRender(null,null,eye);
  assert.equal(mesh.count, 1);
  assert.equal(mesh.instanceMatrix.array[14], -17);
  mesh.onAfterRender();
  assert.equal(mesh.count, 2);
  assert.equal(mesh.children[0].count, 1);
  assert.equal(mesh.children[0].instanceMatrix.array[14], 2);
  mesh.count = 0;
  frameScenery(eye, light, undefined, group);
  assert.equal(mesh.children[0].count, 0);
});

test("the sun keeps every tree between the view and the light, including behind the eye", async () => {
  const { ShadowFootprint } = await import("../app/lib/game/shadowFootprint.ts");
  const area = new ShadowFootprint(), light = new THREE.DirectionalLight();
  const camera = new THREE.PerspectiveCamera(50, 1.6, .3, 1600);
  camera.position.set(1, 5, 2);
  camera.updateMatrixWorld();
  const sample = new THREE.Sphere(new THREE.Vector3(), .03);
  for (const direction of [[0, 1, 0], [1, .2, .5], [0, .1, -1], [0, .09, 1], [-.3, .7, .15]]) {
    light.position.fromArray(direction).normalize();
    assert.equal(area.update(camera, light, true, false), true);
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
      const ray = new THREE.Vector3(x, y, 0).unproject(camera).sub(camera.position).normalize();
      for (const distance of [1, 11, 40, 100]) for (const shadow of [0, 5, 25, 50]) {
        sample.center.copy(camera.position).addScaledVector(ray, distance).addScaledVector(light.position, shadow);
        assert.equal(area.intersects(sample), true);
      }
    }
  }
  light.position.set(0, 1, 0);
  area.update(camera, light, true, false);
  sample.center.set(1, 10, 30);
  assert.equal(area.intersects(sample), false);
  assert.equal(area.update(camera, light, false, false), false);
  camera.rotateY(Math.PI);
  camera.updateMatrixWorld();
  assert.equal(area.update(camera, light, false, false), true);
  assert.equal(area.intersects(sample), true);
  assert.equal(area.update(camera, light, false, true), true);
  sample.center.set(20, 10, -20);
  assert.equal(area.intersects(sample), true);
  assert.equal(area.update(camera, light, false, true), false);
});

test("fine terrain reuses its index until the view changes and restores all ranges for a second eye", async () => {
  const { terrainView } = await import("../app/lib/game/terrainView.ts");
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute([
    -3,0,-12, -3,1,-12, -4,0,-12, 3,0,12, 3,1,12, 4,0,12,
    -3,-5,-12, -4,-5,-12, 3,-5,12, 4,-5,12
  ], 3));
  const indices = [0,1,2, 3,4,5, 0,2,6,6,2,7, 3,5,8,8,5,9];
  mesh.setIndex(indices);
  const draw = terrainView(mesh, [3,6,12,18]);
  const camera = new THREE.PerspectiveCamera(72, 1, .1, 200);
  const check = (z, expected) => {
    camera.lookAt(0,0,z);
    camera.updateMatrixWorld();
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const view = new THREE.Frustum().setFromProjectionMatrix(vp);
    assert.ok(draw(view));
    assert.deepEqual([...mesh.index.array.slice(0, mesh.drawRange.count)], expected);
    const version = mesh.index.version;
    assert.ok(draw(view));
    assert.equal(mesh.index.version, version);
  };
  check(-12, [0,1,2, 0,2,6,6,2,7]);
  check(12, [3,4,5, 3,5,8,8,5,9]);
  camera.position.z = 40;
  check(-12,indices);
});

test("terrain occlusion requires a continuous ridge across the entire patch and excludes mirrors", async () => {
  const { TerrainCover, terrainView } = await import("../app/lib/game/terrainView.ts");
  const camera = new THREE.PerspectiveCamera(56, 1, .3, 500);
  const cover = new TerrainCover(), eye = new THREE.Vector3(0, 3, 0);
  const bounds = new THREE.Box3();
  const ridge = (axis, sign, gap = false) => {
    const tile = new THREE.BufferGeometry(), vertices = [];
    for (let z=-40;z<=40;z+=2) for (let x=-40;x<=40;x+=2) {
      const wall = (axis === "x" ? x : z) === sign*10;
      const hole = gap && (axis === "x" ? z : x) === 0;
      vertices.push(x, wall && !hole ? 8 : 0, z);
    }
    tile.userData.surface = vertices.length / 3;
    tile.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    return tile;
  };
  const frustum = () => {
    camera.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  };
  for (const axis of ["x","z"]) for (const sign of [-1,1]) {
    camera.position.copy(eye);
    const point = new THREE.Vector3();
    point[axis] = 50*sign;
    camera.lookAt(point);
    bounds.setFromCenterAndSize(point, new THREE.Vector3(6,3,6));
    const target = new THREE.BoxGeometry(6,3,6).translate(point.x,0,point.z);
    const draw = terrainView(target, [target.index.count], cover);
    const view = frustum(), tile = ridge(axis,sign);
    cover.update(camera,tile);
    assert.ok(cover.hides(bounds));
    const fern = new THREE.Sphere(point.clone(), 1);
    assert.ok(cover.hidesSphere(fern));
    // The top of this low stand lies below the crest even though its
    // loose bounding sphere sticks out above it. A tall tree must stay.
    const stand = new THREE.Box3(new THREE.Vector3(-3,-.25,-2), new THREE.Vector3(4,1,3));
    const world = new THREE.Matrix4().makeRotationY(.72).scale(new THREE.Vector3(2,1,.6)).setPosition(point);
    const wide = new THREE.Sphere(point.clone(), 22);
    assert.equal(cover.hidesSphere(wide), false);
    assert.equal(cover.hidesSphere(wide, stand, world), true);
    world.scale(new THREE.Vector3(1,34,1));
    assert.equal(cover.hidesSphere(new THREE.Sphere(point.clone(), 40), stand, world), false);
    world.scale(new THREE.Vector3(1,1/34,1));
    assert.equal(cover.hidesSphere(new THREE.Sphere(eye.clone(), 1)), false);
    assert.equal(cover.hidesSphere(new THREE.Sphere(point.clone().setY(34), 1)), false);
    assert.equal(draw(view), false);
    const mirror = view.clone();
    mirror.planes[1].constant += .5;
    assert.equal(draw(mirror), true);
    assert.equal(draw(view), false);
    camera.near = 3;
    camera.updateProjectionMatrix();
    cover.update(camera,tile);
    assert.equal(draw(frustum()), true);
    camera.near = .3;
    camera.updateProjectionMatrix();
    cover.update(camera,tile);
    assert.equal(draw(view), false);
    bounds.max.y = 42;
    assert.equal(cover.hides(bounds), false);
    cover.update(camera,ridge(axis,sign,true));
    assert.equal(cover.hidesSphere(fern), false);
    assert.equal(cover.hidesSphere(wide, stand, world), false);
    assert.equal(draw(view), true);
    cover.update(camera,undefined);
    assert.equal(cover.hidesSphere(fern), false);
    assert.equal(draw(view), true);
    camera.position.y = .1;
    cover.update(camera,tile);
    assert.equal(draw(frustum()), true);
  }
});

test("landscape shadows retain the five PCF taps and skip only back-facing direct light", async () => {
  const { landscapeLights, landscapeShadows } = await import("../app/lib/game/surfaceLight.ts");
  assert.match(landscapeLights, /dot\(geometryNormal, directLight.direction\) > 0.0/);
  const taps = [...landscapeShadows.matchAll(/diskRotation \* vec2\(([^,]+), ([^)]+)\)/g)];
  assert.equal(taps.length, 5);
  for (const [i, [,x,y]] of taps.entries()) {
    const theta = i * 2.399963229728653;
    const r = Math.sqrt((i+.5)/5);
    assert.ok(Math.abs(Number(x) - r * Math.cos(theta)) < 1e-8);
    assert.ok(Math.abs(Number(y) - r * Math.sin(theta)) < 1e-8);
  }
  assert.equal(THREE.ShaderChunk.shadowmap_pars_fragment.includes('diskRotation'), false);
});

test("turns and mirrors keep the exact set of terrain patches with bounded partial uploads", async () => {
  const { terrainView } = await import("../app/lib/game/terrainView.ts");
  const geo = new THREE.BufferGeometry(), vertices = [], indices = [], stops = [], boxes = [];
  for (let i=0; i<26; i++) {
    const x = (i%13) - 6, z = i < 13 ? -6 : -8;
    const k = vertices.length / 3;
    vertices.push(x,0,z, x+.2,0,z, x,1,z, x+.2,1,z);
    indices.push(k,k+1,k+2);
    if (i<13) indices.push(k+1,k+2,k+3);
    boxes.push(new THREE.Box3(new THREE.Vector3(x,0,z),new THREE.Vector3(x+.2,1,z)).expandByScalar(.02));
    stops.push(indices.length);
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);
  const draw = terrainView(geo,stops), view = new THREE.Frustum(), gpu = geo.index.array.slice();
  const camera = new THREE.OrthographicCamera(-4,4,2,-2,.1,20);
  let sparse = false;
  for (let step=0; step<180; step++) {
    camera.position.x = 9*Math.sin(step*.12);
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const expected = boxes.flatMap((box,i)=>view.intersectsBox(box) ? indices.slice(stops[i-1]??0,stops[i]) : []);
    assert.equal(draw(view),!!expected.length);
    const version = geo.index.version;
    draw(view);
    assert.equal(geo.index.version,version);
    if (!expected.length) continue;
    let sent = 0;
    for (const {start,count} of geo.index.updateRanges) {
      gpu.set(geo.index.array.subarray(start,start+count),start);
      sent += count;
    }
    geo.index.clearUpdateRanges();
    sparse ||= sent>0 && sent<expected.length/2;
    const triangles = list=>Array.from({length:list.length/3},(_,i)=>list.slice(3*i,3*i+3).join(",")).sort();
    assert.deepEqual(triangles([...gpu.slice(0,geo.drawRange.count)]),triangles(expected));
  }
  assert.ok(sparse);
});

test("stable plants reuse culling and shadow transforms until the source or eye changes", () => {
  const camera = new THREE.PerspectiveCamera(54,1,.1,100), light = new THREE.DirectionalLight();
  light.position.set(0,20,.001);
  const group = new THREE.Group();
  const plant = new THREE.InstancedMesh(new THREE.SphereGeometry(.1),new THREE.MeshBasicMaterial(),1);
  plant.setMatrixAt(0,new THREE.Matrix4().makeTranslation(0,0,-3));
  plant.castShadow = true;
  group.add(plant);
  let reads = 0;
  const read = plant.getMatrixAt.bind(plant);
  plant.getMatrixAt = (...args) => { reads++; return read(...args); };
  frameScenery(camera,light,undefined,group);
  const caster = plant.children[0], version = caster.instanceMatrix.version;
  assert.equal(reads,1);
  frameScenery(camera,undefined,undefined,group);
  assert.equal(reads,1);
  frameScenery(camera,light,undefined,group);
  assert.equal(caster.instanceMatrix.version,version);
  plant.setMatrixAt(0,new THREE.Matrix4().makeTranslation(0,0,3));
  plant.instanceMatrix.needsUpdate = true;
  frameScenery(camera,light,undefined,group);
  assert.ok(caster.instanceMatrix.version>version);
  plant.onBeforeRender(null,null,camera);
  assert.equal(plant.count,0);
  plant.onAfterRender();
  camera.rotateY(Math.PI);
  camera.updateMatrixWorld();
  frameScenery(camera,undefined,undefined,group);
  plant.onBeforeRender(null,null,camera);
  assert.equal(plant.count,1);
  plant.onAfterRender();
});

function forestLight() {
  const light = new THREE.DirectionalLight();
  light.position.set(0, 20, .001);
  const depthTexture = new THREE.DepthTexture(512, 512, THREE.UnsignedIntType);
  light.shadow.map = new THREE.WebGLRenderTarget(512, 512, { depthTexture });
  const depth = new ForestDepth(SUN_LAYER);
  const writes = [], targets = [];
  const renderer = {
    getRenderTarget: () => light.shadow.map,
    setRenderTarget: target => targets.push(target),
    initRenderTarget() {},
    copyTextureToTexture: (a, b, region, at) => writes.push([a, b, region?.clone(), at?.clone()]),
  };
  const boundary = depth.root.children[1];
  const draw = (camera = light.shadow.camera) => {
    if (boundary.visible) boundary.onBeforeShadow(renderer, null, null, camera);
  };
  return { depth, draw, light, renderer, writes, targets, depthTexture };
}

test("the sun cache preserves translated buildings and invalidates on farm exit and return", () => {
  const { depth, draw, light } = forestLight();
  const farm = new THREE.Group(), yard = new THREE.Group();
  farm.position.set(.5,.4,.5);
  farm.add(yard);
  const geometry = new THREE.BoxGeometry(.04,.04,.04);
  let disposed = false;
  geometry.addEventListener("dispose", () => { disposed = true; });
  const beam = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  beam.castShadow = true;
  // mergeStatic creates these before the first scene traversal.
  beam.matrixAutoUpdate = false;
  const mask = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ alphaTest: .4 }));
  mask.castShadow = true;
  yard.add(beam, mask);
  depth.addBuildings([beam, mask], () => farm.visible);
  const building = depth.root.getObjectByName("Building shadow depth");
  assert.equal(building.children[0].children.length, 1);
  const proxy = building.children[0].children[0];
  assert.equal(beam.castShadow, false);
  assert.equal(mask.castShadow, true);
  assert.equal(proxy.geometry, geometry);
  assert.equal(proxy.material, beam.material);
  assert.ok(proxy.castShadow && proxy.layers.isEnabled(SUN_LAYER) && !proxy.layers.isEnabled(0));
  depth.root.updateMatrixWorld();
  farm.updateMatrixWorld(true);
  assert.ok(proxy.matrixWorld.equals(beam.matrixWorld));
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(proxy.matrixWorld), farm.position);
  light.shadow.matrix.identity();
  depth.prepare(light);
  depth.prepare(light);
  draw();
  depth.prepare(light);
  assert.ok(depth.reusable && !building.visible);
  light.shadow.matrix.makeTranslation(4/512,0,0);
  depth.prepare(light);
  assert.ok(building.visible && !proxy.intersectsFrustum(new THREE.Frustum()));
  for (const visible of [false, true]) {
    farm.visible = visible;
    depth.prepare(light);
    assert.ok(!depth.reusable && building.visible);
    assert.equal(building.children[0].visible, visible);
    draw();
    assert.ok(depth.reusable);
  }
  depth.dispose();
  assert.ok(beam.castShadow && !disposed);
});

test("moving shadow copies use the original capture in all four directions and redraw only exposed edges", () => {
  const { depth, draw, light, writes, depthTexture } = forestLight();
  const matrix = light.shadow.matrix;
  matrix.identity();
  depth.prepare(light);
  depth.prepare(light);
  draw();
  const saved = writes[0][1];
  for (const [x,y] of [[4,-6],[-7,3],[0,-5],[6,0],[-8,-5],[0,0]]) {
    matrix.makeTranslation(x/512, y/512, 0);
    depth.prepare(light);
    assert.ok(depth.reusable);
    assert.equal(depth.trees.visible, !!(x||y));
    const edge = (u,v) => depth.reachesEdge(new THREE.Sphere(new THREE.Vector3(u,v,.5),.01));
    assert.equal(edge(.5,.5), false);
    assert.equal(edge(0,.5), x>0);
    assert.equal(edge(1,.5), x<0);
    assert.equal(edge(.5,0), y>0);
    assert.equal(edge(.5,1), y<0);
    draw();
    const [from,to,region,at] = writes.at(-1);
    assert.equal(from, saved);
    assert.equal(to, depthTexture);
    assert.equal(at.x-region.min.x, x);
    assert.equal(at.y-region.min.y, y);
    assert.deepEqual(region.getSize(new THREE.Vector2()).toArray(), [512-Math.abs(x),512-Math.abs(y)]);
  }
  for (const change of [m=>m.makeRotationY(.00001),m=>m.makeTranslation(0,0,.001),
    m=>m.makeTranslation(.5,0,0),m=>m.makeTranslation(.4/512,0,0)]) {
    change(matrix);
    depth.prepare(light);
    assert.equal(depth.reusable, false);
    matrix.identity();
    depth.prepare(light);
    depth.prepare(light);
    draw();
  }
  depth.dispose();
});

test("the moving sun clips oriented shapes only when all their corners miss both strips", () => {
  const { depth, draw, light } = forestLight();
  const base = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.23,.41,-.73));
  base.premultiply(new THREE.Matrix4().makeScale(.012,.009,.02)).setPosition(.5,.5,.5);
  light.shadow.matrix.copy(base);
  depth.prepare(light);
  depth.prepare(light);
  draw();
  const local = new THREE.Box3(new THREE.Vector3(-1,-6,-2),new THREE.Vector3(1,6,2));
  const sphere = local.getBoundingSphere(new THREE.Sphere());
  let kept = 0, skipped = 0;
  for (const [dx,dy] of [[5,0],[0,-3],[-4,2],[9,-4]]) {
    light.shadow.matrix.copy(base);
    light.shadow.matrix.elements[12] += dx/512;
    light.shadow.matrix.elements[13] += dy/512;
    depth.prepare(light);
    assert.ok(depth.reusable);
    for (let i=0; i<300; i++) {
      const pose = new THREE.Matrix4().makeRotationY(.13*i).scale(new THREE.Vector3(1,2,.8))
        .setPosition(52*Math.sin(i), 4, 45*Math.cos(2.4*i));
      const world = sphere.clone().applyMatrix4(pose);
      if (!depth.reachesEdge(world)) continue;
      if (depth.reachesEdge(world,local,pose)) { kept++; continue; }
      skipped++;
      for (let k=0; k<8; k++) {
        const corner = new THREE.Vector3(k&1 ? 1 : -1,k&2 ? 6 : -6,k&4 ? 2 : -2);
        const uv = corner.applyMatrix4(pose).applyMatrix4(base);
        if (dx) assert.ok(dx>0 ? uv.x>0 : uv.x<1);
        if (dy) assert.ok(dy>0 ? uv.y>0 : uv.y<1);
      }
    }
  }
  assert.ok(kept>0 && skipped>0);
  depth.dispose();
});

test("a change to the last tree batch restores every caster after scrolling", async () => {
  const { followLight } = await import("../app/lib/game/outdoorLight.ts");
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera(), group = new THREE.Group();
  const dir = new THREE.Vector3(0,1,.5).normalize();
  const frame = x => {
    followLight(light, dir, { x,y:0,z:.12*x }, true);
    frameScenery(camera, light, { depth }, group);
  };
  for (let i=0;i<2;i++) {
    const tree = new THREE.InstancedMesh(new THREE.SphereGeometry(.25), new THREE.MeshBasicMaterial(), 1);
    tree.geometry.computeBoundingBox();
    tree.userData.treeBounds = tree.geometry.boundingBox;
    tree.castShadow = true;
    group.add(tree);
  }
  frame(0); frame(.1); draw();
  frame(.2);
  assert.ok(depth.reusable && depth.trees.visible);
  assert.deepEqual(depth.trees.children.map(o=>o.count), [0,0]);
  group.children[1].instanceMatrix.needsUpdate = true;
  frame(.3);
  assert.equal(depth.reusable, false);
  assert.deepEqual(depth.trees.children.map(o=>o.count), [1,1]);
  depth.dispose();
});

test("cached fern and stone shadows track masks, placements, hidden groups and disposal", () => {
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera();
  const groups = [new THREE.Group(), new THREE.Group()];
  const texture = new THREE.Texture();
  const [stone, fern] = groups.map((group, i) => {
    const mat = new THREE.MeshStandardMaterial(i ? { map: texture, alphaTest: .45 } : {});
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.25), mat, 1);
    mesh.userData.fixedShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  });
  const frame = () => frameScenery(camera, light, { depth }, ...groups);
  frame(); frame(); draw(); frame();
  const [rockDepth, fernDepth] = depth.trees.children;
  assert.ok(depth.reusable && !depth.trees.visible);
  assert.equal(fernDepth.material.map, texture);
  const redraw = () => {
    frame();
    assert.ok(!depth.reusable && depth.trees.visible);
    draw(); frame();
    assert.ok(depth.reusable && !depth.trees.visible);
  };
  texture.needsUpdate = true;
  redraw();
  groups[1].visible = false;
  redraw();
  assert.ok(rockDepth.visible && !fernDepth.visible);
  groups[1].visible = true;
  stone.visible = false;
  redraw();
  assert.ok(!rockDepth.visible && fernDepth.visible);
  stone.visible = true;
  stone.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1,0,1));
  stone.instanceMatrix.needsUpdate = true;
  redraw();
  assert.equal(rockDepth.instanceMatrix.array[12], 1);
  fern.count = 0;
  redraw();
  assert.equal(fernDepth.count, 0);
  fern.removeFromParent();
  fern.dispose();
  assert.equal(fernDepth.parent, null);
  assert.equal(depth.reusable, false);
  depth.dispose();
});

test("the forest saves only a repeated sun projection and restores it before moving shadows", () => {
  const { depth, draw, light, writes, targets, depthTexture } = forestLight();
  depth.prepare(light);
  draw();
  assert.equal(writes.length, 0);
  depth.prepare(light);
  draw(new THREE.PerspectiveCamera());
  assert.equal(writes.length, 0);
  draw();
  const saved = writes[0][1];
  assert.equal(writes[0][0], depthTexture);
  assert.notEqual(saved, depthTexture);
  depth.prepare(light);
  assert.equal(depth.trees.visible, false);
  draw();
  assert.equal(writes[1][0], saved);
  assert.equal(writes[1][1], depthTexture);
  assert.deepEqual(targets, [light.shadow.map, light.shadow.map]);
  light.shadow.matrix.elements[12] += .001;
  depth.prepare(light);
  assert.equal(depth.trees.visible, true);
  assert.equal(depth.fullMap, false);
  depth.prepare(light);
  draw();
  assert.equal(depth.reusable, true);
  light.shadow.mapSize.set(1024, 1024);
  depth.prepare(light);
  assert.equal(depth.reusable, false);
  depth.dispose();
});

test("turns retain tree depth, streamed trees invalidate it and failed transfers fall back to drawing", () => {
  const { depth, draw, light, renderer, targets } = forestLight();
  const camera = new THREE.PerspectiveCamera(54, 1, .1, 100), group = new THREE.Group();
  const tree = new THREE.InstancedMesh(new THREE.SphereGeometry(.25), new THREE.MeshBasicMaterial(), 2);
  tree.geometry.computeBoundingBox();
  tree.userData.treeBounds = tree.geometry.boundingBox;
  tree.customDepthMaterial = new THREE.MeshDepthMaterial({ map: new THREE.Texture() });
  tree.castShadow = true;
  for (const [i,z] of [3,-3].entries()) tree.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0,0,z));
  group.add(tree);
  const cover = { depth, shadows: { intersects: () => false } };
  const frame = () => frameScenery(camera, light, cover, group);
  frame();
  assert.equal(depth.trees.children[0].count, 0);
  frame();
  assert.equal(depth.trees.children[0].count, 2);
  draw();
  camera.rotateY(Math.PI);
  camera.updateMatrixWorld();
  frame();
  assert.equal(depth.reusable, true);
  tree.customDepthMaterial.map.needsUpdate = true;
  frame();
  assert.equal(depth.reusable, false);
  draw();
  assert.equal(depth.reusable, true);
  tree.instanceMatrix.needsUpdate = true;
  frameScenery(camera, undefined, cover, group);
  assert.equal(depth.reusable, false);
  frame();
  renderer.copyTextureToTexture = () => { throw Error("unavailable"); };
  draw();
  assert.equal(targets.at(-1), light.shadow.map);
  frame();
  assert.equal(depth.trees.visible, true);
  assert.equal(depth.fullMap, false);
  tree.dispose();
  assert.equal(depth.trees.children.length, 0);
  depth.dispose();
});

test("geometry preloading deduplicates shared buffers, tracks streamed terrain and restores renderer state", async()=>{
  const {geometryWarmup} = await import("../app/lib/game/geometryWarmup.ts");
  const world = new THREE.Group(), ground = new THREE.Group(), camera = new THREE.Camera();
  ground.name = "ground";
  world.add(ground);
  const geo = new THREE.BoxGeometry(), mesh = new THREE.Mesh(geo);
  geo.setDrawRange(6,12);
  ground.add(mesh,mesh.clone());
  const far = new THREE.Mesh(new THREE.SphereGeometry());
  far.position.z = 1900;
  world.add(far);
  world.updateMatrixWorld(true);
  const warm = geometryWarmup(world,false), uploaded = [];
  const renderer = {autoClear:true, shadowMap:{needsUpdate:true},getRenderTarget:()=>null,render(stage) {
    assert.equal(this.autoClear,false);
    assert.equal(this.shadowMap.needsUpdate,false);
    for(const obj of stage.children.filter(m=>m.visible)) {
      assert.equal(obj.material.visible,false);
      uploaded.push(obj.geometry.uuid);
    }
  }};
  for(let i=0;i<8;i++) warm.step(renderer,camera);
  assert.deepEqual(uploaded,[geo.uuid]);
  assert.deepEqual(geo.drawRange,{start:6,count:12});
  camera.position.z = 1000;
  for(let i=0;i<8;i++) warm.step(renderer,camera);
  assert.deepEqual(uploaded,[geo.uuid,far.geometry.uuid]);
  const stale = new THREE.Mesh(new THREE.BoxGeometry());
  ground.add(stale);
  ground.remove(stale);
  for(let i=0;i<4;i++) warm.step(renderer,camera);
  assert.equal(uploaded.length,2);
  ground.add(new THREE.Mesh(new THREE.BoxGeometry()));
  renderer.render = ()=>{throw Error("context lost")};
  assert.throws(()=>warm.step(renderer,camera),/context lost/);
  assert.equal(renderer.autoClear,true);
  assert.equal(renderer.shadowMap.needsUpdate,true);
  warm.dispose();
  ground.add(new THREE.Mesh(new THREE.BoxGeometry()));
  warm.step(renderer,camera);
});

test("the grass visibility cache invalidates for new terrain and a relocated wall", async () => {
  const { meadowView } = await import("../app/lib/game/meadowView.ts");
  const { FarmOcclusion } = await import("../app/lib/game/farmOcclusion.ts");
  const map = new Float32Array(80*80*2);
  const camera = new THREE.PerspectiveCamera(54,1,.1,90);
  camera.position.set(0,1,13);
  camera.updateMatrixWorld();
  const cover = new FarmOcclusion(), house = new THREE.Vector3();
  cover.update(camera.position,house);
  let queries = 0, count = 0;
  const hides = cover.hidesBox.bind(cover);
  cover.hidesBox = box => { queries++; return hides(box); };
  const frame = meadowView(map,80,new THREE.Vector2(-80,-80),[active=>count=active.reduce((a,b)=>a+b,0)]);
  const center = new THREE.Vector2();
  const draw = version=>frame(camera,center,1,cover,version);
  draw(0);
  assert.equal(count,0);
  for (let i=1;i<map.length;i+=2) map[i]=1;
  draw(1);
  assert.ok(queries>0 && count>0);
  const prev = queries;
  cover.update(camera.position,house);
  draw(1);
  assert.equal(queries,prev);
  house.x = 100;
  cover.update(camera.position,house);
  draw(1);
  assert.ok(queries>prev);
  map.fill(0);
  draw(2);
  assert.equal(count,0);
});

test("river crops cover all wave offsets at the true mirror height and track camera motion", async () => {
  const { RiverView } = await import("../app/lib/game/riverView.ts");
  const { Reflector } = await import("three/examples/jsm/objects/Reflector.js");
  const plane = new Reflector(new THREE.PlaneGeometry(1,1));
  plane.rotation.x = -Math.PI/2;
  plane.updateMatrixWorld(true);
  const renderer = {
    xr: {}, shadowMap: {}, state: { buffers: { depth: { setMask() {} } } },
    getRenderTarget() { return null; }, setRenderTarget() {}, render() {},
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(8, 6, 4, 3));
  water.rotation.x = -Math.PI/2;
  water.position.set(-4, .75, -24);
  const eye = new THREE.PerspectiveCamera(54, 1.6, .1, 200);
  eye.position.set(-2, 5, 0);
  eye.lookAt(-4, .75, -24);
  eye.updateMatrixWorld(true);
  for (const size of [384, 640]) {
    const view = new RiverView([water], size);
    for (const shift of [0, .08, -.12]) {
      eye.setViewOffset(1440, 900, shift * 1440, 0, 1440, 900);
      assert.equal(view.select(eye, 0), "draw");
      const {x, y, z: width, w: height} = view.rect;
      assert.ok(width * height < .5 * size * size);
      plane.onBeforeRender(renderer, new THREE.Scene(), eye);
      const matrix = plane.material.uniforms.textureMatrix.value.clone().multiply(plane.matrixWorld.clone().invert());
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 6; j++) {
        const sample = new THREE.Vector3(i-8, 0, -27+j).applyMatrix4(matrix);
        for (const wave of [-.042, .042]) {
          const u = (sample.x+wave)*size, v = (sample.y+wave)*size;
          assert.ok(u >= x+1 && u <= x+width-1 && v >= y+1 && v <= y+height-1);
        }
      }
      assert.equal(view.select(eye, 0, true), "reuse");
      assert.equal(view.select(eye, 3.1), "off");
      assert.equal(view.select(eye, -2), "off");
    }
    eye.clearViewOffset();
  }
  eye.lookAt(-2, 5, 1);
  eye.updateMatrixWorld(true);
  assert.equal(new RiverView([water], 640).select(eye, 0), "off");
  plane.dispose();
});

test("a fast turn outside a cached reflection requests a new view", async () => {
  const { RiverView } = await import("../app/lib/game/riverView.ts");
  const eye = new THREE.PerspectiveCamera(40, 1, .1, 90);
  eye.position.y = 3;
  const pools = [-10,10].map(x => {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 12).toNonIndexed());
    pool.rotation.x = -Math.PI/2;
    pool.position.set(x,0,-18);
    return pool;
  });
  const view = new RiverView(pools, 640);
  for (const [i, pool] of pools.entries()) {
    eye.lookAt(pool.position);
    eye.updateMatrixWorld(true);
    if (i) assert.equal(view.select(eye, 0, true), "refresh");
    assert.equal(view.select(eye, 0), "draw");
    assert.equal(view.select(eye, 0, true), "reuse");
  }
  eye.position.z = 63;
  eye.lookAt(pools[0].position);
  eye.updateMatrixWorld(true);
  assert.equal(view.select(eye, 0), "off");
});

test("ridge visibility changes invalidate the main view without removing reflected plants", () => {
  const eye = new THREE.PerspectiveCamera(54, 1, .1, 100);
  eye.updateMatrixWorld();
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.4, 12, 10), new THREE.MeshBasicMaterial(), 1);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0,0,-34));
  group.add(mesh);
  const main = new THREE.Frustum().setFromProjectionMatrix(eye.projectionMatrix);
  const reflected = main.clone();
  reflected.planes[1].constant += .5;
  let hidden = true;
  const terrain = { revision: 1, hidesSphere: () => hidden };
  frameScenery(eye, undefined, { terrain }, group);
  assert.equal(mesh.intersectsFrustum(main), false);
  assert.equal(mesh.intersectsFrustum(reflected), true);
  mesh.onBeforeRender(null, null, eye.clone());
  assert.equal(mesh.count, 1);
  mesh.onAfterRender();
  assert.equal(mesh.intersectsFrustum(main), false);
  hidden = false;
  terrain.revision++;
  frameScenery(eye, undefined, { terrain }, group);
  assert.equal(mesh.intersectsFrustum(main), true);
});

test("the moving meadow reuses common rows and always covers the complete visible disk", async () => {
  const { meadowMap } = await import("../app/lib/game/meadowMap.ts");
  let samples = 0;
  const map = meadowMap((x,z,buf,k) => {
    samples++;
    buf[k] = x + 2048*z;
    buf[k+1] = Math.sin(x*.15+z);
  });
  const { data, texture, origin, size, follow } = map;
  assert.equal(texture.format, THREE.RGFormat);
  assert.equal(texture.type, THREE.FloatType);
  assert.equal(texture.image.data, data);
  const check = (x,z) => {
    follow(x,z);
    assert.ok(x-origin.x >= 56 && origin.x+(size-1)*2-x >= 56);
    assert.ok(z-origin.y >= 56 && origin.y+(size-1)*2-z >= 56);
    for (let j=0; j<size; j++) for (let i=0; i<size; i++) {
      const px=origin.x+i*2, pz=origin.y+j*2, k=2*(j*size+i);
      assert.equal(data[k], px+2048*pz);
      assert.equal(data[k+1], Math.fround(Math.sin(px*.15+pz)));
    }
  };
  check(0,0);
  assert.equal(samples,size*size);
  const version = texture.version;
  check(6,-4);
  assert.equal(texture.version,version);
  for (const [x,z] of [[30,-24],[0,0],[-36,-42],[-12,0],[385,-502],[-620,533]]) {
    const overlap = Math.max(0,size-Math.abs(x-origin.x-size)/2) * Math.max(0,size-Math.abs(z-origin.y-size)/2);
    samples=0;
    check(x,z);
    assert.equal(samples,size*size-overlap);
  }
  for (const [x,z] of [[-604,534],[-640,535],[-605,528],[0,0],[18,16],[-18,-20]]) check(x,z);
});

test("the grass upload budget skips a large late gap even after eleven equal gaps", async () => {
  const { meadowBatch } = await import("../app/lib/game/meadowView.ts");
  const block = 128, geo = new THREE.InstancedBufferGeometry();
  const data = new Float32Array(160 * block * 4);
  for (let i=0; i<data.length/4; i++) {
    const cell = Math.floor(i/block);
    data[4*i] = (cell%20+.5)*4.5;
    data[4*i+1] = (Math.floor(cell/20)+.5)*4.5;
    data[4*i+3] = i;
  }
  const off = new THREE.InstancedBufferAttribute(data, 4);
  geo.setAttribute("aOff", off);
  const update = meadowBatch(geo), active = new Uint8Array(800).fill(1);
  update(active, 1);
  const gpu = data.slice();
  off.clearUpdateRanges();
  for (let i=0; i<=33; i+=3) active[i] = 0;
  active[138] = 0;
  update(active, 1);
  assert.equal(geo.instanceCount, 147*block);
  assert.equal(off.updateRanges.length, 12);
  assert.equal(off.updateRanges.reduce((n,r)=>n+r.count,0), 15*block*4);
  for (const {start,count} of off.updateRanges) gpu.set(data.subarray(start,start+count),start);
  assert.deepEqual(gpu.subarray(0,geo.instanceCount*4), data.subarray(0,geo.instanceCount*4));
});

test("relocating a clump supersedes pending swaps and uploads only the populated prefix", () => {
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.2), new THREE.MeshBasicMaterial(), 1024);
  group.add(mesh);
  const camera = new THREE.PerspectiveCamera(54,1,.1,80);
  const place = (positions) => {
    mesh.count = positions.length;
    positions.forEach((z,i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0,0,z));
      mesh.setColorAt(i, new THREE.Color((z+20)/40,.3,.2));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  };
  const frame = () => {
    camera.updateMatrixWorld();
    frameScenery(camera, undefined, undefined, group);
  };
  place([-3,-4,-5,2]);
  frame();
  const attributes = [mesh.instanceMatrix,mesh.instanceColor];
  for (const attr of attributes) attr.clearUpdateRanges();
  camera.rotation.y = Math.PI;
  frame();
  assert.ok(mesh.instanceMatrix.updateRanges.length > 0);
  // Before the deferred draw, a new patch replaces every slot in order.
  place([4,5,6,7,8,9]);
  frame();
  for (const attr of attributes) {
    assert.deepEqual(attr.updateRanges,[{ start:0, count:6*attr.itemSize }]);
  }
});

test("sunlight keeps PCF depth precision, comparison and filtering with a single colour channel", async () => {
  const { setSunShadow } = await import("../app/lib/game/outdoorLight.ts");
  const shadow = new THREE.DirectionalLight().shadow;
  const renderer = { shadowMap: { type: THREE.PCFShadowMap }, capabilities: { reversedDepthBuffer: false } };
  setSunShadow(shadow, 2048, renderer);
  const map = shadow.map, depth = map.depthTexture;
  assert.equal(map.texture.format, THREE.RedFormat);
  assert.equal(map.texture.type, THREE.UnsignedByteType);
  assert.equal(depth.format, THREE.DepthFormat);
  assert.equal(depth.type, THREE.UnsignedIntType);
  assert.equal(depth.compareFunction, THREE.LessEqualCompare);
  assert.equal(depth.minFilter, THREE.LinearFilter);
  assert.equal(depth.magFilter, THREE.LinearFilter);
  let disposed = 0;
  map.addEventListener("dispose", () => disposed++);
  setSunShadow(shadow, 2048, renderer);
  assert.equal(shadow.map, map);
  assert.equal(disposed, 0);
  renderer.capabilities.reversedDepthBuffer = true;
  setSunShadow(shadow, 1024, renderer);
  assert.equal(disposed, 1);
  assert.equal(shadow.map.depthTexture.compareFunction, THREE.GreaterEqualCompare);
  assert.deepEqual(shadow.mapSize.toArray(), [1024, 1024]);
  assert.deepEqual([shadow.map.width, shadow.map.height], [1024, 1024]);
  renderer.shadowMap.type = THREE.VSMShadowMap;
  setSunShadow(shadow, 1024, renderer);
  assert.equal(shadow.map, null);
});

test("losing a GL context releases instance buffers without detaching live shadows or fruit", () => {
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera(), shrubs = new THREE.Group();
  const shrub = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), new THREE.MeshStandardMaterial(), 1);
  shrub.castShadow = shrub.userData.fixedShadow = true;
  shrubs.add(shrub);
  const frame = () => frameScenery(camera, light, { depth }, shrubs);
  frame(); frame(); draw();
  const caster = depth.trees.children[0];
  const berries = new THREE.InstancedMesh(shrub.geometry, shrub.material, 5);
  const releases = [];
  for (const mesh of [berries, shrub, caster]) {
    const retired = () => {
      mesh.removeEventListener("dispose", retired);
      releases.push(mesh);
    };
    mesh.addEventListener("dispose", retired);
    releaseInstanceBuffers(mesh);
  }
  assert.deepEqual(releases, [berries, shrub, caster]);
  assert.equal(berries.count, 5);
  depth.releaseTarget();
  frame();
  assert.equal(depth.trees.children.length, 1);
  assert.equal(caster.parent, depth.trees);
  assert.equal(caster.count, 1);
  shrub.dispose();
  assert.equal(caster.parent, null);
  berries.dispose();
  assert.equal(releases.length, 3);
  depth.dispose();
});

test("a doorway colour view cannot consume a plant edit before the next sun pass", () => {
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera(), floor = new THREE.Group();
  const fern = new THREE.InstancedMesh(new THREE.SphereGeometry(.2), new THREE.MeshStandardMaterial(), 1);
  fern.castShadow = fern.userData.fixedShadow = true;
  floor.add(fern);
  const frame = () => frameScenery(camera, light, { depth }, floor);
  frame(); frame(); draw();
  assert.ok(depth.reusable);
  frameScenery(camera, undefined, undefined, floor);
  assert.ok(depth.reusable);
  fern.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1, 0, 0));
  fern.instanceMatrix.needsUpdate = true;
  frameScenery(camera, undefined, undefined, floor);
  frame();
  assert.ok(!depth.reusable);
  assert.equal(depth.trees.children[0].instanceMatrix.array[12], 1);
  depth.dispose();
});

test("the sun keeps only shrubs crossing the exposed strip even when all their spheres overlap it", () => {
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera();
  const group = new THREE.Group();
  const stems = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, 4, .2, 2, 2, 2), new THREE.MeshStandardMaterial(), 3);
  stems.castShadow = true;
  stems.userData.fixedShadow = true;
  group.add(stems);
  // A thin bush just inside, one straddling the old edge, one still outside.
  [4.6, 5.05, 5.9].forEach((x, i) => stems.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2, 0)));
  const frame = () => frameScenery(camera, light, { depth }, group);
  frame(); frame(); draw();
  const caster = depth.trees.children[0];
  assert.equal(caster.count, 2);
  light.position.x = light.target.position.x = 16 * 10 / 512;
  frame();
  assert.ok(depth.reusable && depth.trees.visible);
  assert.equal(caster.count, 1);
  assert.equal(caster.instanceMatrix.array[12], Math.fround(5.05));
  depth.dispose();
});

test("the river's scissor narrows the reflected view alone and keeps every edge texel", async () => {
  const { RiverCrop } = await import("../app/lib/game/riverView.ts");
  const clip = new RiverCrop(), camera = new THREE.PerspectiveCamera(54, 1.6, .1, 200);
  const sceneCamera = new THREE.PerspectiveCamera();
  const viewOf = c => new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
  const other = viewOf(sceneCamera);
  assert.equal(clip.apply(other), other);
  for (const size of [384, 640]) {
    const rect = new THREE.Vector4(17, 74, size * .5, size * .6);
    clip.prepare(camera, rect, size);
    camera.position.set(1, -3, 5);
    camera.lookAt(0, 0, -17);
    camera.setViewOffset(size + 20, size + 8, 15, 5, size, size);
    camera.updateMatrixWorld();
    const view = viewOf(camera), original = view.clone(), before = camera.projectionMatrix.clone();
    const cropped = clip.apply(view);
    assert.notEqual(cropped, view);
    assert.equal(clip.apply(other), other);
    for (const z of [-.9, .25, .97]) {
      const sample = (x, y) => new THREE.Vector3(x * 2 / size - 1, y * 2 / size - 1, z).unproject(camera);
      for (const x of [rect.x, rect.x + rect.z]) {
        for (const y of [rect.y, rect.y + rect.w]) assert.ok(cropped.containsPoint(sample(x, y)));
      }
      const missed = sample(size * .95, size * .4);
      assert.ok(view.containsPoint(missed));
      assert.ok(!cropped.containsPoint(missed));
    }
    assert.ok(camera.projectionMatrix.equals(before));
    assert.ok(view.planes.every((p,i) => p.equals(original.planes[i])));
  }
});

test("a narrow river can use a strict subset of the main prefix without losing the other trees", () => {
  const eye = new THREE.PerspectiveCamera(54, 1, .1, 80), mirror = eye.clone();
  const group = new THREE.Group(), geo = new THREE.SphereGeometry(.18, 12, 10);
  geo.computeBoundingBox();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), 3);
  group.add(mesh);
  mesh.userData.treeBounds = geo.boundingBox;
  [-3, 3, 9].forEach((x,i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x,0,-10));
    mesh.setColorAt(i, new THREE.Color(i+1, 0, 0));
  });
  const main = new THREE.Frustum().setFromProjectionMatrix(eye.projectionMatrix);
  frameScenery(eye, undefined, undefined, group);
  for (const id of [1, 0, 1]) {
    mirror.setViewOffset(640, 640, id * 320, 0, 320, 640);
    const crop = new THREE.Frustum().setFromProjectionMatrix(mirror.projectionMatrix);
    assert.ok(mesh.intersectsFrustum(crop));
    mesh.onBeforeRender(null,null,mirror);
    assert.equal(mesh.count, 1);
    assert.equal(mesh.instanceColor.getX(0), id+1);
    assert.equal(mesh.instanceMatrix.array[12], id * 6 - 3);
    mesh.onAfterRender();
    assert.ok(mesh.intersectsFrustum(main));
    mesh.onBeforeRender(null,null,eye);
    assert.equal(mesh.count, 2);
    assert.deepEqual([mesh.instanceColor.getX(0), mesh.instanceColor.getX(1)].sort(), [1,2]);
    mesh.onAfterRender();
    assert.equal(mesh.count, 3);
  }
});

test("the river and land can both have exclusive trees without leaking matrices or colours", () => {
  const eye = new THREE.PerspectiveCamera(54, 1, .1, 200);
  const side = eye.clone(), group = new THREE.Group();
  const positions = [0, -4, 2, -2, 4, 6, 8, 10, 12, 14, 16, 18];
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.1), new THREE.MeshBasicMaterial(), positions.length);
  mesh.geometry.computeBoundingBox();
  mesh.userData.treeBounds = mesh.geometry.boundingBox;
  group.add(mesh);
  positions.forEach((x,i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x,0,-10));
    mesh.setColorAt(i, new THREE.Color(x+10,1,1));
  });
  const terrain = { revision: 1, hidesSphere: () => false, river: { apply: view => view } };
  const read = () => Array.from({length:mesh.count}, (_,i) => {
    const x = mesh.instanceMatrix.array[i*16+12];
    assert.equal(mesh.instanceColor.getX(i),x+10);
    return x;
  }).sort((a,b) => a-b);
  const check = (camera, x) => {
    camera.position.x = x;
    camera.updateMatrixWorld();
    const f = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    assert.ok(mesh.intersectsFrustum(f));
    mesh.onBeforeRender(null,null,camera);
    assert.deepEqual(read(), positions.filter(t => Math.abs(t-x)<5).sort((a,b) => a-b));
    mesh.onAfterRender();
    assert.deepEqual(read(), [...positions].sort((a,b) => a-b));
  };
  frameScenery(eye,undefined,{terrain},group);
  for (const x of [4,4,12,12,6,-2,2,10,14]) {
    check(side,x);
    check(eye,0);
    frameScenery(eye,undefined,{terrain},group);
  }
});

test("coarse terrain selects all tile subsets without changing PBR vertices, skirts or the relief map", async () => {
  const { coarseTerrain } = await import("../app/lib/game/coarseTerrain.ts");
  const cover = { matches: () => true, hides: () => false };
  const batch = coarseTerrain(cover);
  const tile = (id) => {
    const geo = new THREE.BufferGeometry();
    const a = new THREE.InterleavedBuffer(new Float32Array(4 * 12), 12);
    for (let i=0; i<a.array.length; i++) a.array[i] = id*100 + i;
    for (const [key,size,start] of [["position",3,0],["normal",3,3],["weights",4,6],["weightsB",2,10]]) {
      geo.setAttribute(key,new THREE.InterleavedBufferAttribute(a,size,start));
    }
    geo.setAttribute("color",new THREE.Float32BufferAttribute(Array.from({length:12},(_,i) => 100*id+i),3));
    geo.userData.surface = 3;
    geo.setIndex([0,2,1,1,3,2]);
    return geo;
  };
  const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().makeScale(.001,.001,.001));
  for (const size of [1,2,3,4]) {
    let active = 0;
    const parts = Array.from({length:size}, (_,i) => tile(i));
    const { geometry, intersects } = batch(parts,i => !(active & (1<<i)));
    assert.equal(geometry.userData.surface,size*3);
    const palette = parts.flatMap(p => [...p.attributes.color.array.slice(0,9)]);
    assert.deepEqual([...geometry.attributes.color.array.slice(0,9*size)],palette);
    const other = batch(parts,() => false);
    assert.equal(other.geometry.index,geometry.index);
    assert.equal(other.intersects(view),true);
    for (active=0; active<(1<<size); active++) {
      assert.equal(intersects(view),!!active);
      const {start,count} = geometry.drawRange;
      const expanded = (g,ids) => Array.from(ids, i => {
        const attr = g.attributes.position;
        return [...attr.data.array.slice(i*12,i*12+12),...g.attributes.color.array.slice(i*3,i*3+3)];
      });
      const expected = parts.flatMap((p,i) => active & (1<<i) ? expanded(p,p.index.array) : []);
      assert.deepEqual(expanded(geometry,geometry.index.array.slice(start,start+count)),expected);
      assert.equal(geometry.index.version,0);
      assert.equal(other.geometry.drawRange.count,size*6);
    }
  }
});

test("switching between a river bank and its reflection reuses both terrain index ranges", async () => {
  const { TerrainCover, terrainView } = await import("../app/lib/game/terrainView.ts");
  const camera = new THREE.PerspectiveCamera(54, 1, .1, 200);
  const cover = new TerrainCover(), tile = new THREE.BufferGeometry();
  tile.setAttribute("position",new THREE.Float32BufferAttribute([
    0,0,-6, 1,0,-6, 0,1,-6, 0,0,9, 0,1,9, 1,0,9,
  ],3));
  tile.setIndex([0,1,2,3,4,5]);
  cover.update(camera);
  const draw = terrainView(tile, [3,6], cover);
  const main = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const mirror = new THREE.Frustum().setFromProjectionMatrix(
    camera.projectionMatrix.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  const current = new THREE.Frustum();
  const check = (view,expected) => {
    assert.ok(draw(current.copy(view)));
    const { start, count } = tile.drawRange;
    assert.deepEqual([...tile.index.array.slice(start, start+count)], expected);
  };
  check(main, [0,1,2]);
  check(mirror, [3,4,5]);
  const version = tile.index.version;
  tile.index.clearUpdateRanges();
  for (let i=0; i<10; i++) {
    check(main, [0,1,2]);
    check(mirror, [3,4,5]);
    assert.equal(tile.index.version, version);
    assert.deepEqual(tile.index.updateRanges, []);
  }
  check(main, [0,1,2]);
});

test("bends that cross behind the camera keep every visible wave tap on sloping water", async () => {
  const { RiverView } = await import("../app/lib/game/riverView.ts");
  const eye = new THREE.PerspectiveCamera(54, 1.6, .1, 200);
  const a = new THREE.Vector3(-3,-.6,3), b = new THREE.Vector3(1,.4,-34), c = new THREE.Vector3(6,1.1,-13);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([a,b,c]));
  const sample = new THREE.Vector3(), plane = new THREE.Vector3();
  for (const size of [384,640]) {
    const view = new RiverView([mesh],size);
    let covered = 0, narrow = 0;
    for (let k=0;k<15;k++) {
      eye.position.set(Math.sin(k)*2, 1+k*.35, 0);
      eye.lookAt(6*Math.cos(k),.5,-12);
      eye.setViewOffset(1440,900,k*13,0,1440,900);
      eye.updateMatrixWorld();
      const action = view.select(eye,0);
      const {x,y,z:w,w:h} = view.rect;
      if (w*h < .9*size*size) narrow++;
      for (let i=0;i<=52;i++) for (let j=0;j<=52-i;j++) {
        sample.copy(a).multiplyScalar((52-i-j)/52).addScaledVector(b,i/52).addScaledVector(c,j/52);
        plane.copy(sample).setY(0).project(eye);
        sample.project(eye);
        if (Math.max(Math.abs(sample.x),Math.abs(sample.y),Math.abs(sample.z)) > 1) continue;
        covered++;
        assert.equal(action, "draw");
        for (const shift of [-.042,.042]) {
          const tap = v => THREE.MathUtils.clamp(.5+.5*v+shift,.002,.998)*size;
          const u = tap(-plane.x), v = tap(plane.y);
          assert.ok(Math.floor(u-.5)>=x && Math.ceil(u-.5)<x+w);
          assert.ok(Math.floor(v-.5)>=y && Math.ceil(v-.5)<y+h);
        }
      }
    }
    assert.ok(covered>5000 && narrow>0);
  }
});

test("long banks drop the distant tip but keep every reflection tap inside 46 m", async () => {
  const { RiverView } = await import("../app/lib/game/riverView.ts");
  const eye = new THREE.PerspectiveCamera(54, 1.6, .1, 220);
  eye.position.set(0,3,0);
  eye.lookAt(0,0,-36);
  eye.updateMatrixWorld();
  const a = new THREE.Vector3(-1,0,-12), b = new THREE.Vector3(1,0,-12), c = new THREE.Vector3(65,0,-90);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([a,b,c]));
  const point = new THREE.Vector3();
  for (const size of [384,640]) {
    const view = new RiverView([mesh],size);
    assert.equal(view.select(eye,0), "draw");
    assert.equal(view.select(eye,0,true), "reuse");
    const {x,y,z:w,w:h} = view.rect;
    assert.ok(x > (.5-.5*c.clone().project(eye).x)*size + 1);
    let covered = 0;
    for (let i=0;i<=100;i++) for (let j=0;j<=100-i;j++) {
      point.copy(a).multiplyScalar((100-i-j)/100).addScaledVector(b,i/100).addScaledVector(c,j/100);
      if (point.distanceTo(eye.position)>46) continue;
      covered++;
      point.project(eye);
      for (const shift of [-.042,.042]) {
        const u = (.5-.5*point.x+shift)*size, v = (.5+.5*point.y+shift)*size;
        assert.ok(Math.floor(u-.5)>=x && Math.ceil(u-.5)<x+w);
        assert.ok(Math.floor(v-.5)>=y && Math.ceil(v-.5)<y+h);
      }
    }
    assert.ok(covered>2000);
  }
});

test("a river hidden by a narrow bank reappears when the bank opens, even at a fixed eye", async () => {
  const { RiverView } = await import("../app/lib/game/riverView.ts");
  const { TerrainCover } = await import("../app/lib/game/terrainView.ts");
  const eye = new THREE.PerspectiveCamera(50, 1, .1, 200);
  eye.position.set(0,3,0);
  eye.lookAt(0,0,-34);
  eye.updateMatrixWorld();
  const cover = new TerrainCover(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(3,3));
  mesh.rotation.x = -Math.PI/2;
  mesh.position.z = -34;
  const water = new RiverView([mesh],640);
  for (const gap of [false,true,false,true]) {
    const grid = new THREE.BufferGeometry(), points = [];
    for (let z=-42;z<=42;z+=2) for (let x=-42;x<=42;x+=2) {
      points.push(x,z===-16 && (!gap || x!==0) ? 5 : -1,z);
    }
    grid.userData.surface = points.length / 3;
    grid.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    cover.update(eye,grid);
    assert.equal(water.select(eye,0,false,cover), gap ? "draw" : "off");
  }
});

test("preloading counts the four views of a fine PBR tile as one vertex buffer", async () => {
  const { geometryWarmup } = await import("../app/lib/game/geometryWarmup.ts");
  const world = new THREE.Group(), ground = new THREE.Group(), camera = new THREE.Camera();
  ground.name = "ground";
  world.add(ground);
  const warm = geometryWarmup(world,true), geo = new THREE.BufferGeometry();
  const data = new THREE.InterleavedBuffer(new Float32Array(10601*12),12);
  for (const [name,n,offset] of [["position",3,0],["normal",3,3],["weights",4,6],["weightsB",2,10]]) {
    geo.setAttribute(name,new THREE.InterleavedBufferAttribute(data,n,offset));
  }
  const mesh = new THREE.Mesh(geo);
  mesh.userData.kind = "ground";
  ground.add(mesh);
  const draws = [];
  const renderer = {autoClear:true,shadowMap:{needsUpdate:false},getRenderTarget:()=>null,render(stage) {
    for (const obj of stage.children) if (obj.visible) draws.push(obj.geometry.uuid);
  }};
  for(let i=0;i<5;i++) warm.step(renderer,camera);
  assert.deepEqual(draws,[geo.uuid]);
  warm.dispose();
});

test("terrain peak selection preserves the exact maximum at edges, ties and fractional positions", async () => {
  const { peakField } = await import("../app/lib/game/peakField.ts");
  const peaks = [[-32,3,601,73],[32,3,601,73],[120,-18,570,140],[-230,32,718,99],
    [0,0,1800,4], [218,196,1718,102], [-500,210,630,24], [260,-350,100,75]];
  const terrain = peakField(peaks, 520, 425);
  const testPoint = (x,z,base) => {
    let h = base;
    for (const [cx,cz,top,r] of peaks) {
      const d = Math.hypot(x-cx,z-cz)/r;
      h = Math.max(h, 130+(top-130)*Math.exp(-(d**1.6)));
    }
    assert.equal(terrain(x,z,base),h);
  };
  for (let j=-1;j<10;j++) for(let i=-1;i<12;i++) {
    for (const delta of [-1e-8,0,1e-8,31.25,63.9]) {
      testPoint(i*64-260+delta,j*64-212.5-delta,130);
    }
  }
  for (const [x,z] of peaks) testPoint(x,z,130);
  for (let i=0;i<12000;i++) testPoint(380*Math.cos(i*.51),300*Math.sin(i*.17),185+86*Math.sin(i));
  assert.equal(peakField([],200,200)(0,0,140),140);
});

test("the mirror keeps its previous selection until its camera, source or main prefix changes", () => {
  const group = new THREE.Group(), eye = new THREE.PerspectiveCamera(54, 1, .1, 200);
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.2),new THREE.MeshBasicMaterial(),3);
  group.add(mesh);
  const place = (i,x,z) => mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,0,z));
  place(0,0,-8); place(1,0,9); place(2,7,0);
  const mirror = new THREE.Frustum().setFromProjectionMatrix(
    eye.projectionMatrix.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  frameScenery(eye,undefined,undefined,group);
  let queries = 0;
  const read = mesh.getMatrixAt.bind(mesh);
  mesh.getMatrixAt = (...args) => {queries++;return read(...args)};
  assert.ok(mesh.intersectsFrustum(mirror));
  assert.ok(queries>0);
  queries=0;
  assert.ok(mesh.intersectsFrustum(mirror.clone()));
  assert.equal(queries,0);
  mirror.planes[1].constant+=.4;
  assert.ok(mesh.intersectsFrustum(mirror));
  assert.ok(queries>0);
  eye.lookAt(1,0,0);
  eye.updateMatrixWorld();
  frameScenery(eye,undefined,undefined,group);
  queries=0;
  assert.ok(mesh.intersectsFrustum(mirror));
  assert.ok(queries>0);
  for (let i=0;i<3;i++) place(i,0,-8);
  mesh.instanceMatrix.needsUpdate=true;
  frameScenery(eye,undefined,undefined,group);
  assert.equal(mesh.intersectsFrustum(mirror),false);
});

test("plant boxes retain bent tips across the frustum edge without expanding fixed shadow geometry", async () => {
  const { boundScenery } = await createJiti(import.meta.url).import("../app/lib/game/frameScenery.ts");
  const eye = new THREE.OrthographicCamera(-1,1,1,-1,.1,100);
  const view = new THREE.Frustum().setFromProjectionMatrix(eye.projectionMatrix);
  const group = new THREE.Group(), geo = new THREE.BoxGeometry(.04,1.8,.1,3,3,3);
  geo.computeBoundingBox();
  const original = geo.boundingBox.clone();
  const mesh = new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial(),2);
  mesh.userData.fixedShadow=true;
  group.add(mesh);
  mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(1.6,0,-5));
  mesh.setMatrixAt(1,new THREE.Matrix4().makeTranslation(1.17,0,-5));
  boundScenery(mesh,.25,.12);
  frameScenery(eye,undefined,undefined,group);
  assert.ok(mesh.intersectsFrustum(view));
  mesh.onBeforeRender(null,null,eye);
  assert.equal(mesh.count,1);
  assert.ok(Math.abs(mesh.instanceMatrix.array[12]-1.17)<1e-5);
  mesh.onAfterRender();
  assert.ok(geo.boundingBox.equals(original));
  assert.equal(mesh.count,2);
});

test("windmill spars and canvas batch in the rotating frame and stay out of cached building shadows", async () => {
  const { mergeStatic } = await import("../app/lib/game/performance.ts");
  const scene = new THREE.Group(), hub = new THREE.Group(), tower = new THREE.Group();
  scene.add(tower);
  tower.position.set(287,14,95);
  tower.rotation.y = 1.3;
  tower.add(hub);
  hub.name = "blades";
  hub.position.set(3.15,7,0);
  hub.rotation.x = .27;
  const wood = new THREE.MeshStandardMaterial({ color:0x886231 });
  const canvas = new THREE.MeshStandardMaterial({ color:0xffeedd });
  const expected = new Map([[wood,[]],[canvas,[]]]);
  for (let k=0;k<4;k++) {
    const sail = new THREE.Group();
    sail.rotation.x = Math.PI*k/2;
    hub.add(sail);
    for (let i=0;i<9;i++) {
      const material = i === 1 ? canvas : wood;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(.07,.12,1.3),material);
      mesh.castShadow = true;
      mesh.position.set(.25,1+i*.5,.7);
      sail.add(mesh);
      mesh.updateMatrix();
      sail.updateMatrix();
      for (let j=0;j<mesh.geometry.attributes.position.count;j++) {
        const v = new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,j);
        expected.get(material).push(v.applyMatrix4(mesh.matrix).applyMatrix4(sail.matrix));
      }
    }
  }
  const staticCasters = mergeStatic(scene);
  assert.deepEqual(staticCasters,[]);
  const moving = hub.children.filter(o=>o.isMesh);
  assert.equal(moving.length,2);
  assert.equal(moving.reduce((n,m)=>n+m.geometry.index.count,0),4*9*36);
  for (const angle of [0,.89,2.1,4.14,6.27]) {
    hub.rotation.x = angle;
    scene.updateMatrixWorld(true);
    for (const m of moving) {
      assert.ok(m.castShadow && !m.receiveShadow);
      const points = expected.get(m.material);
      assert.equal(points.length,m.geometry.attributes.position.count);
      for (const [j,p] of points.entries()) {
        const v = new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position,j).applyMatrix4(m.matrixWorld);
        assert.ok(v.distanceTo(p.clone().applyMatrix4(hub.matrixWorld)) < 1e-5);
      }
    }
  }
});

test("static scenery trims a colour draw only, even when shadow traversal intervenes before rendering", async () => {
  const { TerrainCover, landscapeRanges } = await import("../app/lib/game/terrainView.ts");
  const { RiverCrop } = await import("../app/lib/game/riverView.ts");
  const vertices = [], indices = [];
  for (const x of [-10,0,10]) {
    const k=vertices.length/3;
    vertices.push(x,0,-8, x+.2,0,-8, x,1,-8);
    for(let i=0;i<128;i++) indices.push(k,k+1,k+2);
  }
  const geo=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo,new THREE.MeshStandardMaterial());
  const cover = new TerrainCover(), camera = new THREE.PerspectiveCamera(54,1,.1,80);
  const view = c => {
    c.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
  };
  const full = {start:0,count:Infinity};
  landscapeRanges([mesh],{terrain:cover});
  const light = new THREE.OrthographicCamera(-50,50,50,-50,.01,100);
  const mirror = camera.clone();
  mirror.position.x=10;
  const eye = view(camera), reflected = view(mirror), shadow = view(light);
  cover.update(camera);
  assert.ok(mesh.intersectsFrustum(eye));
  assert.ok(mesh.intersectsFrustum(shadow));
  assert.deepEqual(geo.drawRange,full);
  mesh.onBeforeRender(null,null,camera);
  assert.deepEqual(geo.drawRange,{start:384,count:384});
  mesh.onAfterRender();
  assert.deepEqual(geo.drawRange,full);
  cover.river = new RiverCrop();
  cover.river.prepare(mirror,new THREE.Vector4(0,0,640,640),640);
  assert.ok(mesh.intersectsFrustum(reflected));
  assert.ok(mesh.intersectsFrustum(shadow));
  mesh.onBeforeRender(null,null,mirror);
  assert.deepEqual(geo.drawRange,{start:768,count:384});
  mesh.onAfterRender();
  assert.deepEqual(geo.drawRange,full);
  // The actual reflector narrows its camera in the scene hook. The
  // resulting view is already cropped but still belongs to the mirror.
  const scene = new THREE.Scene(), target = new THREE.WebGLRenderTarget(640,640);
  target.scissorTest=true;
  const clip = cover.river;
  clip.prepare(mirror,new THREE.Vector4(100,33,420,460),640);
  const clipped = clip.apply(reflected);
  assert.notEqual(clipped,reflected);
  clip.render(scene,target,()=>{
    scene.onBeforeRender({getRenderTarget:()=>target},scene,mirror,target);
    const partial=view(mirror);
    assert.equal(clip.apply(partial),partial);
    assert.ok(mesh.intersectsFrustum(partial));
    assert.ok(mesh.intersectsFrustum(shadow));
    assert.deepEqual(geo.drawRange,full);
    mesh.onBeforeRender(null,null,mirror);
    assert.deepEqual(geo.drawRange,{start:768,count:384});
    mesh.onAfterRender();
    assert.deepEqual(geo.drawRange,full);
  });
  assert.equal(clip.apply(reflected),clipped);
  target.dispose();
  mesh.position.x=-10;
  mesh.updateMatrixWorld(true);
  assert.ok(mesh.intersectsFrustum(eye));
  mesh.onBeforeRender(null,null,camera);
  assert.deepEqual(geo.drawRange,full);
  assert.deepEqual([...geo.index.array],indices);
});

test("the river trims hidden ends but preserves both faces and the order of bends", async () => {
  const { TerrainCover, landscapeRanges } = await import("../app/lib/game/terrainView.ts");
  const camera = new THREE.PerspectiveCamera(54,1,.1,80);
  const terrain = new TerrainCover(), eye = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  terrain.update(camera);
  const pos = [], indices = [];
  for (const x of [-30,1,18,0,20]) {
    const i = pos.length/3;
    pos.push(x,0,-10, x,0,-11, x+1,0,-10);
    for (let j=0; j<32; j++) indices.push(i,i+1,i+2);
  }
  const geo = new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setIndex(indices);
  const material = new THREE.MeshPhysicalMaterial({ transparent:true, side:THREE.DoubleSide });
  const river = new THREE.Mesh(geo,material), other = new THREE.Mesh(geo.clone(),material);
  river.userData.kind = "water";
  const original = other.intersectsFrustum;
  landscapeRanges([river,other],{terrain});
  assert.equal(other.intersectsFrustum,original);
  assert.ok(river.intersectsFrustum(eye));
  river.onBeforeRender(null,null,camera);
  assert.deepEqual(geo.drawRange,{start:96,count:288});
  assert.deepEqual([...geo.index.array],indices);
  assert.equal(material.side,THREE.DoubleSide);
  assert.equal(material.forceSinglePass,false);
  river.onAfterRender();
  assert.deepEqual(geo.drawRange,{start:0,count:Infinity});
});

test("fully rough fur reuses the PMREM texel while preserving both lighting terms", async () => {
  const { furMaps, furPhysical } = await import("../app/lib/game/surfaceLight.ts");
  assert.ok(furPhysical.includes("material.roughness = 1.0;"));
  assert.ok(!furPhysical.includes("dFdx( nonPerturbedNormal )"));
  assert.ok(furMaps.includes("iblIrradiance += getIBLIrradiance( geometryNormal )"));
  assert.ok(furMaps.includes("vec3 iblRadiance = iblIrradiance * RECIPROCAL_PI"));
  assert.ok(furMaps.includes("radiance += iblRadiance;"));
});

test("distant renewals and reordered plants preserve only an exact set of saved shadow casters", () => {
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera(), floor = new THREE.Group();
  const fern = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1,2,2,2), new THREE.MeshStandardMaterial(), 8);
  fern.castShadow = fern.userData.fixedShadow = true;
  floor.add(fern);
  const frame = () => frameScenery(camera, light, { depth }, floor);
  const put = (...xs) => {
    fern.count = xs.length;
    xs.forEach((x,i) => fern.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x,0,0)));
    fern.instanceMatrix.needsUpdate = true;
  };
  put(-20, 1, 2, 20);
  frame(); frame(); draw();
  const caster = depth.trees.children[0];
  assert.ok(depth.reusable);
  assert.equal(caster.count, 2);
  put(2, 21, 1);
  frame();
  assert.ok(depth.reusable);
  put(2, 1, 11, -11);
  frameScenery(camera, undefined, undefined, floor);
  assert.ok(depth.reusable);
  for (const edit of [
    () => put(2, 2),
    () => put(2, 1, 5.3), // edge of a fern whose centre misses the map
    () => put(2),
    () => { put(1,2); fern.setMatrixAt(0,new THREE.Matrix4().makeScale(1,2,1).setPosition(1,0,0)); },
    () => { put(1,2); fern.setMatrixAt(1,new THREE.Matrix4().makeTranslation(2,0,.001)); },
  ]) {
    edit();
    frame();
    assert.equal(depth.reusable, false);
    put(1,2); frame(); draw();
    assert.equal(depth.reusable, true);
  }
  depth.dispose();
});

test("plant checks use the saved sun frustum after a scroll, not the current edge buffer", () => {
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera(), group = new THREE.Group();
  const stone = new THREE.InstancedMesh(new THREE.BoxGeometry(.2,.2,.2,2,2,2), new THREE.MeshStandardMaterial(), 3);
  group.add(stone);
  stone.castShadow = stone.userData.fixedShadow = true;
  const frame = () => frameScenery(camera, light, { depth }, group);
  const fill = (edge) => {
    stone.count = 3;
    for (const [i,x] of [-4.7,0,edge].entries()) stone.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,0,0));
    stone.instanceMatrix.needsUpdate = true;
  };
  fill(20); frame(); frame(); draw();
  const caster = depth.trees.children[0];
  assert.equal(caster.count, 2);
  for (const x of [5.4,5.6,5.2]) {
    light.position.x = light.target.position.x = 1.25;
    fill(x);
    frame();
    assert.equal(depth.reusable,true);
    assert.equal(caster.count,1);
    assert.ok(Math.abs(caster.instanceMatrix.array[12]-x) < .001);
    draw();
  }
  // With the view shifted right, this change lies just outside today's
  // left edge. It would be copied back into view on the return trip.
  stone.setMatrixAt(0,new THREE.Matrix4().makeTranslation(-4.6,0,0));
  stone.instanceMatrix.needsUpdate = true;
  frame();
  assert.equal(depth.reusable,false);
  depth.dispose();
});

test("felling the last tree refreshes the whole map including earlier batches and an empty forest", () => {
  const { depth, draw, light } = forestLight();
  const camera = new THREE.PerspectiveCamera(), floor = new THREE.Group(), trees = new THREE.Group();
  function add(group, x) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.4,2,.4,2,2,2), new THREE.MeshStandardMaterial(), 1);
    mesh.castShadow = mesh.userData.fixedShadow = true;
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(x,0,0));
    group.add(mesh);
    return mesh;
  }
  const fern = add(floor, 1), tree = add(trees, 2);
  tree.geometry.computeBoundingBox();
  tree.userData.treeBounds = tree.geometry.boundingBox.clone().expandByScalar(.3);
  const frame = () => frameScenery(camera, light, { depth }, floor, trees);
  const counts = () => depth.trees.children.map(c => c.count);
  frame(); frame(); draw();
  light.position.x = light.target.position.x = .625;
  fern.instanceMatrix.needsUpdate = tree.instanceMatrix.needsUpdate = true;
  frame();
  assert.ok(depth.reusable);
  assert.deepEqual(counts(), [0,0]);
  draw();
  tree.count = 0;
  fern.instanceMatrix.needsUpdate = true;
  frame();
  assert.ok(!depth.reusable);
  assert.deepEqual(counts(), [1,0]);
  draw();
  tree.count = 1;
  frame();
  assert.ok(!depth.reusable);
  assert.deepEqual(counts(), [1,1]);
  depth.dispose();
});

test("blades, seed heads and flowers reject distant roots before the first map sample",async()=>{
  const {createGrass}=await createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}}).import("../app/lib/game/grass.ts");
  const {mesh}=createGrass("spring");
  assert.equal(mesh.children.length,3);
  for(const {geometry,material} of mesh.children) {
    const sh={uniforms:{},vertexShader:THREE.ShaderLib.lambert.vertexShader,fragmentShader:""};
    material.onBeforeCompile(sh,{});
    const density=sh.vertexShader.indexOf("smoothstep(span * .354,span * .48,dist)");
    const exit=sh.vertexShader.indexOf("return;",density);
    const tuft=sh.vertexShader.indexOf("placeIn(wxz0");
    assert.ok(tuft>0);
    const field = sh.uniforms.uField.value;
    assert.equal(field.image.width, 1024);
    assert.equal(field.magFilter, THREE.LinearFilter);
    assert.equal(field.wrapS, THREE.RepeatWrapping);
    assert.ok(sh.vertexShader.includes("texture2D(uField"));
    assert.ok(density>tuft && density>0);
    assert.ok(sh.vertexShader.indexOf("vec3 objectNormal")>exit);
    assert.ok(exit>density && exit<sh.vertexShader.indexOf("texture2D(uMap"));
    geometry.dispose();
    material.dispose();
  }
});
