import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeStatic } from "./performance";

const tau = Math.PI * 2;
const V = THREE.Vector3;
function seedStream(n: number) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Grain follows the end of each split log, rather than the world axes of a wall.
export function cutTimber() {
  const rand = seedStream(177),
    c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#926440";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9; i++) {
    g.save();
    g.translate((((i % 3) + 0.5) * 512) / 3, ((Math.floor(i / 3) + 0.5) * 512) / 3);
    g.beginPath();
    g.arc(0, 0, 85, 0, tau);
    g.clip();
    g.translate(rand() * 30 - 15, rand() * 30 - 15);
    g.fillStyle = ["#ba8951", "#af7841", "#bf915d"][i % 3]!;
    g.fillRect(-120, -120, 240, 240);
    for (let r = 3; r < 105; r += 1.8 + rand() * 3.5) {
      g.beginPath();
      for (let k = 0; k <= 128; k++) {
        const t = (k * tau) / 128,
          d = r * (1 + Math.sin(3 * t + i) * 0.052 + Math.sin(t * 7 + r * 0.04) * 0.019) + rand() * 1.14;
        g.lineTo(Math.cos(t) * d, Math.sin(t) * d);
      }
      g.strokeStyle = rand() < 0.13 ? "#fbe7b15c" : "#58290e59";
      g.lineWidth = 0.4 + rand() * 1.66;
      g.stroke();
    }
    for (let j = 0; j < 5; j++) {
      g.save();
      g.rotate(rand() * tau);
      g.fillStyle = "#412719c8";
      const length = rand() * 50 + 14;
      g.beginPath();
      g.moveTo(107, 5);
      g.lineTo(66, 1);
      g.lineTo(58, -2);
      g.lineTo(length, 1);
      g.lineTo(58, -4);
      g.lineTo(68, -1);
      g.lineTo(108, -3);
      g.fill();
      g.restore();
    }
    for (let j = 0; j < 1100; j++) {
      g.fillStyle = j % 3 ? "#47240f33" : "#ffeaba42";
      g.fillRect(rand() * 176 - 88, rand() * 176 - 88, rand() * 2.2, 0.9);
    }
    g.restore();
  }
  const grain = new THREE.CanvasTexture(c);
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.0018, roughness: 0.91 });
  function face(index: number) {
    const cell = index % 9;
    const disk = new THREE.CircleGeometry(0.127, 18),
      pos = disk.attributes.position!,
      uv = disk.attributes.uv!;
    for (let i = 0; i < uv.count; i++) {
      if (i > 0) {
        const a = Math.sin((((i - 1) * tau) / 18) * 3 + index) * 0.051;
        pos.setXY(i, pos.getX(i) * (1 + a), pos.getY(i) * (1 - a));
      }
      uv.setXY(i, ((cell % 3) + 0.04 + 0.92 * uv.getX(i)) / 3, (Math.floor(cell / 3) + 0.04 + 0.92 * uv.getY(i)) / 3);
    }
    return disk;
  }
  return { material, face };
}

// Weathered bronze with dark recesses below the shoulders and a polished lip.
// Use the casting's local coordinates so the patina moves with the bell.
export function castBronze() {
  const metal = new THREE.MeshStandardMaterial({ color: "#bc8842", metalness: 0.78, roughness: 0.43 });
  metal.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 casting;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ncasting=position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
     varying vec3 casting;
     float grain(vec2 p){
       vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
       vec4 n=sin(dot(i,vec2(23.26,83.17))+vec4(0.,23.26,83.17,106.43));
       vec4 s=fract(n*12714.52);
       return mix(mix(s.x,s.y,f.x),mix(s.z,s.w,f.x),f.y);
     }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
     vec2 st = vec2(atan(casting.x,casting.z+.00001)*.36,casting.y);
     float pits=grain(st*289.);
     float bloom=grain(st*18.)*.56+grain(st*vec2(79.,22.))*.28+pits*.16;
     float oxide=smoothstep(.555,.74,bloom+.08*step(-.23,casting.y));
     diffuseColor.rgb *= .64+.39*pits;
     diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.047,.105,.069),oxide*.91);`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=.29+.35*oxide+.17*pits;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=.83-.64*oxide;");
  };
  metal.customProgramCacheKey = () => "cast-bell";
  return metal;
}

export function bellTrim(bell: THREE.Group) {
  const gilt = new THREE.MeshStandardMaterial({ color: "#d5a356", roughness: 0.37, metalness: 0.77 });
  const cord = new THREE.MeshStandardMaterial({ color: "#916633", roughness: 0.91 });
  function put(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    bell.add(o);
    return o;
  }
  for (const [h, r] of [
    [-0.102, 0.272],
    [-0.256, 0.301],
    [-0.44, 0.339],
    [-0.466, 0.349],
    [-0.65, 0.495],
    [-0.726, 0.529],
  ] as const)
    put(new THREE.TorusGeometry(r, 0.008, 6, 56).rotateX(Math.PI / 2), gilt, 0, h, 0);
  // A cast border of lozenges between the two beaded rings.
  for (let k = 0; k < 16; k++) {
    const a = (k * tau) / 16;
    const relief = new THREE.OctahedronGeometry(0.042).scale(1, 1.56, 0.38);
    put(relief, gilt, Math.sin(a) * 0.311, -0.342, Math.cos(a) * 0.311).rotation.set(-0.14, a, 0, "YXZ");
    put(new THREE.SphereGeometry(0.014, 7, 5), gilt, Math.sin(a + 0.196) * 0.322, -0.354, Math.cos(a + 0.196) * 0.322);
  }
  // Short braided pull, attached to the eye on the clapper.
  const line = new THREE.CatmullRomCurve3([
    new V(0, -0.87, 0),
    new V(0.017, -1.17, 0),
    new V(-0.014, -1.54, 0.013),
    new V(0.025, -1.78, 0.036),
  ]);
  for (let j = 0; j < 3; j++) {
    const pts = Array.from({ length: 97 }, (_, i) => {
      const p = line.getPoint(i / 96),
        a = (j * tau) / 3 + (tau * i) / 8;
      return p.add(new V(0.009 * Math.cos(a), 0, 0.009 * Math.sin(a)));
    });
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.011, 4), cord, 0, 0, 0);
  }
  put(new THREE.TorusGeometry(0.098, 0.021, 7, 32), cord, 0.024, -1.89, 0.034).scale.y = 1.27;
  for (let j = 0; j < 5; j++)
    put(new THREE.TorusGeometry(0.031, 0.01, 6, 14).rotateX(1.57), cord, 0.021, -1.73 - j * 0.016, 0.037);
  mergeStatic(bell);
}

// A crate of apples on the bench, a pail and a tool against the woodpile.
// Mount each prop only after its complete material set has arrived.
export function farmTools(root: THREE.Group) {
  const loader = new GLTFLoader();
  const put = async (name: string, x: number, y: number, z: number, size: number, turn: number) => {
    const { scene } = await loader.loadAsync("/game/models/valley/" + name + ".glb");
    scene.name = "Craft " + name;
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (!mesh.isMesh) return;
      mesh.name = scene.name;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.material.side = THREE.DoubleSide;
      if (mesh.material.map) mesh.material.map.anisotropy = 4;
    });
    scene.position.set(x, y, z);
    scene.rotation.y = turn;
    scene.scale.setScalar(size);
    root.add(scene);
    return scene;
  };
  void put("wooden_bucket_01", 4.47, 0.47, 5.83, 1.31, -0.48).catch(() => {});
  void put("wooden_axe_02", -4.1, 0.414, 6.51, 1.5, -1.38)
    .then((tool) => {
      tool.rotation.set(-0.25, -1.38, -0.27, "ZXY");
    })
    .catch(() => {});
  void put("wooden_crate_01", 3.17, 0.476, 5.83, 1.27, 0.087)
    .then((crate) => {
      const rand = seedStream(129);
      const fruit = new THREE.SphereGeometry(0.068, 14, 10);
      const pos = fruit.attributes.position!;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          z = pos.getZ(i),
          y = pos.getY(i),
          r = Math.hypot(x, z);
        const lobe = 1 + 0.026 * Math.cos(5 * Math.atan2(x, z)) + (0.08 * y) / 0.068;
        pos.setXYZ(i, x * lobe, y * (1 - 0.26 * Math.exp(-r * r * 1440)), z * lobe);
      }
      fruit.computeVertexNormals();
      const apples = new THREE.InstancedMesh(fruit, new THREE.MeshStandardMaterial({ roughness: 0.41 }), 18);
      const stems = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.0025, 0.004, 0.046, 5),
        new THREE.MeshStandardMaterial({ color: "#4c3019" }),
        18,
      );
      const m = new THREE.Matrix4(),
        v = new V(),
        scale = new V(),
        q = new THREE.Quaternion();
      for (let i = 0; i < 18; i++) {
        const layer = i >= 10,
          k = layer ? i - 10 : i;
        v.set(
          ((k % (layer ? 4 : 5)) - (layer ? 1.5 : 2)) * 0.132,
          0.305 + (layer ? 0.083 : 0) + rand() * 0.015,
          (k < (layer ? 4 : 5) ? -0.075 : 0.075) + rand() * 0.016,
        );
        q.setFromEuler(new THREE.Euler(rand() - 0.5, rand() * 6, rand() - 0.5));
        const s = 0.87 + rand() * 0.16;
        apples.setMatrixAt(i, m.compose(v, q, scale.set(s, s, s)));
        apples.setColorAt(i, new THREE.Color(["#ab2a14", "#db6021", "#c23319", "#b6a53c", "#8a2618"][i % 5]!));
        v.add(new V(0, 0.067, 0).applyQuaternion(q));
        stems.setMatrixAt(i, m.compose(v, q, scale));
      }
      apples.castShadow = apples.receiveShadow = stems.receiveShadow = true;
      crate.add(apples, stems);
    })
    .catch(() => {});
}
