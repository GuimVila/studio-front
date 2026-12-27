import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeStatic } from "./performance";

function place(parent: THREE.Group, shape: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(shape, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

function block(
  parent: THREE.Group,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.014,
) {
  const geo = r
    ? new RoundedBoxGeometry(w, h, d, 1, Math.min(w * 0.24, h * 0.24, d * 0.24, r))
    : new THREE.BoxGeometry(w, h, d);
  return place(parent, geo, mat, x, y, z);
}
function surface(color: string, roughness: number, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

// The soundboard follows the outline of the bowl. Separate fingerboard,
// bridge, pegbox and courses so they still read at a grazing angle.
function lute(parent: THREE.Group, ebony: THREE.Material, brass: THREE.Material) {
  const neck = new THREE.Group();
  neck.position.set(-0.58, 1.42, -3.275);
  neck.rotation.z = -0.19;
  neck.scale.set(1, 1.35, 1);
  parent.add(neck);
  const spruce = surface("#dda056", 0.46);
  const profile = new THREE.Shape();
  profile.moveTo(0, -0.32);
  profile.bezierCurveTo(-0.37, -0.32, -0.32, 0.08, -0.058, 0.42);
  profile.lineTo(0.058, 0.42);
  profile.bezierCurveTo(0.32, 0.08, 0.37, -0.32, 0, -0.32);
  const board = new THREE.ExtrudeGeometry(profile, {
    depth: 0.012,
    bevelSegments: 2,
    bevelSize: 0.006,
    bevelThickness: 0.004,
  });
  place(neck, board, spruce, 0, 0, 0);
  const bowl = new THREE.SphereGeometry(1, 36, 18, Math.PI, Math.PI);
  const p = bowl.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i);
    p.setXYZ(i, p.getX(i) * 0.253 * (1 - 0.38 * t), 0.36 * t + 0.04, p.getZ(i) * 0.18 * (1 - 0.4 * t));
  }
  bowl.computeVertexNormals();
  place(neck, bowl, ebony, 0, 0, 0);
  place(neck, new THREE.CircleGeometry(0.091, 36), ebony, 0, 0.062, 0.017);
  for (const r of [0.085, 0.098]) place(neck, new THREE.TorusGeometry(r, 0.004, 6, 36), brass, 0, 0.062, 0.02);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    place(
      neck,
      new THREE.TorusGeometry(0.039, 0.0026, 4, 20),
      spruce,
      Math.cos(a) * 0.039,
      0.062 + Math.sin(a) * 0.039,
      0.021,
    );
  }
  block(neck, ebony, 0, -0.155, 0.029, 0.234, 0.032, 0.026);
  block(neck, ebony, 0, 0.516, 0, 0.108, 0.45, 0.051);
  block(neck, ebony, 0, 0.8, -0.034, 0.095, 0.16, 0.056).rotation.x = -0.48;
  for (let i = 0; i < 10; i++) {
    const y = 0.704 - 0.83 * (1 - 2 ** (-(i + 1) / 12));
    block(neck, brass, 0, y, 0.027, 0.11, 0.004, 0.004, 0);
  }
  for (let i = 0; i < 6; i++) {
    block(neck, brass, (i - 2.5) * 0.014, 0.29, 0.035, 0.002, 0.89, 0.002, 0);
    const y = 0.75 + i * 0.021;
    place(
      neck,
      new THREE.CylinderGeometry(0.013, 0.013, 0.046, 8).rotateZ(Math.PI / 2),
      spruce,
      i % 2 ? 0.064 : -0.064,
      y,
      -0.01 - i * 0.01,
    );
  }
}

// A projected four-pane window. Its mask is evaluated by Three's existing
// spotlight shader, so it remains aligned over the floor and furniture.
function windowLight(room: THREE.Group) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#101010";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#fff";
  ctx.filter = "blur(3px)";
  for (const x of [38, 134]) for (const y of [51, 134]) ctx.fillRect(x, y, 84, 71);
  const beam = new THREE.SpotLight("#ffe3b4", 0, 15, 0.36, 0.19, 1.2);
  beam.map = new THREE.CanvasTexture(c);
  // Start just past the left wall so the table and the player cast shadows
  // through the projected panes without the wall blocking the light itself.
  beam.shadow.camera.near = 3.82;
  beam.shadow.normalBias = 0.019;
  beam.shadow.bias = -0.00032;
  beam.shadow.radius = 2.2;
  beam.position.set(-6.75, 2.77, -1.47);
  beam.target.position.set(-0.46, 0, 0.4);
  room.add(beam, beam.target);
  const pane = room.userData.windowPane as THREE.MeshBasicMaterial;
  // Old glass scatters the view. Sample the existing outdoor capture,
  // reusing its mip chain instead of rendering the world a second time.
  pane.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #ifdef USE_MAP
        vec2 st = vMapUv;
        st.x += .006 * sin(25. * st.y + 2. * sin(18.*st.x));
        st.y += .004 * cos(37. * st.x);
        vec3 outside = texture2D(map,st,1.15).rgb;
        diffuseColor.rgb *= outside * 1.33 + mix(vec3(.055,.078,.025),vec3(.39,.55,.72),smoothstep(.19,.89,st.y));
      #endif
    `,
    );
  };
  const sky = new THREE.Color("#fff9eb"),
    night = new THREE.Color("#294068"),
    amber = new THREE.Color("#ffac68");
  return (sun: number, dusk: number, cloud: number, shadows: boolean) => {
    beam.castShadow = shadows;
    pane.color
      .copy(night)
      .lerp(sky, sun)
      .lerp(amber, dusk * 0.69);
    beam.color.copy(sky).lerp(amber, 0.24 + 0.65 * dusk);
    beam.intensity = sun * (1 - 0.82 * cloud) * 78;
  };
}

export function dressRoom(room: THREE.Group, mats: { planks: THREE.Material; masonry: THREE.Material }) {
  const decor = new THREE.Group();
  const iron = surface("#342c29", 0.67, 0.51),
    copper = surface("#c57841", 0.32, 0.68);
  const glaze = surface("#3c7f7b", 0.26),
    honey = surface("#bc6535", 0.39);
  const brass = surface("#ebbf6b", 0.34, 0.5),
    ebony = surface("#331f14", 0.53);
  const box = block.bind(null, decor);
  const add = place.bind(null, decor);
  const lathe = (mat: THREE.Material, x: number, y: number, z: number, points: [number, number][]) =>
    add(
      new THREE.LatheGeometry(
        points.map(([r, h]) => new THREE.Vector2(r, h)),
        32,
      ),
      mat,
      x,
      y,
      z,
    );
  function pitcher(mat: THREE.Material, x: number, y: number, z: number) {
    lathe(mat, x, y, z, [
      [0, 0],
      [0.088, 0],
      [0.127, 0.075],
      [0.13, 0.14],
      [0.113, 0.2],
      [0.059, 0.265],
      [0.056, 0.335],
      [0.07, 0.35],
      [0.069, 0.363],
      [0.048, 0.36],
      [0.043, 0.27],
      [0, 0.2],
    ]);
    add(new THREE.TorusGeometry(0.075, 0.014, 7, 24), mat, x + 0.103, y + 0.22, z).scale.y = 1.2;
    for (const h of [0.142, 0.158])
      add(new THREE.TorusGeometry(0.13 - (h - 0.142) * 0.27, 0.004, 6, 32).rotateX(Math.PI / 2), brass, x, y + h, z);
  }

  // Shelves sit in the rebates of the uprights. The lower cupboard shares
  // the existing footprint so the walking space stays unchanged.
  for (const x of [-3.535, -1.665]) box(mats.planks, x, 1.35, -3.285, 0.085, 2.7, 0.39);
  for (const y of [0.105, 0.835, 2.67]) box(mats.planks, -2.6, y, -3.28, 1.99, 0.094, 0.445);
  box(mats.planks, -2.6, 2.743, -3.28, 2.08, 0.065, 0.49);
  for (const side of [-1, 1]) {
    const x = -2.6 + side * 0.44;
    box(mats.planks, x, 0.477, -3.155, 0.864, 0.625, 0.102);
    for (const h of [0.236, 0.714]) box(ebony, x, h, -3.09, 0.77, 0.04, 0.034);
    add(new THREE.SphereGeometry(0.032, 10, 8), brass, -2.6 + side * 0.116, 0.484, -3.085);
  }
  lute(decor, ebony, brass);
  // Fireback, dressed stone surround, grate and copper pot on a trammel.
  box(iron, 2.2, 0.801, -3.445, 1.56, 1.12, 0.069);
  for (const side of [-1, 1]) {
    const x = 2.2 + side * 0.95;
    for (let i = 0; i < 5; i++)
      box(mats.masonry, x, 0.135 + i * 0.27, -2.618, 0.404 + (i % 2) * 0.054, 0.264, 0.141, 0.032);
    for (const y of [1.32, 1.685]) box(mats.masonry, x, y, -2.878, 0.48, 0.104, 0.82);
    box(iron, 2.2 + side * 0.567, 0.37, -2.718, 0.055, 0.28, 0.05);
    add(new THREE.SphereGeometry(0.049, 10, 8), copper, 2.2 + side * 0.567, 0.514, -2.718);
  }
  box(iron, 2.2, 0.391, -2.718, 1.14, 0.043, 0.043);
  for (let i = 0; i < 7; i++) box(iron, 1.72 + i * 0.16, 0.31, -2.99, 0.035, 0.059, 0.61);
  box(iron, 2.58, 1.178, -2.845, 0.021, 0.42, 0.021);
  lathe(copper, 2.58, 0.605, -2.845, [
    [0, 0],
    [0.13, 0],
    [0.186, 0.06],
    [0.188, 0.141],
    [0.15, 0.202],
    [0.17, 0.23],
    [0.145, 0.23],
    [0.138, 0.19],
    [0, 0.18],
  ]);
  add(new THREE.TorusGeometry(0.166, 0.012, 6, 24, Math.PI), iron, 2.58, 0.824, -2.845);
  pitcher(glaze, 1.32, 1.737, -2.721);
  pitcher(honey, 3.102, 1.737, -2.731);
  pitcher(glaze, -0.556, 0.664, -0.113);
  lathe(honey, -0.63, 0.664, 0.385, [
    [0, 0],
    [0.108, 0],
    [0.183, 0.061],
    [0.205, 0.133],
    [0.189, 0.133],
    [0.161, 0.075],
    [0.096, 0.036],
    [0, 0.036],
  ]);
  const ochre = surface("#dca13a", 0.54),
    apple = surface("#b54220", 0.51);
  for (let i = 0; i < 5; i++) {
    const x = -0.63 + (i === 4 ? 0 : 0.096 * Math.cos(i * 1.57)),
      z = 0.385 + (i === 4 ? 0 : 0.096 * Math.sin(i * 1.57)),
      y = i === 4 ? 0.875 : 0.783;
    add(new THREE.SphereGeometry(0.068, 14, 10), i % 2 ? ochre : apple, x, y, z);
    box(ebony, x, y + 0.069, z, 0.008, 0.046, 0.008, 0).rotation.z = 0.34;
  }
  for (const z of [-0.55, 0.95]) {
    for (const x of [-2.025, -0.575]) {
      box(mats.planks, x, 0.164, z, 0.128, 0.328, 0.255);
      box(mats.planks, x, 0.048, z, 0.176, 0.09, 0.296);
    }
    box(mats.planks, -1.3, 0.16, z, 1.64, 0.083, 0.061);
  }
  mergeStatic(decor);
  room.add(decor);
  return windowLight(room);
}
