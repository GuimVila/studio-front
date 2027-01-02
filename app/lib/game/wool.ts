import * as T from "three";
import { furMaps, furPhysical, landscapeLights, landscapeShadows } from "./surfaceLight";

let fleece: T.DataTexture | undefined;

// Draw looping fibres over a bed of irregular locks. Wrap the brush across
// both borders so the same patch can cover a whole coat without a seam.
// RG: fibre height and occlusion. BA: the two slopes of the raised nap.
export function fleeceTexture() {
  if (fleece) return fleece;
  const n = 512,
    size = n * n,
    mask = n - 1;
  const offset = (x: number, y: number) => (x & mask) + n * (y & mask);
  const height = new Float32Array(size),
    thread = new Float32Array(size);
  let seed = 783697;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 870; i++) {
    const x = rand() * n,
      y = rand() * n,
      r = 8 + rand() * 16,
      h = 0.33 + 0.52 * rand();
    const cx = Math.floor(x),
      cy = Math.floor(y);
    for (let b = -24; b <= 24; b++)
      for (let a = -24; a <= 24; a++) {
        const d = (a * a + b * b) / (r * r);
        if (d < 1) {
          const index = offset(cx + a, cy + b);
          height[index] = Math.max(height[index]!, h * (1 - d));
        }
      }
    const turn = rand() * 6.28,
      rate = (rand() - 0.5) * 8,
      co = Math.cos(turn),
      si = Math.sin(turn);
    for (let j = 0; j < 20; j++) {
      const startX = x + (rand() - 0.5) * r,
        startY = y + (rand() - 0.5) * r;
      const phase = rand() * 6.28,
        radius = 2 + rand() * 5,
        brightness = 0.4 + 0.6 * rand();
      for (let k = 0; k < 34; k++) {
        const f = k / 33,
          a = phase + rate * f;
        const u = (f - 0.5) * r + radius * Math.cos(a),
          v = radius * Math.sin(a);
        const px = startX + u * co - v * si,
          py = startY + u * si + v * co;
        const ix = Math.floor(px),
          iy = Math.floor(py);
        for (let l = 0; l <= 1; l++)
          for (let m = 0; m <= 1; m++) {
            const dx = px - ix - l,
              dy = py - iy - m,
              idx = offset(ix + l, iy + m);
            thread[idx] = Math.max(thread[idx]!, brightness * (1 - dx * dx - dy * dy));
          }
      }
    }
  }
  const bytes = new Uint8ClampedArray(4 * size);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = offset(x, y),
        t = thread[i]!,
        h = height[i]!,
        fuzz = rand();
      bytes[4 * i] = 50 + 119 * h + 92 * t + 55 * fuzz;
      bytes[4 * i + 1] = 65 + 92 * h + 82 * t + 22 * fuzz;
      const gradient = (a: number, b: number) =>
        128 + 235 * (height[a]! - height[b]!) + 66 * (thread[a]! - thread[b]!);
      bytes[4 * i + 2] = gradient(offset(x - 1, y), offset(x + 1, y));
      bytes[4 * i + 3] = gradient(offset(x, y - 1), offset(x, y + 1));
    }
  fleece = new T.DataTexture(new Uint8Array(bytes.buffer), n, n);
  fleece.wrapS = fleece.wrapT = T.RepeatWrapping;
  fleece.magFilter = T.LinearFilter;
  fleece.minFilter = T.LinearMipmapLinearFilter;
  fleece.generateMipmaps = true;
  fleece.needsUpdate = true;
  return fleece;
}

// Sample in rest space: the coat follows the body when it rolls. The
// three projections keep fibre widths stable over the crown and belly.
export function woollyMesh(geometry: T.BufferGeometry, color: string, length: number, count = 16) {
  const root = new T.Group();
  const base = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ color: new T.Color(color).multiplyScalar(0.58), roughness: 1 }),
  );
  base.castShadow = base.receiveShadow = true;
  const mat = new T.MeshStandardMaterial({ color, roughness: 1, transparent: true, envMapIntensity: 0.35 });
  const wind = new T.Vector2();
  const yarn = fleeceTexture();
  mat.customProgramCacheKey = () => "wool-" + count;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uWool: { value: yarn },
      uWind: { value: wind },
      uLength: { value: length },
    });
    const varyings = "varying float vLayer; varying vec3 vRoot; varying vec3 vBlend;";
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\n" + varyings + " uniform vec2 uWind; uniform float uLength;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
float layer=(float(gl_InstanceID)+1.)/${count}.0;
vLayer=layer;
vec3 axis=objectNormal*objectNormal;
axis *= axis;
vBlend=axis / max(.001,axis.x+axis.y+axis.z);
vec3 lockWave=sin(position.yzx*27.+position.zxy*19.)*cos(position.zxy*16.-position.xyz*31.);
float clump=dot(lockWave,vec3(.39,.42,.3));
float lift=.89+.22*clump;
vec3 bend=.085*lockWave*layer+.045*sin(layer*6.28+position.yzx*38.);
vRoot=1.41*(position+uLength*bend);
transformed+=uLength*layer*(objectNormal*lift + layer*(.13*lockWave-vec3(0.,.21,0.)));
transformed.xz+=uWind*layer*layer*.64;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\n" + varyings + " uniform sampler2D uWool; uniform mat3 normalMatrix;",
      )
      .replace("#include <lights_fragment_begin>", landscapeLights)
      .replace("#include <shadowmap_pars_fragment>", landscapeShadows)
      .replace("#include <lights_physical_fragment>", furPhysical)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = 0.;")
      .replace("#include <lights_fragment_maps>", furMaps)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec4 wx=texture2D(uWool,vRoot.yz);
vec4 wy=texture2D(uWool,vRoot.zx);
vec4 wz=texture2D(uWool,vRoot.xy);
vec2 fleece=wx.rg*vBlend.x + wy.rg*vBlend.y + wz.rg*vBlend.z;
float coverage=smoothstep(vLayer-.085,vLayer+.10,fleece.x);
if(coverage<.025) discard;
diffuseColor.a*=coverage;
diffuseColor.rgb*=(.55+.58*vLayer)*(.65+.68*fleece.y);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
vec3 bump=vec3(0.,wx.ba-.5)*vBlend.x+vec3(wy.a-.5,0.,wy.b-.5)*vBlend.y+vec3(wz.ba-.5,0.)*vBlend.z;
normal=normalize(normal+normalMatrix*bump*.92);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
#if NUM_DIR_LIGHTS > 0
float rim=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
outgoingLight+=diffuseColor.rgb*directionalLights[0].color*rim*rim*.14*vLayer;
#endif
#include <opaque_fragment>`,
      );
  };
  const layers = new T.InstancedMesh(geometry, mat, count);
  geometry.computeBoundingSphere();
  layers.boundingSphere = geometry.boundingSphere!.clone();
  layers.boundingSphere.radius += length * 1.6;
  layers.receiveShadow = true;
  layers.userData.noAO = true;
  root.add(base, layers);
  root.userData.wind = wind;
  return root;
}

// Retain the game's energy and sleep controls. A warmer rim and a cool
// highlight keep the light rounded even at full energy in direct sun.
export function lanternMaterial() {
  const mat = new T.MeshStandardMaterial({
    color: "#d49549",
    emissive: "#ffca72",
    emissiveIntensity: 1.5,
    roughness: 0.45,
  });
  mat.customProgramCacheKey = () => "wool-lantern";
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFleece = { value: fleeceTexture() };
    sh.vertexShader =
      "varying vec3 vLamp;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvLamp=position;");
    sh.fragmentShader =
      "varying vec3 vLamp; uniform sampler2D uFleece;\n" +
      sh.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
    float front=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    vec3 face=abs(vLamp)/max(.001,length(vLamp));
    vec3 blend=face*face;
    float felt=dot(blend,vec3(texture2D(uFleece,vLamp.yz*2.35).g,
      texture2D(uFleece,vLamp.zx*2.35).g,texture2D(uFleece,vLamp.xy*2.35).g));
    float core=smoothstep(.14,1.07,front*.82+.062+vLamp.y*1.94);
    totalEmissiveRadiance*=mix(vec3(.34,.114,.036), vec3(1.,1.13,1.28),core)*(.39+1.12*felt);
    totalEmissiveRadiance+=emissive*(.21*pow(1.-front,5.));
    diffuseColor.rgb*=.35+.82*felt;`,
      );
  };
  return mat;
}
