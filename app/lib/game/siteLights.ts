import * as T from "three";

// Point lights normally specialize every lit material for their exact count.
// Changing the count recompiles even distant leaves and ground. Keep small,
// moving, non-shadowing lights in a uniform loop and let Three handle shadows,
// unlimited lights and any overflow. The outdoor antenna is always a native
// point light, so Three supplies PointLight and getPointLightInfo.
const CAPACITY = 16;
const fields = `
uniform int siteCount;
uniform vec4 sitePosition[${CAPACITY}];
uniform vec4 sitePower[${CAPACITY}];
`;
const irradiance = `
#if NUM_POINT_LIGHTS > 0 && defined( RE_Direct )
  for (int s = 0; s < siteCount; ++s) {
    vec4 posRange = sitePosition[s];
    vec3 delta = posRange.xyz - geometryPosition;
    if (dot(delta, delta) < posRange.w * posRange.w) {
      vec4 power = sitePower[s];
      PointLight lamp = PointLight(posRange.xyz, power.rgb, posRange.w, power.w);
      getPointLightInfo(lamp, geometryPosition, directLight);
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
  }
#endif
`;

export class SiteLights {
  readonly siteCount = { value: 0 };
  readonly sitePosition = { value: new Float32Array(CAPACITY * 4) };
  readonly sitePower = { value: new Float32Array(CAPACITY * 4) };
  private sources = new Set<T.PointLight>();
  enabled = true;
  private clip = new T.Matrix4();
  private view = new T.Frustum();
  private bounds = new T.Sphere();

  add(light: T.PointLight) {
    if (!this.enabled || light.layers.mask !== 1 || light.distance <= 0 || light.castShadow) return;
    this.sources.add(light);
    light.layers.disableAll();
  }

  remove(light: T.PointLight) {
    if (this.sources.delete(light)) light.layers.enable(0);
  }

  // This runs per camera, including the river mirror and the farmhouse
  // windows. Never cull by distance to the player or to the lamp's centre.
  prepare(scene: T.Scene, camera: T.Camera) {
    this.siteCount.value = 0;
    if (!this.sources.size) return;
    this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    next: for (const light of this.sources) {
      light.layers.disableAll();
      if (light.intensity === 0) continue;
      for (let node: T.Object3D | null = light; node !== scene; node = node.parent) {
        if (!node?.visible) continue next;
      }
      const p = this.bounds.center.setFromMatrixPosition(light.matrixWorld);
      this.bounds.radius = light.distance;
      if (!this.view.intersectsSphere(this.bounds)) continue;
      if (this.siteCount.value === CAPACITY) {
        light.layers.enable(0);
        continue;
      }
      const index = this.siteCount.value++ * 4;
      p.applyMatrix4(camera.matrixWorldInverse).toArray(this.sitePosition.value, index);
      this.sitePosition.value[index+3] = light.distance;
      const power = this.sitePower.value;
      power[index] = light.color.r * light.intensity;
      power[index+1] = light.color.g * light.intensity;
      power[index+2] = light.color.b * light.intensity;
      power[index+3] = light.decay;
    }
  }
}

const banks = new WeakMap<T.WebGLRenderer, SiteLights>();
const ready = new WeakSet<T.Material>();

function prepareMaterial(mat: T.Material) {
  if (ready.has(mat)) return;
  ready.add(mat);
  if (!(mat instanceof T.MeshStandardMaterial || mat instanceof T.MeshLambertMaterial ||
        mat instanceof T.MeshPhongMaterial || mat instanceof T.MeshToonMaterial)) return;
  const previous = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  if (key.endsWith("-site-lights")) return; // inherited with the compile hook
  mat.customProgramCacheKey = () => key + "-site-lights";
  mat.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    const bank = banks.get(renderer);
    const end = "#include <lights_fragment_end>";
    // Tinted wood and cloth can inherit the source material’s compile hook.
    if (!bank || shader.uniforms.siteCount || !shader.fragmentShader.includes(end)) return;
    shader.uniforms.siteCount = bank.siteCount;
    shader.uniforms.sitePosition = bank.sitePosition;
    shader.uniforms.sitePower = bank.sitePower;
    shader.fragmentShader = fields + shader.fragmentShader.replace(end, irradiance + end);
  };
  mat.needsUpdate = true;
}

// Keep this renderer-local. Cover both prewarming and meshes streamed in
// later, without walking the scene on every frame or modifying ShaderChunk.
export function installSiteLights(renderer: T.WebGLRenderer, scene: T.Scene, bank: SiteLights) {
  // Reserve room for the original materials on small WebGL2 devices.
  // Leave native point lighting and shader preparation intact there.
  if (renderer.capabilities.maxFragmentUniforms < 256) {
    bank.enabled = false;
    return;
  }
  banks.set(renderer, bank);
  const prepare = renderer.compile, draw = renderer.renderBufferDirect;
  renderer.compile = function(root, camera, target) {
    if ((target ?? root) === scene) root.traverse(o => {
      const mat = (o as T.Mesh).material;
      if (Array.isArray(mat)) mat.forEach(prepareMaterial);
      else if (mat) prepareMaterial(mat);
    });
    return prepare.call(this, root, camera, target);
  };
  renderer.renderBufferDirect = function(camera, world, geometry, material, object, group) {
    if (world === scene) prepareMaterial(material);
    draw.call(this, camera, world, geometry, material, object, group);
  };
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function(...args) {
    before.apply(this, args);
    bank.prepare(scene, args[2]);
  };
  scene.onAfterRender = function(...args) {
    bank.siteCount.value = 0;
    after.apply(this, args);
  };
}
