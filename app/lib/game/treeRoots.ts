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
      uv.push(i / sides, 0.089 * (1 - t));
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
        uv.push(k / 16, t * 0.11);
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
      const fade = 1 - THREE.MathUtils.smoothstep(distanceSq, 17 * 17, 24 * 24);
      matrix.copy(tree).scale(scale.setScalar(radius * fade));
      const m = matrix.elements,
        x = m[12],
        z = m[14];
      // Shear the foot along the actual slope, retaining an upright trunk.
      const dx = surfaceHeight(x + 0.5, z) - surfaceHeight(x - 0.5, z);
      const dz = surfaceHeight(x, z + 0.5) - surfaceHeight(x, z - 0.5);
      m[1] += dx * m[0] + dz * m[2];
      m[9] += dx * m[8] + dz * m[10];
      m[13] = surfaceHeight(x, z);
      roots.setMatrixAt(roots.count++, matrix);
    },
    finish() {
      if (roots.count) roots.instanceMatrix.needsUpdate = true;
    },
  };
}

// A second, finer bark sample breaks up the stretched texture at the base.
// Break up the transition from damp moss at the roots to dry bark above.
export function weatherBark(bark: THREE.MeshPhongMaterial) {
  const previous = bark.onBeforeCompile.bind(bark);
  bark.onBeforeCompile = (sh, renderer) => {
    previous(sh, renderer);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      varying vec3 vTrunk;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      vTrunk=position;
      #ifdef USE_INSTANCING
        vTrunk = mat3(instanceMatrix) * position;
      #endif`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
      varying vec3 vTrunk;`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
      #ifdef USE_MAP
      if(vTrunk.y<4.) {
        vec3 fleck=texture2D(map,vMapUv*vec2(5.3,2.67)+.37).rgb;
        float base=1.-smoothstep(.15, 2.5, vTrunk.y);
        float band=sin(dot(vTrunk.xz,vec2(11.2,-15.3)) + vTrunk.y*2.);
        float moss=smoothstep(.35,.76,base*.57+fleck.g*.61+band*.12);
        diffuseColor.rgb *= mix(vec3(1.),.68+.72*fleck,1.-smoothstep(2.,4.,vTrunk.y));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.075,.088,.027)*(.53+fleck.g*1.35),moss*.87);
      }
      #endif`,
      );
  };
  bark.customProgramCacheKey = () => "woodland-bark";
}
