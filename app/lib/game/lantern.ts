import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { BuildMaterials } from "./building";
import { mergeStatic } from "./performance";

const bronze = new T.MeshStandardMaterial({
  color: 0x815531,
  roughness: 0.47,
  metalness: 0.53,
});
const iron = new T.MeshStandardMaterial({
  color: 0x443630,
  roughness: 0.62,
  metalness: 0.38,
});

// Power down at the source. SiteLights skips a zero-intensity lamp before
// checking its bounds or allocating a slot in the pixel lighting loop.
export function lightPost(
  light: T.PointLight,
  pane: T.MeshStandardMaterial,
  sun: number,
  aqua: boolean,
) {
  const level = 1 - T.MathUtils.smoothstep(sun, 0, 0.62);
  light.intensity = 30 * level;
  light.color.setHex(aqua ? 0x75ffdb : 0xffb04a);
  pane.color.setHex(aqua ? 0x75c7bf : 0xe9b368);
  pane.emissive.setHex(aqua ? 0x60ffe3 : 0xffb348);
  pane.emissiveIntensity = 0.08 + 1.57 * level;
}

export function lanternParts(m: BuildMaterials) {
  const stand = new T.Group(),
    cage = new T.Group();
  const pane = new T.MeshStandardMaterial({ roughness: 0.27, metalness: 0.08 });
  function put(
    group: T.Group,
    shape: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z = 0,
  ) {
    const piece = new T.Mesh(shape, mat);
    piece.position.set(x, y, z);
    group.add(piece);
    return piece;
  }
  // An oak knee supporting the cross arm. A stone shoe extends below
  // grade so the downhill edge stays grounded when the post is turned.
  function timber(x: number, y: number, w: number, h: number, d: number) {
    return put(
      stand,
      new RoundedBoxGeometry(w, h, d, 1, 0.009),
      m.planks,
      x,
      y,
    );
  }
  timber(0, 1.43, 0.17, 2.38, 0.17);
  timber(0.321, 2.45, 1.03, 0.13, 0.146);
  timber(0.278, 2.154, 0.632, 0.082, 0.083).rotation.z = 0.795;
  put(
    stand,
    new T.CylinderGeometry(0.166, 0.25, 0.58, 8),
    m.masonry,
    0,
    -0.015,
  );
  put(
    stand,
    new T.CylinderGeometry(0.195, 0.207, 0.068, 8),
    m.masonry,
    0,
    0.265,
  );
  for (const y of [0.36, 1.98, 2.49])
    put(stand, new T.BoxGeometry(0.185, 0.062, 0.185), iron, 0, y);
  put(
    stand,
    new T.CylinderGeometry(0.01, 0.161, 0.14, 4),
    iron,
    0,
    2.68,
  ).rotation.y = Math.PI / 4;
  for (const [x, y] of [
    [0.042, 1.96],
    [0.468, 2.39],
    [0.76, 2.45],
  ] as const)
    put(
      stand,
      new T.CylinderGeometry(0.033, 0.033, 0.195, 8),
      iron,
      x,
      y,
    ).rotation.x = Math.PI / 2;

  // Hanging hexagonal lantern with a rolled copper rim, ribs and finial.
  const x = 0.68,
    y = 1.94;
  function turned(
    mat: T.Material,
    r1: number,
    r2: number,
    h: number,
    dy: number,
    n = 6,
  ) {
    return put(cage, new T.CylinderGeometry(r1, r2, h, n), mat, x, y + dy);
  }
  put(cage, new T.TorusGeometry(0.056, 0.013, 6, 16), iron, x, y + 0.409);
  turned(bronze, 0.037, 0.238, 0.137, 0.279);
  turned(iron, 0.243, 0.243, 0.024, 0.203);
  turned(bronze, 0.201, 0.19, 0.037, 0.174);
  turned(bronze, 0.153, 0.102, 0.069, -0.221);
  turned(iron, 0.17, 0.174, 0.033, -0.175);
  turned(bronze, 0.048, 0.015, 0.087, -0.29, 10);
  for (let k = 0; k < 6; k++) {
    const t = (k * Math.PI) / 3;
    const rib = put(
      cage,
      new T.CylinderGeometry(0.013, 0.014, 0.366, 6),
      iron,
      x + 0.166 * Math.sin(t),
      y,
      0.166 * Math.cos(t),
    );
    rib.rotation.order = "YXZ";
    rib.rotation.y = t;
    rib.rotation.x = 0.113;
  }
  const lens = turned(pane, 0.18, 0.142, 0.345, 0);
  lens.name = "Lantern glass";
  const light = new T.PointLight(0xffb04a, 30, 10, 1.6);
  light.position.set(x, y, 0);
  cage.add(light);
  lightPost(light, pane, 0, false);
  // One batch per material per construction step. Keep the panes
  // independent so changing one lantern cannot recolour another.
  mergeStatic(stand, Infinity);
  mergeStatic(cage, Infinity);
  return { stand, cage, pane };
}
