import * as THREE from "three";
import { surfaceHeight } from "./world3d";

// A fluted collar and six descending roots. Coordinates are in trunk radii.
// Reuse the bark material so the join to the original trunk isn't a seam.
function buttresses(variant: number) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const sides = 36;
  for (let row = 0; row <= 5; row++) {
    const t = row / 5;
    for (let i = 0; i <= sides; i++) {
      const a = (i * Math.PI * 2) / sides,
        fluting = (1 + Math.cos(a * 6 + t * 0.47)) * 0.5;
      const r = 0.82 + t * 0.25 + t ** 2 * (0.23 + 0.52 * fluting ** 2);
      pos.push(r * Math.cos(a), 2.92 - 4.1 * t, r * Math.sin(a));
      uv.push(i / sides, .48 * (1 - t));
      if (i && row) {
        const d = pos.length / 3 - 1,
          c = d - 1,
          b = d - sides - 1,
          a = b - 1;
        idx.push(a, c, b, c, d, b);
      }
    }
  }
  for (let n = 0; n < 6; n++) {
    const az = (n * Math.PI) / 3,
      wave = Math.sin(n * 17 + 2.7 * variant);
    const reach = 3.48 + wave * 1.31;
    for (let j = 0; j <= 7; j++) {
      const t = j / 7,
        turn = az + (0.09 + 0.2 * wave) * Math.sin(t * 5 + variant);
      const x = 0.58 + reach * t,
        y = 1.64 * (1 - t) ** 5 + 0.18 * (1 - t) - 0.68 * t * t;
      for (let k = 0; k <= 8; k++) {
        const a = (k * Math.PI) / 4,
          width = 0.48 * (1 - t * 0.93),
          side = Math.cos(a) * width;
        pos.push(
          x * Math.cos(turn) - side * Math.sin(turn),
          y + Math.sin(a) * width * 1.41,
          x * Math.sin(turn) + side * Math.cos(turn),
        );
        uv.push(k / 8, t * .96);
        if (k && j) {
          const d = pos.length / 3 - 1,
            c = d - 1,
            b = d - 9,
            a = b - 1;
          idx.push(a, b, c, c, b, d);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function treeRoots(
  group: THREE.Group,
  material: THREE.MeshPhongMaterial,
  radius: number,
  variant: number,
  max: number,
) {
  const roots = new THREE.InstancedMesh(buttresses(variant), material, max);
  roots.name = "Root flares";
  roots.count = 0;
  roots.frustumCulled = false;
  roots.receiveShadow = true;
  roots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(roots);
  const matrix = new THREE.Matrix4(),
    scale = new THREE.Vector3();
  return {
    reset() {
      roots.count = 0;
    },
    place(tree: THREE.Matrix4, distanceSq: number) {
      if (distanceSq >= 24 * 24) return;
      const sink = THREE.MathUtils.smoothstep(distanceSq, 15 * 15, 24 * 24);
      matrix.copy(tree).scale(scale.setScalar(radius));
      const m = matrix.elements,
        x = m[12],
        z = m[14];
      // Shear the foot along the actual slope, retaining an upright trunk.
      const dx = surfaceHeight(x + 0.5, z) - surfaceHeight(x - 0.5, z);
      const dz = surfaceHeight(x, z + 0.5) - surfaceHeight(x, z - 0.5);
      m[1] += dx * m[0] + dz * m[2];
      m[9] += dx * m[8] + dz * m[10];
      m[13] = surfaceHeight(x, z) - 3.1 * sink * m[5];
      roots.setMatrixAt(roots.count++, matrix);
    },
    finish() {
      if (roots.count) roots.instanceMatrix.needsUpdate = true;
    },
  };
}

// EZ-Tree alternates V between 0 and 1 on every ring, irrespective
// of branch length. Measure along the stem in metres and give each
// fork its own offset. Ring seams still share the same texture phase.
export function barkCoordinates(geometry: THREE.BufferGeometry, metres: number, sections: number) {
  const pos = geometry.getAttribute("position"), uv = geometry.getAttribute("uv");
  const point = new THREE.Vector3(), centre = new THREE.Vector3(), last = new THREE.Vector3();
  let start = 0, v = 0, row = 0, trunk = true;
  while (start < uv.count) {
    let end = start + 1;
    while (end < uv.count && uv.getX(end) !== 0) end++;
    if (end - start < 3) break;
    centre.set(0,0,0);
    for (let k = start; k < end - 1; k++) centre.add(point.fromBufferAttribute(pos,k));
    centre.divideScalar(end - start - 1);
    if (row > sections) trunk = false;
    const distance = last.distanceTo(centre) * metres;
    if (row === 0 || (!trunk && uv.getY(start) === 0 && distance > .85)) v = (start * .618034) % 1;
    else v += distance * (trunk ? .67 : 1.24);
    for (let k = start; k < end; k++) uv.setY(k,v);
    last.copy(centre);
    start = end;
    row++;
  }
  uv.needsUpdate = true;
}

export function weatherBark(bark: THREE.MeshPhongMaterial, detail: THREE.MeshStandardMaterial) {
  const previous = bark.onBeforeCompile.bind(bark);
  bark.onBeforeCompile = (sh, renderer) => {
    previous(sh, renderer);
    sh.uniforms.barkGrain = { value: detail.map };
    sh.uniforms.barkRelief = { value: detail.normalMap };
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      varying vec3 vTrunk;
      varying vec2 grainUv;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      grainUv = uv * vec2(2., 1.32);
      vTrunk=position;
      #ifdef USE_INSTANCING
        vTrunk = mat3(instanceMatrix) * position;
        grainUv += fract(instanceMatrix[3].xz * vec2(.31,.17));
      #endif`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vTrunk;
        varying vec2 grainUv;
        uniform sampler2D barkGrain, barkRelief;`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 barkDx = dFdx(grainUv), barkDy = dFdy(grainUv);
        float relief = 1. - smoothstep(13.,29.,length(vViewPosition));
        if (relief > 0.) {
          vec3 grain = textureGrad(barkGrain,grainUv,barkDx,barkDy).rgb;
          float fissure = dot(grain,vec3(.27,.57,.16));
          float damp = 1. - smoothstep(.08,1.8,vTrunk.y);
          float lichen = smoothstep(.46,.79,damp*.52 + fissure*1.7 + .13*sin(vTrunk.x*9. + vTrunk.z*6.));
          vec3 detail = diffuseColor.rgb * clamp(.57 + grain*3.1,.55,1.52);
          detail = mix(detail,vec3(.09,.105,.044)*(.58+fissure*2.85),lichen*.68);
          diffuseColor.rgb = mix(diffuseColor.rgb,detail,relief);
        }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
          if (relief > 0.) {
            vec2 fine = textureGrad(barkRelief,grainUv,barkDx,barkDy).xy * 2. - 1.;
            normal = normalize(normal + tbn * vec3(fine * (.46*relief),0.));
          }
        #endif`);
  };
  bark.customProgramCacheKey = () => "woodland-bark";
}
