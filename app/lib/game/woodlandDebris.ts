import * as THREE from "three";
import { surfaceHeight, pathDistance, woodedAt, yardDistance, riverDistance, type Station } from "./world3d";
import { cleared, type Clearing } from "./plantPatches";
import { cellWindow } from "./plantScatter";
import { groundLook } from "./groundLook";

// Include a few real curled leaves and pieces of scree within reach of the player.
// Always sample from the same world cells, including after a train journey.
function random(i: number, j: number, k: number) {
  let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ Math.imul(k, 2798796415);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function curledLeaves() {
  const pos: number[] = [],
    color: number[] = [],
    index: number[] = [];
  for (let i = 0; i < 11; i++) {
    const a = random(i, 1, 1) * 6.28,
      c = Math.cos(a),
      s = Math.sin(a);
    const x = random(i, 2, 2) - 0.5,
      z = random(i, 3, 3) - 0.5,
      len = 0.097 + random(i, 3, 4) * 0.128;
    const k = pos.length / 3,
      shade = 0.46 + random(i, 4, 5) * 0.8;
    for (let n = 0; n <= 4; n++) {
      const t = n * 0.25;
      for (const side of [-1, 0, 1]) {
        const v = side * len * 0.31 * Math.sin(t * Math.PI);
        pos.push(
          x + t * len * c - v * s,
          0.012 + (0.016 + 0.018 * Math.sin(i)) * t * t + 0.022 * Math.abs(side) * Math.sin(t * 3),
          z + t * len * s + v * c,
        );
        const b = shade * (side === 0 ? 0.81 : 1);
        color.push(b, b * (0.68 + 0.21 * Math.cos(i)), b * 0.51);
      }
      if (n)
        for (let f = 0; f < 2; f++) {
          const j = k + 3 * n + f;
          index.push(j - 3, j - 2, j, j, j - 2, j + 1);
        }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function woodlandDebris(group: THREE.Group, station: Station) {
  const loose = new THREE.InstancedMesh(
    curledLeaves(),
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
    1000,
  );
  const granite = new THREE.IcosahedronGeometry(1, 0);
  const vertex = granite.getAttribute("position");
  for (let i = 0; i < vertex.count; i++) {
    const x = vertex.getX(i),
      y = vertex.getY(i),
      z = vertex.getZ(i);
    vertex.setXYZ(i, x + 0.23 * y, y * 0.48 + 0.11 * x * z, z + 0.22 * x);
  }
  granite.computeVertexNormals();
  const stones = new THREE.InstancedMesh(
    granite,
    new THREE.MeshStandardMaterial({ roughness: 0.93, flatShading: true }),
    1600,
  );
  for (const im of [loose, stones]) {
    // A first leaf may arrive only after leaving the yard. Give the
    // empty batch the same shader inputs it will have on the trail.
    im.setColorAt(0, new THREE.Color());
    im.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(im);
  }
  const matrix = new THREE.Matrix4(),
    pos = new THREE.Vector3(),
    scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0),
    normal = new THREE.Vector3(),
    turn = new THREE.Quaternion();
  const hues = ["#a59883", "#716551", "#867965", "#575440", "#b29d7c"].map((h) => new THREE.Color(h));
  const deciduous = station === "winter" || station === "autumn";
  // The slope, tint and pebble offsets are fixed. Only distance fade and
  // snow cover change when revisiting a cell of the forest floor.
  const at = cellWindow(37, (i, j, x, z) => {
    const px = i + random(i, j, 1), pz = j + random(i, j, 2);
    if (Math.hypot(px - x, pz - z) > 18) return undefined;
    const wood = woodedAt(px, pz), path = Math.min(yardDistance(px, pz), pathDistance(px, pz));
    const bank = riverDistance(px, pz);
    if (bank < 1.6 || path < -0.1) return null;
    const foliage = wood > 0.2 && random(i, j, 3) < wood * (deciduous ? 0.94 : 0.54);
    const rubble = random(i, j, 4) < (bank < 6 ? 0.87 : path > 1.3 && path < 3.6 ? 0.66 : 0.14);
    if (!foliage && !rubble) return null;
    normal.set(
      surfaceHeight(px - 0.35, pz) - surfaceHeight(px + 0.35, pz),
      0.7,
      surfaceHeight(px, pz - 0.35) - surfaceHeight(px, pz + 0.35),
    ).normalize();
    if (normal.y < .74) return null;
    const q = new THREE.Quaternion().setFromUnitVectors(up, normal).multiply(turn.setFromAxisAngle(up, random(i, j, 5) * 6.28));
    const leaf = foliage ? {
      height: surfaceHeight(px, pz) + 0.014,
      size: 0.66 + 0.48 * random(i, j, 6),
      tint: new THREE.Color().setHSL(0.044 + random(i, j, 7) * 0.074, 0.34 + random(i, j, 8) * 0.22, 0.25 + random(i, j, 9) * 0.26),
    } : null;
    const rocks = rubble ? Array.from({ length: 4 }, (_, k) => {
      const a = px + (random(i, j, 10 + k) - 0.5) * 0.81, b = pz + (random(i, j, 16 + k) - 0.5) * 0.81;
      return {
        x: a, z: b, y: surfaceHeight(a,b), size: 0.023 + random(i, j, 21 + k) ** 2 * 0.108,
        hue: hues[Math.floor(random(i, j, 26 + k) * hues.length)]!,
      };
    }) : null;
    return { px, pz, q, leaf, rocks };
  });
  let lastX = Infinity,
    lastZ = Infinity;
  const empty:Clearing[]=[];
  let previous: Clearing[]|undefined;
  return (x: number, z: number, boxes:Clearing[]=empty) => {
    if(boxes!==previous){ lastX=Infinity; previous=boxes; }
    loose.visible = groundLook.snowCover.value < 0.42;
    stones.visible = groundLook.snowCover.value < 0.76;
    if (Math.hypot(lastX - x, lastZ - z) < 1.2) return;
    lastX = x;
    lastZ = z;
    let leaves = 0,
      pebbles = 0;
    for (let i = Math.floor(x) - 18; i <= x + 18; i++)
      for (let j = Math.floor(z) - 18; j <= z + 18; j++) {
        const spot = at(i, j, x, z);
        if (!spot) continue;
        const { px, pz, q, leaf, rocks } = spot;
        const dist = Math.hypot(px - x, pz - z);
        if (dist > 18 || cleared(px,pz,boxes,.74)) continue;
        const fade = THREE.MathUtils.smoothstep(18 - dist, 0, 5);
        if (leaf && leaves < loose.instanceMatrix.count) {
          matrix.compose(pos.set(px, leaf.height, pz), q, scale.setScalar(leaf.size * fade));
          loose.setMatrixAt(leaves, matrix);
          loose.setColorAt(leaves++, leaf.tint);
        }
        if (rocks) {
          for (let k = 0; k < rocks.length && pebbles < stones.instanceMatrix.count; k++) {
            const rock = rocks[k]!;
            const size = rock.size * fade * (k === 0 ? 1.34 : 0.72);
            matrix.compose(pos.set(rock.x, rock.y - size * 0.092, rock.z), q, scale.set(size, size * 0.87, size * 0.73));
            stones.setMatrixAt(pebbles, matrix);
            stones.setColorAt(pebbles++, rock.hue);
          }
        }
      }
    loose.count = leaves;
    stones.count = pebbles;
    for (const im of [loose, stones]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  };
}
